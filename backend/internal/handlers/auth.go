package handlers

import (
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/license"
	"github.com/daftar-fani/backend/internal/middleware"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/gofiber/fiber/v2"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

type AuthHandler struct {
	db      *gorm.DB
	cfg     *config.Config
	license *license.Validator
}

func NewAuthHandler(db *gorm.DB, cfg *config.Config, lic *license.Validator) *AuthHandler {
	return &AuthHandler{db: db, cfg: cfg, license: lic}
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
	c.Cookie(&fiber.Cookie{
		Name:     h.cfg.CookieName,
		Value:    "",
		Expires:  time.Now().Add(-1 * time.Hour),
		HTTPOnly: true,
		Secure:   h.cfg.CookieSecure,
		SameSite: "Lax",
		Domain:   h.cfg.CookieDomain,
		Path:     "/",
	})
	return c.JSON(fiber.Map{"message": "خروج با موفقیت انجام شد"})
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
