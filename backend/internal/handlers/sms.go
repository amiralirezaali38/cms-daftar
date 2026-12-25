package handlers

import (
	"strconv"
	"time"

	"github.com/daftar-fani/backend/internal/models"
	"github.com/daftar-fani/backend/internal/sms"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type SmsHandler struct {
	db  *gorm.DB
	sms *sms.Service
}

func NewSmsHandler(db *gorm.DB, smsSvc *sms.Service) *SmsHandler {
	return &SmsHandler{db: db, sms: smsSvc}
}

func (h *SmsHandler) ListTemplates(c *fiber.Ctx) error {
	var templates []models.SmsTemplate
	if err := h.db.Order("event_key ASC").Find(&templates).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در دریافت قالب‌های پیامک"})
	}
	return c.JSON(fiber.Map{"templates": templates})
}

func (h *SmsHandler) UpdateTemplate(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه نامعتبر است"})
	}
	var tpl models.SmsTemplate
	if err := h.db.First(&tpl, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "قالب یافت نشد"})
	}
	var body struct {
		PatternCode  *string `json:"pattern_code"`
		BodyTemplate *string `json:"body_template"`
		IsActive     *bool   `json:"is_active"`
	}
	_ = c.BodyParser(&body)
	if body.PatternCode != nil {
		tpl.PatternCode = *body.PatternCode
	}
	if body.BodyTemplate != nil {
		tpl.BodyTemplate = *body.BodyTemplate
	}
	if body.IsActive != nil {
		tpl.IsActive = *body.IsActive
	}
	if err := h.db.Save(&tpl).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ذخیره قالب"})
	}
	return c.JSON(fiber.Map{"template": tpl})
}

func (h *SmsHandler) ListLogs(c *fiber.Ctx) error {
	var logs []models.SmsLog
	if err := h.db.Order("created_at DESC").Limit(100).Find(&logs).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در دریافت لاگ پیامک"})
	}
	return c.JSON(fiber.Map{"logs": logs})
}

// RunAutoNudge scans stale WAITING_CLIENT projects exceeding sms.nudge_days and sends/logs reminders.
func (h *SmsHandler) RunAutoNudge(c *fiber.Ctx) error {
	nudgeDays := getSettingInt(h.db, "sms.nudge_days", 3)
	cutoff := time.Now().AddDate(0, 0, -nudgeDays)

	var stale []models.Project
	_ = h.db.Where("status = ? AND updated_at < ?", models.ProjectStatusWaitingClient, cutoff).Find(&stale).Error

	sentCount := 0
	for _, p := range stale {
		if p.ClientPhone != "" && h.sms != nil {
			pid := p.ID
			_, _ = h.sms.SendWithVars(&pid, p.ClientPhone, "CLIENT", "AUTO_NUDGE", false, map[string]string{
				"days": strconv.Itoa(nudgeDays),
			})
			sentCount++
		}
	}

	return c.JSON(fiber.Map{
		"checked_days":   nudgeDays,
		"stale_projects": len(stale),
		"reminders_sent": sentCount,
	})
}
