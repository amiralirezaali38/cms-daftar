package handlers

import (
	"crypto/rand"
	"fmt"
	"log"
	"math/big"
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/license"
	"github.com/daftar-fani/backend/internal/middleware"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/daftar-fani/backend/internal/sms"
	"github.com/gofiber/fiber/v2"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

type AuthHandler struct {
	db      *gorm.DB
	cfg     *config.Config
	license *license.Validator
	sms     *sms.Service
}

func NewAuthHandler(db *gorm.DB, cfg *config.Config, lic *license.Validator, smsSvc *sms.Service) *AuthHandler {
	return &AuthHandler{db: db, cfg: cfg, license: lic, sms: smsSvc}
}

type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

func (h *AuthHandler) Login(c *fiber.Ctx) error {
	var req LoginRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "درخواست نامعتبر است",
		})
	}

	username := strings.TrimSpace(req.Username)
	if username == "" || req.Password == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "نام کاربری و رمز عبور الزامی است",
		})
	}

	var user models.User
	if err := h.db.Where("username = ?", username).First(&user).Error; err != nil {
		_ = h.db.Create(&models.AuditLog{
			IP:         middleware.GetRealIP(c),
			Action:     "LOGIN_FAILED",
			EntityType: "user",
			EntityID:   username,
			MetaJSON:   models.JSONB{"reason": "user_not_found"},
		}).Error
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "نام کاربری یا رمز عبور اشتباه است",
		})
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)); err != nil {
		_ = h.db.Create(&models.AuditLog{
			UserID:     &user.ID,
			IP:         middleware.GetRealIP(c),
			Action:     "LOGIN_FAILED",
			EntityType: "user",
			EntityID:   user.ID.String(),
			MetaJSON:   models.JSONB{"username": user.Username, "reason": "invalid_password"},
		}).Error
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "نام کاربری یا رمز عبور اشتباه است",
		})
	}

	// Distributed license check on login (OWNER can still log in to activate an expired/missing license)
	if h.license != nil && user.Role != models.RoleOwner {
		reqHost, fwdHost, trusted := middleware.ExtractVerifiedHost(c, h.cfg)
		if _, err := h.license.Validate(reqHost, fwdHost, trusted); err != nil {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error":        err.Error(),
				"license_fail": true,
			})
		}
	}

	token, expiresAt, err := middleware.GenerateJWT(h.cfg, &user)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "خطا در صدور توکن ورود",
		})
	}

	sameSite := "Lax"

	c.Cookie(&fiber.Cookie{
		Name:     h.cfg.CookieName,
		Value:    token,
		Expires:  expiresAt,
		HTTPOnly: true,
		Secure:   h.cfg.CookieSecure,
		SameSite: sameSite,
		Domain:   h.cfg.CookieDomain,
		Path:     "/",
	})

	_ = h.db.Create(&models.AuditLog{
		UserID:     &user.ID,
		IP:         middleware.GetRealIP(c),
		Action:     "USER_LOGIN",
		EntityType: "user",
		EntityID:   user.ID.String(),
		MetaJSON:   models.JSONB{"username": user.Username},
	}).Error

	return c.JSON(fiber.Map{
		"token": token,
		"user": fiber.Map{
			"id":         user.ID,
			"name":       user.Name,
			"username":   user.Username,
			"role":       user.Role,
			"license_no": user.LicenseNo,
		},
	})
}

func (h *AuthHandler) Logout(c *fiber.Ctx) error {
	c.ClearCookie(h.cfg.CookieName)
	c.Cookie(&fiber.Cookie{
		Name:     h.cfg.CookieName,
		Value:    "",
		Expires:  time.Unix(0, 0),
		MaxAge:   -1,
		HTTPOnly: true,
		Secure:   h.cfg.CookieSecure,
		SameSite: "Lax",
		Domain:   h.cfg.CookieDomain,
		Path:     "/",
	})
	return c.JSON(fiber.Map{"ok": true, "message": "خروج با موفقیت انجام شد"})
}

func (h *AuthHandler) Me(c *fiber.Ctx) error {
	userID := middleware.GetUserUUID(c)
	if userID == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "کاربر یافت نشد"})
	}

	var user models.User
	if err := h.db.First(&user, "id = ?", *userID).Error; err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "کاربر یافت نشد"})
	}

	return c.JSON(fiber.Map{
		"user": fiber.Map{
			"id":         user.ID,
			"name":       user.Name,
			"username":   user.Username,
			"phone":      user.Phone,
			"role":       user.Role,
			"license_no": user.LicenseNo,
			"created_at": user.CreatedAt,
		},
	})
}

func (h *AuthHandler) findUserByIdentifier(identifier string) (*models.User, error) {
	id := strings.TrimSpace(identifier)
	if id == "" {
		return nil, gorm.ErrRecordNotFound
	}
	normPhone := normalizeIranPhone(id)
	var user models.User
	err := h.db.Where("username = ? OR phone = ? OR phone = ?", id, id, normPhone).First(&user).Error
	if err != nil {
		return nil, err
	}
	return &user, nil
}

