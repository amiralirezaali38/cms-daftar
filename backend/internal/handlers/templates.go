package handlers

import (
	"fmt"
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/middleware"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type TemplateHandler struct {
	db *gorm.DB
}

func NewTemplateHandler(db *gorm.DB) *TemplateHandler {
	return &TemplateHandler{db: db}
}

type TemplateStepInput struct {
	Title                  string           `json:"title"`
	Description            string           `json:"description"`
	OrderIndex             int              `json:"order_index"`
	WeightPercent          int              `json:"weight_percent"`
	EstimatedDays          int              `json:"estimated_days"`
	IsParallel             bool             `json:"is_parallel"`
	DefaultOwnerRole       models.OwnerRole `json:"default_owner_role"`
	RequiresClientApproval bool             `json:"requires_client_approval"`
	RequiresFile           bool             `json:"requires_file"`
}

type TemplateRequest struct {
	Name        string              `json:"name"`
	Description string              `json:"description"`
	IsActive    *bool               `json:"is_active"`
	Steps       []TemplateStepInput `json:"steps"`
}

func (h *TemplateHandler) List(c *fiber.Ctx) error {
	var templates []models.WorkflowTemplate
	err := h.db.
		Preload("Steps", func(db *gorm.DB) *gorm.DB {
			return db.Order("order_index ASC, created_at ASC")
		}).
		Order("is_system DESC, created_at ASC").
		Find(&templates).Error
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در دریافت قالب‌ها"})
	}
	return c.JSON(fiber.Map{"templates": templates})
}

func (h *TemplateHandler) Get(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه قالب نامعتبر است"})
	}
	var tpl models.WorkflowTemplate
	err = h.db.
		Preload("Steps", func(db *gorm.DB) *gorm.DB {
			return db.Order("order_index ASC, created_at ASC")
		}).
		First(&tpl, "id = ?", id).Error
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "قالب یافت نشد"})
	}
	return c.JSON(fiber.Map{"template": tpl})
}

func (h *TemplateHandler) Create(c *fiber.Ctx) error {
	var req TemplateRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فرمت اطلاعات نامعتبر است"})
	}
	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "نام قالب الزامی است"})
	}

	isActive := true
	if req.IsActive != nil {
		isActive = *req.IsActive
	}

	slug := fmt.Sprintf("custom-%d-%s", time.Now().Unix(), uuid.NewString()[:6])
	tpl := models.WorkflowTemplate{
		Name:        req.Name,
		Slug:        slug,
		Description: strings.TrimSpace(req.Description),
		IsSystem:    false,
		IsActive:    isActive,
		CreatedBy:   middleware.GetUserUUID(c),
	}

	for i, s := range req.Steps {
		if strings.TrimSpace(s.Title) == "" {
			continue
		}
		role := s.DefaultOwnerRole
		if role == "" {
			role = models.OwnerOffice
		}
		orderIdx := s.OrderIndex
		if orderIdx <= 0 {
			orderIdx = i + 1
		}
		estDays := s.EstimatedDays
		if estDays <= 0 {
			estDays = 3
		}
		tpl.Steps = append(tpl.Steps, models.WorkflowTemplateStep{
			Title:                  strings.TrimSpace(s.Title),
			Description:            strings.TrimSpace(s.Description),
			OrderIndex:             orderIdx,
			WeightPercent:          s.WeightPercent,
			EstimatedDays:          estDays,
			IsParallel:             s.IsParallel,
			DefaultOwnerRole:       role,
			RequiresClientApproval: s.RequiresClientApproval,
			RequiresFile:           s.RequiresFile,
		})
	}

	if err := h.db.Create(&tpl).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ذخیره قالب"})
	}

	_ = h.db.Create(&models.AuditLog{
		UserID:     middleware.GetUserUUID(c),
		IP:         middleware.GetRealIP(c),
		Action:     "TEMPLATE_CREATED",
		EntityType: "workflow_template",
		EntityID:   tpl.ID.String(),
		MetaJSON:   models.JSONB{"name": tpl.Name, "steps_count": len(tpl.Steps)},
	}).Error

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"template": tpl})
}

