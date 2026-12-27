package handlers

import (
	"crypto/rand"
	"fmt"
	"io"
	"log"
	"math/big"
	"mime"
	"path/filepath"
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/middleware"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/daftar-fani/backend/internal/sms"
	"github.com/daftar-fani/backend/internal/storage"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

type PartnerHandler struct {
	db         *gorm.DB
	cfg        *config.Config
	store      storage.Provider
	sms        *sms.Service
	messengers *MessengerHandler
}

func NewPartnerHandler(db *gorm.DB, cfg *config.Config, store storage.Provider, smsSvc *sms.Service) *PartnerHandler {
	return &PartnerHandler{db: db, cfg: cfg, store: store, sms: smsSvc}
}

func (h *PartnerHandler) SetMessengerHandler(m *MessengerHandler) {
	h.messengers = m
}

func (h *PartnerHandler) List(c *fiber.Ctx) error {
	var partners []models.PartnerEngineer
	if err := h.db.Order("created_at DESC").Find(&partners).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در دریافت لیست همکاران"})
	}
	return c.JSON(fiber.Map{"partners": partners})
}

func (h *PartnerHandler) Create(c *fiber.Ctx) error {
	var body struct {
		Name      string                  `json:"name"`
		Phone     string                  `json:"phone"`
		Specialty models.PartnerSpecialty `json:"specialty"`
		LicenseNo string                  `json:"license_no"`
		Notes     string                  `json:"notes"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فرمت اطلاعات نامعتبر است"})
	}
	body.Name = strings.TrimSpace(body.Name)
	body.Phone = strings.TrimSpace(body.Phone)
	if body.Name == "" || body.Phone == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "نام و شماره موبایل مهندس همکار الزامی است"})
	}
	if body.Specialty == "" {
		body.Specialty = models.SpecStructural
	}

	p := models.PartnerEngineer{
		Name:      body.Name,
		Phone:     body.Phone,
		Specialty: body.Specialty,
		LicenseNo: strings.TrimSpace(body.LicenseNo),
		Notes:     strings.TrimSpace(body.Notes),
		IsActive:  true,
	}
	if err := h.db.Create(&p).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت همکار"})
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"partner": p})
}

func (h *PartnerHandler) Update(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه همکار نامعتبر است"})
	}
	var p models.PartnerEngineer
	if err := h.db.First(&p, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "همکار یافت نشد"})
	}
	var body struct {
		Name      *string                  `json:"name"`
		Phone     *string                  `json:"phone"`
		Specialty *models.PartnerSpecialty `json:"specialty"`
		LicenseNo *string                  `json:"license_no"`
		Notes     *string                  `json:"notes"`
		IsActive  *bool                    `json:"is_active"`
	}
	_ = c.BodyParser(&body)
	if body.Name != nil && strings.TrimSpace(*body.Name) != "" {
		p.Name = strings.TrimSpace(*body.Name)
	}
	if body.Phone != nil && strings.TrimSpace(*body.Phone) != "" {
		p.Phone = strings.TrimSpace(*body.Phone)
	}
	if body.Specialty != nil {
		p.Specialty = *body.Specialty
	}
	if body.LicenseNo != nil {
		p.LicenseNo = strings.TrimSpace(*body.LicenseNo)
	}
	if body.Notes != nil {
		p.Notes = strings.TrimSpace(*body.Notes)
	}
	if body.IsActive != nil {
		p.IsActive = *body.IsActive
	}
	if err := h.db.Save(&p).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ویرایش همکار"})
	}
	return c.JSON(fiber.Map{"partner": p})
}

func (h *PartnerHandler) Delete(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه نامعتبر است"})
	}
	_ = h.db.Delete(&models.PartnerEngineer{}, "id = ?", id).Error
	return c.JSON(fiber.Map{"message": "همکار حذف شد"})
}

func (h *PartnerHandler) ListAssignments(c *fiber.Ctx) error {
	projectID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}
	var assignments []models.PartnerAssignment
	err = h.db.
		Where("project_id = ?", projectID).
		Preload("Partner").
		Order("created_at DESC").
		Find(&assignments).Error
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در دریافت ارجاعات"})
	}
	return c.JSON(fiber.Map{"assignments": assignments})
}

func (h *PartnerHandler) CreateAssignment(c *fiber.Ctx) error {
	projectID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}
	var body struct {
		PartnerID   string   `json:"partner_id"`
		StepID      string   `json:"step_id"`
		DueDate     string   `json:"due_date"`
		BaseFiles   []string `json:"base_file_keys"`
		ManagerNote string   `json:"manager_note"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فرمت اطلاعات نامعتبر است"})
	}
	partnerID, err := uuid.Parse(body.PartnerID)
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "انتخاب مهندس همکار الزامی است"})
	}
	var partner models.PartnerEngineer
	if err := h.db.First(&partner, "id = ?", partnerID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "مهندس همکار یافت نشد"})
	}

	var dueDate *time.Time
	if parsed, err := time.Parse("2006-01-02", strings.TrimSpace(body.DueDate)); err == nil {
		dueDate = &parsed
	}
	var stepID *uuid.UUID
	if parsed, err := uuid.Parse(strings.TrimSpace(body.StepID)); err == nil {
		stepID = &parsed
	}

	// Auto-attach the project's latest Phase 1 / Architectural PLAN files & record BaseVersionID
	baseFiles := body.BaseFiles
	var baseVersionID *uuid.UUID
	if len(baseFiles) == 0 {
		var planDocs []models.DrawingDocument
		_ = h.db.Where("project_id = ? AND category IN ? AND visibility <> ?", projectID, []models.DocumentCategory{models.CatPlan, models.CatPlanP1, models.CatPlanP2}, models.VisInternal).
			Preload("Versions", func(db *gorm.DB) *gorm.DB { return db.Order("version_number DESC").Limit(1) }).
			Order("created_at DESC").
			Find(&planDocs).Error
		for _, d := range planDocs {
			if len(d.Versions) > 0 {
				v := d.Versions[0]
				if baseVersionID == nil {
					vid := v.ID
					baseVersionID = &vid
				}
				baseFiles = append(baseFiles, v.ID.String())
			}
		}
	}

	assignment := models.PartnerAssignment{
		ProjectID:        projectID,
		StepID:           stepID,
		PartnerID:        partnerID,
		BaseVersionID:    baseVersionID,
		AccessToken:      generateSecureToken(18),
		Status:           models.AssignAssigned,
		DueDate:          dueDate,
		BaseFileKeysJSON: models.JSONB{"version_ids": baseFiles},
		ManagerNote:      strings.TrimSpace(body.ManagerNote),
	}

	err = h.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&assignment).Error; err != nil {
			return err
		}
		// Update project ball_in_court = PARTNER
		return tx.Model(&models.Project{}).Where("id = ?", projectID).Updates(map[string]any{
			"status":        models.ProjectStatusWaitingPartner,
			"ball_in_court": models.OwnerPartner,
		}).Error
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت ارجاع"})
	}

	if h.sms != nil {
		origin := "http://localhost:3001"
		if h.cfg != nil && len(h.cfg.CORSOrigins) > 0 && h.cfg.CORSOrigins[0] != "" {
			origin = strings.TrimRight(h.cfg.CORSOrigins[0], "/")
		}
		_, _ = h.sms.SendWithVars(&projectID, partner.Phone, "PARTNER", "PARTNER_ASSIGNED", false, map[string]string{
			"link": fmt.Sprintf("%s/partner/%s", origin, assignment.AccessToken),
		})
	}

	if h.messengers != nil {
		var prj models.Project
		if err := h.db.First(&prj, "id = ?", projectID).Error; err == nil {
			h.messengers.AutoDispatchPartnerAssignment(&prj, &partner, &assignment, baseFiles)
		}
	}

	assignment.Partner = &partner
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"assignment": assignment})
}

