package handlers

import (
	"time"

	"github.com/daftar-fani/backend/internal/models"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type GuestHandler struct {
	db *gorm.DB
}

func NewGuestHandler(db *gorm.DB) *GuestHandler {
	return &GuestHandler{db: db}
}

func (h *GuestHandler) GetByToken(c *fiber.Ctx) error {
	token := c.Params("token")
	if token == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "توکن نامعتبر است"})
	}

	var link models.GuestShareLink
	if err := h.db.Where("token = ?", token).First(&link).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "این لینک معتبر نیست"})
	}

	if link.IsRevoked {
		return c.Status(fiber.StatusGone).JSON(fiber.Map{"error": "این لینک توسط دفتر فنی ابطال شده است"})
	}
	if link.ExpiresAt != nil && time.Now().After(*link.ExpiresAt) {
		return c.Status(fiber.StatusGone).JSON(fiber.Map{"error": "مهلت استفاده از این لینک منقضی شده است"})
	}

	var project models.Project
	if err := h.db.Select("id", "code", "title", "usage_type").First(&project, "id = ?", link.ProjectID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "پروژه یافت نشد"})
	}

	query := h.db.
		Where("project_id = ? AND visibility = ?", link.ProjectID, models.VisContractor).
		Preload("Versions", func(db *gorm.DB) *gorm.DB {
			return db.Order("version_number DESC").Limit(1)
		})
	if link.DocumentID != nil {
		query = query.Where("id = ?", *link.DocumentID)
	}

	var docs []models.DrawingDocument
	_ = query.Order("created_at DESC").Find(&docs).Error

	return c.JSON(fiber.Map{
		"label":      link.Label,
		"expires_at": link.ExpiresAt,
		"project": fiber.Map{
			"code":       project.Code,
			"title":      project.Title,
			"usage_type": project.UsageType,
		},
		"documents": docs,
	})
}