func (h *TemplateHandler) Update(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه قالب نامعتبر است"})
	}

	var tpl models.WorkflowTemplate
	if err := h.db.First(&tpl, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "قالب یافت نشد"})
	}

	var req TemplateRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فرمت اطلاعات نامعتبر است"})
	}

	err = h.db.Transaction(func(tx *gorm.DB) error {
		if strings.TrimSpace(req.Name) != "" {
			tpl.Name = strings.TrimSpace(req.Name)
		}
		tpl.Description = strings.TrimSpace(req.Description)
		if req.IsActive != nil {
			tpl.IsActive = *req.IsActive
		}
		if err := tx.Save(&tpl).Error; err != nil {
			return err
		}

		if req.Steps != nil {
			if err := tx.Where("template_id = ?", tpl.ID).Delete(&models.WorkflowTemplateStep{}).Error; err != nil {
				return err
			}
			newSteps := make([]models.WorkflowTemplateStep, 0, len(req.Steps))
			for i, s := range req.Steps {
				if strings.TrimSpace(s.Title) == "" {
					continue
				}
				role := s.DefaultOwnerRole
				if role == "" {
					role = models.OwnerOffice
				}
				estDays := s.EstimatedDays
				if estDays <= 0 {
					estDays = 3
				}
				newSteps = append(newSteps, models.WorkflowTemplateStep{
					TemplateID:             tpl.ID,
					Title:                  strings.TrimSpace(s.Title),
					Description:            strings.TrimSpace(s.Description),
					OrderIndex:             i + 1,
					WeightPercent:          s.WeightPercent,
					EstimatedDays:          estDays,
					IsParallel:             s.IsParallel,
					DefaultOwnerRole:       role,
					RequiresClientApproval: s.RequiresClientApproval,
					RequiresFile:           s.RequiresFile,
				})
			}
			if len(newSteps) > 0 {
				if err := tx.Create(&newSteps).Error; err != nil {
					return err
				}
			}
		}
		return nil
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ویرایش قالب"})
	}

	_ = h.db.Preload("Steps", func(db *gorm.DB) *gorm.DB {
		return db.Order("order_index ASC, created_at ASC")
	}).First(&tpl, "id = ?", tpl.ID).Error

	return c.JSON(fiber.Map{"template": tpl})
}

func (h *TemplateHandler) Delete(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه قالب نامعتبر است"})
	}

	var tpl models.WorkflowTemplate
	if err := h.db.First(&tpl, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "قالب یافت نشد"})
	}
	if tpl.IsSystem {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "قالب‌های پیش‌فرض سیستمی قابل حذف نیستند"})
	}

	if err := h.db.Delete(&tpl).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در حذف قالب"})
	}
	return c.JSON(fiber.Map{"message": "قالب با موفقیت حذف شد"})
}

func (h *TemplateHandler) SaveProjectAsTemplate(c *fiber.Ctx) error {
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

	var body struct {
		Name        string `json:"name"`
		Description string `json:"description"`
	}
	_ = c.BodyParser(&body)

	name := strings.TrimSpace(body.Name)
	if name == "" {
		name = "قالب برگرفته از " + project.Title
	}
	desc := strings.TrimSpace(body.Description)
	if desc == "" {
		desc = "ذخیره‌شده از پروژه " + project.Code
	}

	tpl := models.WorkflowTemplate{
		Name:        name,
		Slug:        fmt.Sprintf("from-prj-%d-%s", time.Now().Unix(), uuid.NewString()[:6]),
		Description: desc,
		IsSystem:    false,
		IsActive:    true,
		CreatedBy:   middleware.GetUserUUID(c),
	}

	for i, s := range project.Steps {
		tpl.Steps = append(tpl.Steps, models.WorkflowTemplateStep{
			Title:                  s.Title,
			Description:            s.Description,
			OrderIndex:             i + 1,
			WeightPercent:          s.WeightPercent,
			EstimatedDays:          s.EstimatedDays,
			IsParallel:             s.IsParallel,
			DefaultOwnerRole:       s.BallInCourt,
			RequiresClientApproval: s.RequiresClientApproval,
			RequiresFile:           s.RequiresFile,
		})
	}

	if err := h.db.Create(&tpl).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ذخیره قالب جدید"})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"template": tpl})
}