func partnerSpecialtyToDocCategory(spec models.PartnerSpecialty) models.DocumentCategory {
	switch spec {
	case models.SpecStructural:
		return models.CatStructural
	case models.SpecMechanical:
		return models.CatMechanical
	case models.SpecElectrical:
		return models.CatElectrical
	case models.SpecFacade:
		return models.CatFacade
	default:
		return models.CatOther
	}
}

func partnerSpecialtyLabelFA(spec models.PartnerSpecialty) string {
	switch spec {
	case models.SpecStructural:
		return "سازه"
	case models.SpecMechanical:
		return "تاسیسات مکانیک"
	case models.SpecElectrical:
		return "تاسیسات برق"
	case models.SpecSurvey:
		return "نقشه‌برداری"
	case models.SpecFacade:
		return "طراحی نما"
	default:
		return "مهندسی"
	}
}

func partnerSpecialtyMatchKeywords(spec models.PartnerSpecialty) []string {
	switch spec {
	case models.SpecStructural:
		return []string{"سازه"}
	case models.SpecMechanical:
		return []string{"مکانیک", "تاسیسات"}
	case models.SpecElectrical:
		return []string{"برق"}
	case models.SpecSurvey:
		return []string{"نقشه‌برداری", "نقشه برداری", "UTM", "utm"}
	case models.SpecFacade:
		return []string{"نما"}
	default:
		return []string{"معماری"}
	}
}

