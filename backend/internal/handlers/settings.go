package handlers

import (
	"github.com/daftar-fani/backend/internal/middleware"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type SettingsHandler struct {
	db *gorm.DB
}

func NewSettingsHandler(db *gorm.DB) *SettingsHandler {
	return &SettingsHandler{db: db}
}

func (h *SettingsHandler) GetAll(c *fiber.Ctx) error {
	var rows []models.Setting
	if err := h.db.Find(&rows).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "خطا در خواندن تنظیمات",
		})
	}

	result := DefaultSettingsMap()
	for _, r := range rows {
		if val, exists := r.Value["value"]; exists {
			result[r.Key] = val
		}
	}

	return c.JSON(fiber.Map{
		"settings": result,
	})
}

type UpdateSettingsRequest struct {
	Settings map[string]any `json:"settings"`
}

func (h *SettingsHandler) Update(c *fiber.Ctx) error {
	var req UpdateSettingsRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "فرمت تنظیمات نامعتبر است",
		})
	}

	if len(req.Settings) == 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "هیچ تنظیمی برای ذخیره ارسال نشده است",
		})
	}

	err := h.db.Transaction(func(tx *gorm.DB) error {
		for k, v := range req.Settings {
			if k == "is_initialized" {
				continue
			}
			s := models.Setting{
				Key:   k,
				Value: models.JSONB{"value": v},
			}
			if err := tx.Save(&s).Error; err != nil {
				return err
			}
		}

		audit := models.AuditLog{
			UserID:     middleware.GetUserUUID(c),
			IP:         middleware.GetRealIP(c),
			Action:     "SETTINGS_UPDATED",
			EntityType: "settings",
			EntityID:   "global",
			MetaJSON:   models.JSONB{"updated_keys_count": len(req.Settings)},
		}
		return tx.Create(&audit).Error
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "خطا در بروزرسانی تنظیمات",
		})
	}

	return h.GetAll(c)
}
