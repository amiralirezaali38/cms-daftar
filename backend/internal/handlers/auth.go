package handlers

import (
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/middleware"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/gofiber/fiber/v2"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

type AuthHandler struct {
	db  *gorm.DB
	cfg *config.Config
}

func NewAuthHandler(db *gorm.DB, cfg *config.Config) *AuthHandler {
	return &AuthHandler{db: db, cfg: cfg}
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
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "نام کاربری یا رمز عبور اشتباه است",
		})
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)); err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "نام کاربری یا رمز عبور اشتباه است",
		})
	}

	token, expiresAt, err := middleware.GenerateJWT(h.cfg, &user)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "خطا در صدور توکن ورود",
		})
	}

	sameSite := "Lax"
	if h.cfg.CookieSecure {
		sameSite = "None"
	}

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
