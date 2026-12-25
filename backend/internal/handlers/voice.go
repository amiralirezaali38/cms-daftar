package handlers

import (
	"fmt"
	"io"
	"strconv"
	"strings"

	"github.com/daftar-fani/backend/internal/middleware"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/daftar-fani/backend/internal/storage"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type VoiceHandler struct {
	db    *gorm.DB
	store storage.Provider
}

func NewVoiceHandler(db *gorm.DB, store storage.Provider) *VoiceHandler {
	return &VoiceHandler{db: db, store: store}
}

func (h *VoiceHandler) ListByProject(c *fiber.Ctx) error {
	projectID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}
	var notes []models.VoiceNote
	if err := h.db.Where("project_id = ?", projectID).Order("created_at DESC").Find(&notes).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در دریافت یادداشت‌های صوتی"})
	}
	return c.JSON(fiber.Map{"voice_notes": notes})
}

func (h *VoiceHandler) Create(c *fiber.Ctx) error {
	userID := middleware.GetUserUUID(c)
	if userID == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "عدم دسترسی"})
	}
	projectID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}
	fh, err := c.FormFile("audio")
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فایل صوتی ارسال نشده است"})
	}
	f, err := fh.Open()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در خواندن فایل صوتی"})
	}
	defer f.Close()
	data, _ := io.ReadAll(f)

	res, err := h.store.Upload(
		c.Context(),
		fmt.Sprintf("projects/%s/voice", projectID.String()),
		fh.Filename,
		fh.Header.Get("Content-Type"),
		data,
	)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ذخیره فایل صوتی"})
	}

	dur, _ := strconv.Atoi(c.FormValue("duration_sec", "0"))
	var stepID *uuid.UUID
	if p, err := uuid.Parse(strings.TrimSpace(c.FormValue("step_id"))); err == nil {
		stepID = &p
	}

	vn := models.VoiceNote{
		ProjectID:      projectID,
		StepID:         stepID,
		AuthorUserID:   *userID,
		FileKey:        res.Key,
		DurationSec:    dur,
		TranscriptHint: strings.TrimSpace(c.FormValue("transcript_hint")),
	}
	if err := h.db.Create(&vn).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت یادداشت صوتی"})
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"voice_note": vn})
}
