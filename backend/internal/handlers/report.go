package handlers

import (
	"fmt"
	"strings"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/daftar-fani/backend/internal/stamp"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type ReportHandler struct {
	db  *gorm.DB
	cfg *config.Config
}

func NewReportHandler(db *gorm.DB, cfg *config.Config) *ReportHandler {
	return &ReportHandler{db: db, cfg: cfg}
}

func (h *ReportHandler) ProjectReportPDF(c *fiber.Ctx) error {
	if !getSettingBool(h.db, "modules.pdf_report", true) {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "ماژول صدور شناسنامه PDF غیرفعال است"})
	}

	projectID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}

	var project models.Project
	err = h.db.
		Preload("Steps", func(db *gorm.DB) *gorm.DB {
			return db.Order("order_index ASC, created_at ASC")
		}).
		First(&project, "id = ?", projectID).Error
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "پروژه یافت نشد"})
	}

	var docs []models.DrawingDocument
	_ = h.db.Where("project_id = ?", projectID).Order("created_at DESC").Find(&docs).Error

	var stampLogs []models.StampApplicationLog
	_ = h.db.Where("project_id = ?", projectID).Order("created_at DESC").Find(&stampLogs).Error

	origin := "http://localhost:3000"
	if len(h.cfg.CORSOrigins) > 0 && h.cfg.CORSOrigins[0] != "" {
		origin = strings.TrimRight(h.cfg.CORSOrigins[0], "/")
	}
	lobbyURL := fmt.Sprintf("%s/lobby/%s", origin, project.AccessToken)

	pdfBytes := stamp.GenerateProjectReportPDF(&project, docs, stampLogs, lobbyURL)

	c.Set("Content-Type", "application/pdf")
	c.Set("Content-Disposition", fmt.Sprintf(`attachment; filename="certificate-%s.pdf"`, project.Code))
	return c.Send(pdfBytes)
}