func publishPartnerOutputToProject(tx *gorm.DB, a *models.PartnerAssignment, approverID *uuid.UUID) error {
	if a.OutputFileKey == "" {
		return nil
	}
	var partner models.PartnerEngineer
	_ = tx.First(&partner, "id = ?", a.PartnerID).Error
	cat := partnerSpecialtyToDocCategory(partner.Specialty)
	title := fmt.Sprintf("نقشه تاییدشده %s (%s)", partnerSpecialtyLabelFA(partner.Specialty), partner.Name)
	ext := "PDF"
	if dot := strings.LastIndex(a.OutputFileName, "."); dot != -1 && dot+1 < len(a.OutputFileName) {
		ext = strings.ToUpper(a.OutputFileName[dot+1:])
	}
	doc := models.DrawingDocument{
		ProjectID:  a.ProjectID,
		StepID:     a.StepID,
		Title:      title,
		Category:   cat,
		Visibility: models.VisClient,
		Status:     models.DocApproved,
		CreatedBy:  approverID,
	}
	if err := tx.Create(&doc).Error; err != nil {
		return err
	}
	ver := models.DrawingVersion{
		DocumentID:    doc.ID,
		VersionNumber: 1,
		Label:         fmt.Sprintf("خروجی تاییدشده همکار (%s)", partner.Name),
		FileKey:       a.OutputFileKey,
		FileName:      a.OutputFileName,
		FileExt:       ext,
		MimeType:      "application/octet-stream",
		Status:        models.VerApproved,
		UploadedBy:    approverID,
	}
	if err := tx.Create(&ver).Error; err != nil {
		return err
	}
	doc.CurrentVersionID = &ver.ID
	if err := tx.Save(&doc).Error; err != nil {
		return err
	}

	// Auto-complete the matching workflow step & recalculate project progress %
	var steps []models.ProjectStep
	_ = tx.Where("project_id = ?", a.ProjectID).Order("order_index ASC, created_at ASC").Find(&steps).Error
	targetIdx := -1
	if a.StepID != nil {
		for i := range steps {
			if steps[i].ID == *a.StepID {
				targetIdx = i
				break
			}
		}
	}
	if targetIdx == -1 {
		kws := partnerSpecialtyMatchKeywords(partner.Specialty)
		for i := range steps {
			if steps[i].Status == models.StepStatusCompleted || steps[i].Status == models.StepStatusSkipped {
				continue
			}
			for _, kw := range kws {
				if strings.Contains(steps[i].Title, kw) {
					targetIdx = i
					break
				}
			}
			if targetIdx != -1 {
				break
			}
		}
	}
	if targetIdx != -1 {
		now := time.Now()
		steps[targetIdx].Status = models.StepStatusCompleted
		steps[targetIdx].CompletedAt = &now
		steps[targetIdx].Note = fmt.Sprintf("تایید خودکار خروجی %s (%s)", partnerSpecialtyLabelFA(partner.Specialty), partner.Name)
		_ = tx.Save(&steps[targetIdx]).Error
		// Unlock/activate next sequential pending step
		for j := targetIdx + 1; j < len(steps); j++ {
			if steps[j].Status == models.StepStatusPending {
				steps[j].Status = models.StepStatusInProgress
				_ = tx.Save(&steps[j]).Error
				break
			}
		}
	}
	return recalculateProject(tx, a.ProjectID)
}

