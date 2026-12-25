package handlers

import (
	"strings"

	"github.com/daftar-fani/backend/internal/middleware"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type CalendarHandler struct {
	db *gorm.DB
}

func NewCalendarHandler(db *gorm.DB) *CalendarHandler {
	return &CalendarHandler{db: db}
}

func (h *CalendarHandler) List(c *fiber.Ctx) error {
	from := strings.TrimSpace(c.Query("from"))
	to := strings.TrimSpace(c.Query("to"))

	query := h.db.Model(&models.CalendarEvent{}).Preload("Project")
	if from != "" {
		query = query.Where("event_date >= ?", from)
	}
	if to != "" {
		query = query.Where("event_date <= ?", to)
	}

	var events []models.CalendarEvent
	if err := query.Order("event_date ASC, start_time ASC").Find(&events).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در دریافت رویدادهای تقویم"})
	}

	// Detect conflict days: more than 2 VISIT/DEADLINE events on the same day
	counts := make(map[string]int)
	for _, ev := range events {
		if ev.EventType == models.EventVisit || ev.EventType == models.EventDeadline {
			counts[ev.EventDate]++
		}
	}
	conflicts := make([]string, 0)
	for day, cnt := range counts {
		if cnt > 2 {
			conflicts = append(conflicts, day)
		}
	}

	return c.JSON(fiber.Map{
		"events":        events,
		"conflict_days": conflicts,
		"day_counts":    counts,
	})
}

func (h *CalendarHandler) Create(c *fiber.Ctx) error {
	var body struct {
		ProjectID string                   `json:"project_id"`
		Title     string                   `json:"title"`
		EventType models.CalendarEventType `json:"event_type"`
		EventDate string                   `json:"event_date"`
		StartTime string                   `json:"start_time"`
		EndTime   string                   `json:"end_time"`
		Notes     string                   `json:"notes"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فرمت اطلاعات نامعتبر است"})
	}

	body.Title = strings.TrimSpace(body.Title)
	body.EventDate = strings.TrimSpace(body.EventDate)
	if body.Title == "" || body.EventDate == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "عنوان و تاریخ رویداد الزامی است"})
	}
	if body.EventType == "" {
		body.EventType = models.EventVisit
	}

	var prjID *uuid.UUID
	if strings.TrimSpace(body.ProjectID) != "" {
		parsed, err := uuid.Parse(body.ProjectID)
		if err == nil {
			prjID = &parsed
		}
	}

	ev := models.CalendarEvent{
		ProjectID: prjID,
		Title:     body.Title,
		EventType: body.EventType,
		EventDate: body.EventDate,
		StartTime: strings.TrimSpace(body.StartTime),
		EndTime:   strings.TrimSpace(body.EndTime),
		Notes:     strings.TrimSpace(body.Notes),
		CreatedBy: middleware.GetUserUUID(c),
	}

	if err := h.db.Create(&ev).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت رویداد"})
	}

	var sameDayCount int64
	_ = h.db.Model(&models.CalendarEvent{}).
		Where("event_date = ? AND event_type IN ?", ev.EventDate, []models.CalendarEventType{models.EventVisit, models.EventDeadline}).
		Count(&sameDayCount).Error

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"event":            ev,
		"conflict_warning": sameDayCount > 2,
		"same_day_count":   sameDayCount,
	})
}

func (h *CalendarHandler) Delete(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه رویداد نامعتبر است"})
	}
	if err := h.db.Delete(&models.CalendarEvent{}, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در حذف رویداد"})
	}
	return c.JSON(fiber.Map{"message": "رویداد حذف شد"})
}