// ForgotPassword generates a short-lived 6-digit OTP for admin/staff password recovery.
func (h *AuthHandler) ForgotPassword(c *fiber.Ctx) error {
	var body struct {
		Identifier string `json:"identifier"`
	}
	if err := c.BodyParser(&body); err != nil || strings.TrimSpace(body.Identifier) == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "نام کاربری یا شماره موبایل الزامی است"})
	}

	genericMsg := "اگر حساب کاربری با این مشخصات ثبت شده باشد، کد تایید ۶ رقمی به شماره موبایل ثبت‌شده ارسال شد."

	user, err := h.findUserByIdentifier(body.Identifier)
	if err != nil {
		return c.JSON(fiber.Map{"ok": true, "message": genericMsg})
	}

	n, _ := rand.Int(rand.Reader, big.NewInt(900000))
	code := fmt.Sprintf("%06d", n.Int64()+100000)
	hash, err := bcrypt.GenerateFromPassword([]byte(code), bcrypt.DefaultCost)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در تولید کد تایید"})
	}

	resetTok := models.PasswordResetToken{
		UserID:    user.ID,
		Phone:     user.Phone,
		CodeHash:  string(hash),
		ExpiresAt: time.Now().Add(5 * time.Minute),
	}
	if err := h.db.Create(&resetTok).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت درخواست بازیابی رمز"})
	}

	if h.sms != nil && strings.TrimSpace(user.Phone) != "" {
		_, _ = h.sms.SendWithVars(nil, user.Phone, "OWNER", "ADMIN_PASSWORD_RESET", true, map[string]string{
			"code": code,
			"name": user.Name,
		})
	}
	log.Printf("[PASSWORD RESET OTP] user=%s phone=%s code=%s", user.Username, user.Phone, code)

	_ = h.db.Create(&models.AuditLog{
		UserID:     &user.ID,
		IP:         middleware.GetRealIP(c),
		Action:     "PASSWORD_RESET_REQUESTED",
		EntityType: "user",
		EntityID:   user.ID.String(),
		MetaJSON:   models.JSONB{"username": user.Username},
	}).Error

	resp := fiber.Map{
		"ok":         true,
		"message":    genericMsg,
		"expires_at": resetTok.ExpiresAt,
	}
	if strings.ToLower(h.cfg.AppEnv) != "production" {
		resp["dev_code"] = code
	}
	return c.JSON(resp)
}

// ResetPassword verifies the 6-digit OTP and updates the user's password with bcrypt.
func (h *AuthHandler) ResetPassword(c *fiber.Ctx) error {
	var body struct {
		Identifier  string `json:"identifier"`
		Code        string `json:"code"`
		NewPassword string `json:"new_password"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "درخواست نامعتبر است"})
	}
	if strings.TrimSpace(body.Identifier) == "" || strings.TrimSpace(body.Code) == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "نام کاربری/موبایل و کد تایید الزامی است"})
	}
	if len(body.NewPassword) < 6 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "رمز عبور جدید باید حداقل ۶ کاراکتر باشد"})
	}

	user, err := h.findUserByIdentifier(body.Identifier)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "کد تایید نامعتبر یا منقضی شده است"})
	}

	var resetTok models.PasswordResetToken
	err = h.db.
		Where("user_id = ? AND used_at IS NULL AND expires_at > ? AND attempts < 5", user.ID, time.Now()).
		Order("created_at DESC").
		First(&resetTok).Error
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "کد تایید منقضی شده یا تعداد تلاش مجاز به پایان رسیده است"})
	}

	if err := bcrypt.CompareHashAndPassword([]byte(resetTok.CodeHash), []byte(strings.TrimSpace(body.Code))); err != nil {
		resetTok.Attempts++
		_ = h.db.Save(&resetTok).Error
		_ = h.db.Create(&models.AuditLog{
			UserID:     &user.ID,
			IP:         middleware.GetRealIP(c),
			Action:     "PASSWORD_RESET_FAILED",
			EntityType: "user",
			EntityID:   user.ID.String(),
			MetaJSON:   models.JSONB{"attempts": resetTok.Attempts},
		}).Error
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "کد تایید اشتباه است"})
	}

	newHash, err := bcrypt.GenerateFromPassword([]byte(body.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در رمزنگاری رمز جدید"})
	}

	now := time.Now()
	err = h.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&models.User{}).Where("id = ?", user.ID).Update("password_hash", string(newHash)).Error; err != nil {
			return err
		}
		resetTok.UsedAt = &now
		if err := tx.Save(&resetTok).Error; err != nil {
			return err
		}
		return tx.Create(&models.AuditLog{
			UserID:     &user.ID,
			IP:         middleware.GetRealIP(c),
			Action:     "PASSWORD_RESET_COMPLETED",
			EntityType: "user",
			EntityID:   user.ID.String(),
			MetaJSON:   models.JSONB{"username": user.Username},
		}).Error
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت رمز عبور جدید"})
	}

	return c.JSON(fiber.Map{
		"ok":      true,
		"message": "رمز عبور شما با موفقیت تغییر یافت. اکنون می‌توانید با رمز جدید وارد شوید.",
	})
}
