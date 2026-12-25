package handlers

import (
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/license"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type LicenseHandler struct {
	db  *gorm.DB
	cfg *config.Config
}

func NewLicenseHandler(db *gorm.DB, cfg *config.Config) *LicenseHandler {
	return &LicenseHandler{db: db, cfg: cfg}
}

func (h *LicenseHandler) Status(c *fiber.Ctx) error {
	return c.JSON(license.CheckStatus(h.db, h.cfg))
}

func (h *LicenseHandler) Activate(c *fiber.Ctx) error {
	var body struct {
		LicenseKey string `json:"license_key"`
		Domain     string `json:"domain"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "درخواست نامعتبر است"})
	}
	key := strings.TrimSpace(body.LicenseKey)
	if key == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "کلید لایسنس الزامی است"})
	}

	isDev := h.cfg.LicenseBypass
	if !isDev {
		if h.cfg.LicensePublicKey == "" || !license.VerifyOfflineKey(key, h.cfg.LicensePublicKey) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "کلید لایسنس نامعتبر است یا کلید تایید تنظیم نشده"})
		}
	}

	exp := time.Now().AddDate(1, 0, 0)
	lic := models.License{
		LicenseKey: key,
		Status:     "ACTIVE",
		Plan:       "PRO",
		IsDevMode:  isDev,
		ExpiresAt:  &exp,
		MetaJSON:   models.JSONB{"domain": strings.TrimSpace(body.Domain)},
	}

	// Upsert license row
	var existing models.License
	if err := h.db.Where("license_key = ?", key).First(&existing).Error; err == nil {
		existing.Status = "ACTIVE"
		existing.ExpiresAt = &exp
		existing.MetaJSON = lic.MetaJSON
		_ = h.db.Save(&existing).Error
	} else {
		if err := h.db.Create(&lic).Error; err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در فعال‌سازی لایسنس"})
		}
	}

	return c.JSON(fiber.Map{
		"message": "لایسنس با موفقیت فعال شد",
		"status":  license.CheckStatus(h.db, h.cfg),
	})
}

func (h *LicenseHandler) SaveTourStatus(c *fiber.Ctx) error {
	var body struct {
		Completed   bool   `json:"completed"`
		TourVersion string `json:"tour_version"`
	}
	_ = c.BodyParser(&body)
	if body.TourVersion == "" {
		body.TourVersion = "1.0"
	}

	_ = h.db.Save(&models.Setting{
		Key:   "onboarding.tour_completed",
		Value: models.JSONB{"value": body.Completed},
	}).Error
	_ = h.db.Save(&models.Setting{
		Key:   "onboarding.tour_version",
		Value: models.JSONB{"value": body.TourVersion},
	}).Error

	return c.JSON(fiber.Map{"ok": true, "completed": body.Completed, "tour_version": body.TourVersion})
}