func (h *PartnerHandler) ReviewAssignment(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه ارجاع نامعتبر است"})
	}
	var body struct {
		Action          string       `json:"action"` // APPROVED | REVISION_REQUESTED
		ManagerNote     string       `json:"manager_note"`
		QaChecked       bool         `json:"qa_checked"`
		QaChecklistJSON models.JSONB `json:"qa_checklist_json"`
		PublishToClient *bool        `json:"publish_to_client"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فرمت اطلاعات نامعتبر است"})
	}
	var a models.PartnerAssignment
	if err := h.db.First(&a, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "ارجاع یافت نشد"})
	}
	now := time.Now()
	actionUpper := strings.ToUpper(strings.TrimSpace(body.Action))
	if actionUpper != "APPROVED" && actionUpper != "REVISION_REQUESTED" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "وضعیت بررسی نامعتبر است"})
	}
	approved := actionUpper == "APPROVED"
	if approved {
		if a.OutputFileKey == "" {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "هنوز فایلی توسط همکار تحویل داده نشده است"})
		}
		if !body.QaChecked {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "تایید چک‌لیست کنترل کیفیت (QA/QC) پیش از تایید نهایی الزامی است"})
		}
		a.Status = models.AssignApproved
		a.ApprovedAt = &now
		a.ArchChangedAlert = false
		a.QaChecked = true
		if body.QaChecklistJSON != nil {
			a.QaChecklistJSON = body.QaChecklistJSON
		}
	} else {
		a.Status = models.AssignRevisionRequested
	}
	a.ManagerNote = strings.TrimSpace(body.ManagerNote)
	publishClient := body.PublishToClient == nil || *body.PublishToClient

	err = h.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Save(&a).Error; err != nil {
			return err
		}
		if approved {
			if publishClient {
				if err := publishPartnerOutputToProject(tx, &a, middleware.GetUserUUID(c)); err != nil {
					return err
				}
			}
			_ = tx.Model(&models.DraftApprovalItem{}).
				Where("assignment_id = ? AND status = ?", a.ID, "PENDING").
				Updates(map[string]any{"status": "APPROVED", "reviewed_at": now, "reviewed_by_user_id": middleware.GetUserUUID(c)}).Error
		} else {
			_ = tx.Model(&models.DraftApprovalItem{}).
				Where("assignment_id = ? AND status = ?", a.ID, "PENDING").
				Updates(map[string]any{"status": "REJECTED", "reviewer_note": a.ManagerNote, "reviewed_at": now, "reviewed_by_user_id": middleware.GetUserUUID(c)}).Error
		}
		return nil
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت بررسی"})
	}
	return c.JSON(fiber.Map{"assignment": a, "published_to_client": approved && publishClient})
}

// ReopenAssignment allows re-opening an already APPROVED partner assignment when architecture changes.
func (h *PartnerHandler) ReopenAssignment(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه ارجاع نامعتبر است"})
	}
	var body struct {
		ManagerNote string `json:"manager_note"`
	}
	_ = c.BodyParser(&body)

	var a models.PartnerAssignment
	if err := h.db.Preload("Partner").First(&a, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "ارجاع یافت نشد"})
	}
	a.Status = models.AssignRevisionRequested
	a.ApprovedAt = nil
	a.ArchChangedAlert = true
	if strings.TrimSpace(body.ManagerNote) != "" {
		a.ManagerNote = strings.TrimSpace(body.ManagerNote)
	} else {
		a.ManagerNote = "بازگشایی مجدد ارجاع به دلیل تغییرات نقشه معماری"
	}
	if err := h.db.Save(&a).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در بازگشایی ارجاع"})
	}
	if h.sms != nil && a.Partner != nil && a.Partner.Phone != "" {
		origin := "http://localhost:3001"
		if h.cfg != nil && len(h.cfg.CORSOrigins) > 0 && h.cfg.CORSOrigins[0] != "" {
			origin = strings.TrimRight(h.cfg.CORSOrigins[0], "/")
		}
		_, _ = h.sms.SendWithVars(&a.ProjectID, a.Partner.Phone, "PARTNER", "PARTNER_ASSIGNED", true, map[string]string{
			"link": fmt.Sprintf("%s/partner/%s", origin, a.AccessToken),
			"step": a.ManagerNote,
		})
	}
	return c.JSON(fiber.Map{"assignment": a, "message": "ارجاع با موفقیت بازگشایی و به همکار اطلاع داده شد"})
}

// ==================== PUBLIC PARTNER LOBBY ====================

func (h *PartnerHandler) GetPartnerLobby(c *fiber.Ctx) error {
	token := c.Params("token")
	if _, ok := middleware.ValidatePartnerCookie(c, h.cfg, token); !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error":        "لطفاً ابتدا احراز هویت پیامکی (OTP) را انجام دهید",
			"otp_required": true,
		})
	}
	var a models.PartnerAssignment
	err := h.db.
		Where("access_token = ?", token).
		Preload("Partner").
		Preload("Project").
		First(&a).Error
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "لینک لابی مهندس همکار معتبر نیست"})
	}
	if a.Partner == nil || a.Project == nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "اطلاعات همکار یا پروژه برای این ارجاع یافت نشد"})
	}

	// Resolve downloadable base architectural files (non-INTERNAL PLAN versions)
	var planDocs []models.DrawingDocument
	_ = h.db.Where("project_id = ? AND category IN ? AND visibility <> ?", a.ProjectID, []models.DocumentCategory{models.CatPlan, models.CatPlanP1, models.CatPlanP2}, models.VisInternal).
		Preload("Versions", func(db *gorm.DB) *gorm.DB { return db.Order("version_number DESC").Limit(1) }).
		Order("created_at DESC").
		Find(&planDocs).Error

	baseFiles := make([]fiber.Map, 0)
	for _, d := range planDocs {
		if len(d.Versions) > 0 {
			v := d.Versions[0]
			baseFiles = append(baseFiles, fiber.Map{
				"version_id":         v.ID,
				"title":              d.Title,
				"file_name":          v.FileName,
				"standard_file_name": v.StandardFileName,
				"file_ext":           v.FileExt,
				"version_number":     v.VersionNumber,
			})
		}
	}

	return c.JSON(fiber.Map{
		"assignment": fiber.Map{
			"id":                 a.ID,
			"status":             a.Status,
			"due_date":           a.DueDate,
			"manager_note":       a.ManagerNote,
			"partner_note":       a.PartnerNote,
			"output_file_name":   a.OutputFileName,
			"submitted_at":       a.SubmittedAt,
			"base_version_id":    a.BaseVersionID,
			"arch_changed_alert": a.ArchChangedAlert,
		},
		"partner_name": a.Partner.Name,
		"specialty":    a.Partner.Specialty,
		"base_files":   baseFiles,
		"project": fiber.Map{
			"code":       a.Project.Code,
			"title":      a.Project.Title,
			"usage_type": a.Project.UsageType,
		},
	})
}

// ServePartnerOutput lets authenticated staff (OWNER / TECH_PARTNER) download a partner's submitted file before approving it.
func (h *PartnerHandler) ServePartnerOutput(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه ارجاع نامعتبر است"})
	}
	var a models.PartnerAssignment
	if err := h.db.First(&a, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "ارجاع یافت نشد"})
	}
	if a.OutputFileKey == "" {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "فایل خروجی برای این ارجاع ثبت نشده است"})
	}
	data, err := h.store.Read(c.Context(), a.OutputFileKey)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "فایل در فضای ذخیره‌سازی یافت نشد"})
	}
	ext := strings.ToLower(filepath.Ext(a.OutputFileName))
	contentType := "application/octet-stream"
	if ext == ".pdf" {
		contentType = "application/pdf"
	}
	c.Set("Content-Type", contentType)
	c.Set("X-Content-Type-Options", "nosniff")
	safeName := filepath.Base(a.OutputFileName)
	dispType := "attachment"
	if c.Query("download") != "1" && ext == ".pdf" {
		dispType = "inline"
	}
	if cd := mime.FormatMediaType(dispType, map[string]string{"filename": safeName}); cd != "" {
		c.Set("Content-Disposition", cd)
	} else {
		c.Set("Content-Disposition", dispType)
	}
	return c.Send(data)
}

func (h *PartnerHandler) UploadPartnerOutput(c *fiber.Ctx) error {
	token := c.Params("token")
	if _, ok := middleware.ValidatePartnerCookie(c, h.cfg, token); !ok {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "نشست احراز هویت همکار معتبر نیست"})
	}
	var a models.PartnerAssignment
	if err := h.db.Where("access_token = ?", token).Preload("Project").First(&a).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "لینک معتبر نیست"})
	}
	if a.Status == models.AssignApproved {
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{
			"error": "این ارجاع قبلاً تایید نهایی شده است؛ برای ارسال نسخه اصلاحی ابتدا باید توسط مدیر بازگشایی شود",
		})
	}

	fh, err := c.FormFile("file")
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فایل خروجی ارسال نشده است"})
	}
	if fh.Size > 25*1024*1024 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "حجم فایل خروجی نباید بیش از ۲۵ مگابایت باشد"})
	}
	ext := strings.ToLower(filepath.Ext(fh.Filename))
	switch ext {
	case ".dwg", ".dxf", ".pdf":
	default:
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "فقط فایل اتوکد (DWG / DXF) یا PDF مجاز است",
		})
	}
	f, err := fh.Open()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در خواندن فایل"})
	}
	defer f.Close()
	data, err := io.ReadAll(f)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در پردازش فایل"})
	}

	res, err := h.store.Upload(
		c.Context(),
		fmt.Sprintf("projects/%s/partner-outputs", a.ProjectID.String()),
		fh.Filename,
		fh.Header.Get("Content-Type"),
		data,
	)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در آپلود خروجی"})
	}

	now := time.Now()
	a.OutputFileKey = res.Key
	a.OutputFileName = fh.Filename
	a.PartnerNote = strings.TrimSpace(c.FormValue("partner_note"))
	a.Status = models.AssignSubmitted
	a.SubmittedAt = &now

	err = h.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Save(&a).Error; err != nil {
			return err
		}
		// Expire any previous PENDING draft items for this assignment so the queue stays clean
		_ = tx.Model(&models.DraftApprovalItem{}).
			Where("assignment_id = ? AND status = ?", a.ID, "PENDING").
			Updates(map[string]any{"status": "REJECTED", "reviewer_note": "جایگزین‌شده با ارسال جدید همکار", "reviewed_at": now}).Error
		pid := a.ProjectID
		draft := models.DraftApprovalItem{
			ProjectID:    &pid,
			AssignmentID: &a.ID,
			ItemType:     "PARTNER_OUTPUT",
			Status:       "PENDING",
			PayloadJSON: models.JSONB{
				"file_name":    fh.Filename,
				"file_key":     res.Key,
				"partner_note": a.PartnerNote,
			},
		}
		return tx.Create(&draft).Error
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت خروجی همکار"})
	}

	// Notify owner via SMS
	var owner models.User
	if err := h.db.Where("role = ?", models.RoleOwner).First(&owner).Error; err == nil && h.sms != nil {
		_, _ = h.sms.Send(&a.ProjectID, owner.Phone, "OWNER", "PARTNER_SUBMITTED", false)
	}

	return c.JSON(fiber.Map{
		"message": "فایل خروجی با موفقیت ارسال و در صف تایید مدیر قرار گرفت",
		"status":  a.Status,
	})
}

func (h *PartnerHandler) RequestPartnerOTP(c *fiber.Ctx) error {
	token := c.Params("token")
	var body struct {
		Phone string `json:"phone"`
	}
	_ = c.BodyParser(&body)
	phone := strings.TrimSpace(body.Phone)

	var a models.PartnerAssignment
	if err := h.db.Where("access_token = ?", token).Preload("Partner").First(&a).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "لینک لابی همکار معتبر نیست"})
	}
	if phone == "" || a.Partner == nil || phone != a.Partner.Phone {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "شماره موبایل واردشده با شماره ثبت‌شده مهندس همکار مطابقت ندارد",
		})
	}

	n, _ := rand.Int(rand.Reader, big.NewInt(900000))
	code := fmt.Sprintf("%06d", n.Int64()+100000)
	hash, _ := bcrypt.GenerateFromPassword([]byte(code), bcrypt.DefaultCost)

	otp := models.ClientOtpSession{
		ProjectID: a.ProjectID,
		Phone:     phone,
		CodeHash:  string(hash),
		ExpiresAt: time.Now().Add(5 * time.Minute),
	}
	if err := h.db.Create(&otp).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ارسال کد تایید"})
	}

	log.Printf("[DEV PARTNER OTP] token=%s phone=%s code=%s", token, phone, code)
	resp := fiber.Map{
		"message":    "کد تایید به شماره موبایل شما ارسال شد",
		"expires_at": otp.ExpiresAt,
	}
	if h.cfg != nil && h.cfg.AppEnv != "production" {
		resp["dev_code"] = code
	}
	return c.JSON(resp)
}

func (h *PartnerHandler) VerifyPartnerOTP(c *fiber.Ctx) error {
	token := c.Params("token")
	var body struct {
		Phone string `json:"phone"`
		Code  string `json:"code"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "درخواست نامعتبر است"})
	}

	var a models.PartnerAssignment
	if err := h.db.Where("access_token = ?", token).Preload("Partner").First(&a).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "لینک معتبر نیست"})
	}
	if a.Partner == nil || strings.TrimSpace(body.Phone) != a.Partner.Phone {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "شماره موبایل نامعتبر است"})
	}

	var otp models.ClientOtpSession
	err := h.db.
		Where("project_id = ? AND phone = ? AND verified_at IS NULL AND expires_at > ?", a.ProjectID, strings.TrimSpace(body.Phone), time.Now()).
		Order("created_at DESC").
		First(&otp).Error
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "کد تایید منقضی شده یا درخواست نشده است"})
	}
	if err := bcrypt.CompareHashAndPassword([]byte(otp.CodeHash), []byte(strings.TrimSpace(body.Code))); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "کد تایید اشتباه است"})
	}

	now := time.Now()
	otp.VerifiedAt = &now
	_ = h.db.Save(&otp).Error

	// Issue signed httpOnly cookie for server-side Partner OTP session enforcement
	if signed, exp, err := middleware.GeneratePartnerJWT(h.cfg, &a); err == nil {
		c.Cookie(&fiber.Cookie{
			Name:     middleware.PartnerCookieName,
			Value:    signed,
			Expires:  exp,
			HTTPOnly: true,
			Secure:   h.cfg.CookieSecure,
			SameSite: "Lax",
			Domain:   h.cfg.CookieDomain,
			Path:     "/",
		})
	}
	return c.JSON(fiber.Map{"verified": true, "message": "احراز هویت با موفقیت انجام شد"})
}
