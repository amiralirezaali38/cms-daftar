package handlers

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/middleware"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/daftar-fani/backend/internal/sms"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

type ProjectHandler struct {
	db  *gorm.DB
	sms *sms.Service
}

func NewProjectHandler(db *gorm.DB, smsSvc *sms.Service) *ProjectHandler {
	return &ProjectHandler{db: db, sms: smsSvc}
}

func (h *ProjectHandler) getQueueMode() string {
	var s models.Setting
	if err := h.db.Where("key = ?", "workflow.queue_mode").First(&s).Error; err == nil {
		if v, ok := s.Value["value"].(string); ok && v != "" {
			return strings.ToUpper(v)
		}
	}
	return "FIFO"
}

func sortProjectsByQueueMode(projects []models.Project, mode string) {
	isWaiting := func(st models.ProjectStatus) bool {
		return st == models.ProjectStatusWaitingClient ||
			st == models.ProjectStatusWaitingOrg ||
			st == models.ProjectStatusWaitingPartner
	}
	isClosed := func(st models.ProjectStatus) bool {
		return st == models.ProjectStatusCompleted || st == models.ProjectStatusArchived
	}

	sort.SliceStable(projects, func(i, j int) bool {
		pi, pj := projects[i], projects[j]

		// Closed items always go to bottom
		ci, cj := isClosed(pi.Status), isClosed(pj.Status)
		if ci != cj {
			return !ci
		}

		// In FIFO mode, waiting cases yield active queue slots
		if mode == "FIFO" {
			wi, wj := isWaiting(pi.Status), isWaiting(pj.Status)
			if wi != wj {
				return !wi
			}
		}

		// VIP always comes before NORMAL within active queue
		if pi.Priority != pj.Priority {
			return pi.Priority == models.PriorityVIP
		}

		switch mode {
		case "MANUAL":
			if pi.ManualOrder != pj.ManualOrder {
				return pi.ManualOrder < pj.ManualOrder
			}
			return pi.CreatedAt.Before(pj.CreatedAt)
		case "DEADLINE":
			if pi.DueDate != nil && pj.DueDate != nil {
				return pi.DueDate.Before(*pj.DueDate)
			}
			if pi.DueDate != nil {
				return true
			}
			if pj.DueDate != nil {
				return false
			}
			return pi.CreatedAt.Before(pj.CreatedAt)
		default: // FIFO: older first
			return pi.CreatedAt.Before(pj.CreatedAt)
		}
	})

	rank := 1
	for i := range projects {
		if projects[i].Status == models.ProjectStatusActive {
			projects[i].QueueRank = rank
			rank++
		}
	}
}

func recalculateProject(tx *gorm.DB, projectID uuid.UUID) error {
	var project models.Project
	if err := tx.First(&project, "id = ?", projectID).Error; err != nil {
		return err
	}

	var steps []models.ProjectStep
	if err := tx.Where("project_id = ?", projectID).Order("order_index ASC, created_at ASC").Find(&steps).Error; err != nil {
		return err
	}

	if len(steps) == 0 {
		return nil
	}

	totalWeight := 0
	doneWeight := 0
	allDone := true
	var currentStep *models.ProjectStep

	for i := range steps {
		s := &steps[i]
		totalWeight += s.WeightPercent
		if s.Status == models.StepStatusCompleted || s.Status == models.StepStatusSkipped {
			doneWeight += s.WeightPercent
		} else {
			allDone = false
			if currentStep == nil {
				currentStep = s
			}
		}
	}

	progress := 0
	if totalWeight > 0 {
		progress = (doneWeight * 100) / totalWeight
		if progress > 100 {
			progress = 100
		}
	} else if allDone {
		progress = 100
	}

	project.ProgressPercent = progress

	if project.Status != models.ProjectStatusArchived && project.Status != models.ProjectStatusOnHold {
		if allDone {
			project.Status = models.ProjectStatusCompleted
			project.BallInCourt = models.OwnerOffice
			// AUTO-PUBLISH completed project to Portfolio / Resume showcase (idempotent)
			autoPublishProjectToPortfolio(tx, &project)
		} else if currentStep != nil {
			// Auto-schedule calendar reminder when an inspection/org step becomes active
			autoScheduleStepEvent(tx, &project, currentStep)
			project.BallInCourt = currentStep.BallInCourt
			switch currentStep.Status {
			case models.StepStatusWaitingClient:
				project.Status = models.ProjectStatusWaitingClient
				project.BallInCourt = models.OwnerClient
			case models.StepStatusWaitingOrg:
				project.Status = models.ProjectStatusWaitingOrg
				project.BallInCourt = models.OwnerOrg
			case models.StepStatusWaitingPartner:
				project.Status = models.ProjectStatusWaitingPartner
				project.BallInCourt = models.OwnerPartner
			default:
				switch currentStep.BallInCourt {
				case models.OwnerClient:
					project.Status = models.ProjectStatusWaitingClient
				case models.OwnerOrg:
					project.Status = models.ProjectStatusWaitingOrg
				case models.OwnerPartner:
					project.Status = models.ProjectStatusWaitingPartner
				default:
					project.Status = models.ProjectStatusActive
				}
			}
		}
	}

	return tx.Save(&project).Error
}

func usageToPortfolioCategory(usage string) string {
	switch {
	case strings.Contains(usage, "ویلا"):
		return "VILLA"
	case strings.Contains(usage, "بازسازی"):
		return "RENOVATION"
	case strings.Contains(usage, "تجاری") && !strings.Contains(usage, "مسکونی"):
		return "COMMERCIAL"
	case strings.Contains(usage, "مسکونی"):
		return "RESIDENTIAL"
	default:
		return "OTHER"
	}
}

func autoPublishProjectToPortfolio(tx *gorm.DB, project *models.Project) {
	var existing int64
	_ = tx.Model(&models.PortfolioProject{}).Where("project_id = ?", project.ID).Count(&existing).Error
	if existing > 0 {
		return
	}

	var docs []models.DrawingDocument
	_ = tx.Where("project_id = ? AND visibility <> ?", project.ID, models.VisInternal).
		Preload("Versions", func(db *gorm.DB) *gorm.DB { return db.Order("version_number DESC").Limit(1) }).
		Find(&docs).Error

	docRefs := make([]map[string]any, 0)
	coverURL := ""
	pdfURL := ""
	for _, d := range docs {
		if len(d.Versions) > 0 {
			v := d.Versions[0]
			fURL := fmt.Sprintf("/api/v1/versions/%s/file", v.ID.String())
			docRefs = append(docRefs, map[string]any{
				"title": d.Title,
				"ext":   v.FileExt,
				"url":   fURL,
			})
			if coverURL == "" && (v.FileExt == "PNG" || v.FileExt == "JPG" || v.FileExt == "JPEG" || v.FileExt == "WEBP") {
				coverURL = fURL
			}
			if pdfURL == "" && v.FileExt == "PDF" {
				pdfURL = fURL
			}
		}
	}

	yearLabel := fmt.Sprintf("%d", time.Now().Year()-621)
	summary := fmt.Sprintf("پروژه %s با کاربری %s به متراژ %.0f متر مربع در %d طبقه. آدرس: %s. این پروژه به صورت کامل طراحی و تکمیل شده است.",
		project.Title, project.UsageType, project.AreaSqm, project.Floors, project.Address)

	pf := models.PortfolioProject{
		ProjectID:    &project.ID,
		Title:        project.Title,
		Category:     usageToPortfolioCategory(project.UsageType),
		AreaSqm:      project.AreaSqm,
		Floors:       project.Floors,
		CityDistrict: project.Address,
		YearLabel:    yearLabel,
		CoverFileKey: coverURL,
		GalleryJSON: models.JSONB{
			"cover_url": coverURL,
			"pdf_url":   pdfURL,
			"documents": docRefs,
		},
		Summary:     summary,
		IsFeatured:  project.Priority == models.PriorityVIP,
		IsPublished: true,
	}
	_ = tx.Create(&pf).Error
}

func autoScheduleStepEvent(tx *gorm.DB, project *models.Project, step *models.ProjectStep) {
	var evType models.CalendarEventType
	switch {
	case strings.Contains(step.Title, "بازدید"):
		evType = models.EventVisit
	case strings.Contains(step.Title, "شهرداری"), strings.Contains(step.Title, "نظام مهندسی"), strings.Contains(step.Title, "آتش‌نشانی"):
		evType = models.EventOrgReview
	default:
		return
	}

	title := fmt.Sprintf("%s — %s", step.Title, project.Title)
	var cnt int64
	_ = tx.Model(&models.CalendarEvent{}).Where("project_id = ? AND title = ?", project.ID, title).Count(&cnt).Error
	if cnt > 0 {
		return
	}

	evDate := time.Now().AddDate(0, 0, 1).Format("2006-01-02")
	_ = tx.Create(&models.CalendarEvent{
		ProjectID: &project.ID,
		Title:     title,
		EventType: evType,
		EventDate: evDate,
		StartTime: "10:00",
		Notes:     "ثبت‌شده به‌صورت خودکار توسط سامانه برای یادآوری مهندس",
	}).Error
}

func generateAccessToken() string {
	b := make([]byte, 24)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func (h *ProjectHandler) generateProjectCode() string {
	var count int64
	_ = h.db.Model(&models.Project{}).Count(&count).Error
	year := time.Now().Year() - 621 // approximate Solar Hijri year
	return fmt.Sprintf("PRJ-%d-%03d", year, count+1)
}

func (h *ProjectHandler) List(c *fiber.Ctx) error {
	statusFilter := strings.ToUpper(strings.TrimSpace(c.Query("status")))
	priorityFilter := strings.ToUpper(strings.TrimSpace(c.Query("priority")))
	ballFilter := strings.ToUpper(strings.TrimSpace(c.Query("ball_in_court")))
	q := strings.TrimSpace(c.Query("q"))
	mode := strings.ToUpper(strings.TrimSpace(c.Query("mode")))
	if mode == "" {
		mode = h.getQueueMode()
	}

	query := h.db.Model(&models.Project{})
	if statusFilter != "" && statusFilter != "ALL" {
		query = query.Where("status = ?", statusFilter)
	}
	if priorityFilter != "" && priorityFilter != "ALL" {
		query = query.Where("priority = ?", priorityFilter)
	}
	if ballFilter != "" && ballFilter != "ALL" {
		query = query.Where("ball_in_court = ?", ballFilter)
	}
	if q != "" {
		like := "%" + q + "%"
		query = query.Where(
			"title ILIKE ? OR code ILIKE ? OR client_name ILIKE ? OR client_national_id ILIKE ? OR client_phone ILIKE ?",
			like, like, like, like, like,
		)
	}

	var projects []models.Project
	if err := query.Find(&projects).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در دریافت لیست پروژه‌ها"})
	}

	sortProjectsByQueueMode(projects, mode)

	return c.JSON(fiber.Map{
		"projects":   projects,
		"queue_mode": mode,
	})
}

type CreateProjectRequest struct {
	Title            string                 `json:"title"`
	ClientName       string                 `json:"client_name"`
	ClientNationalID string                 `json:"client_national_id"`
	ClientPhone      string                 `json:"client_phone"`
	Address          string                 `json:"address"`
	AreaSqm          float64                `json:"area_sqm"`
	Floors           int                    `json:"floors"`
	UsageType        string                 `json:"usage_type"`
	TemplateID       string                 `json:"template_id"`
	Priority         models.ProjectPriority `json:"priority"`
	DueDate          string                 `json:"due_date"` // YYYY-MM-DD
	ContractAmount   int64                  `json:"contract_amount"`
}

func (h *ProjectHandler) Create(c *fiber.Ctx) error {
	var req CreateProjectRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فرمت اطلاعات نامعتبر است"})
	}

	req.Title = strings.TrimSpace(req.Title)
	req.ClientName = strings.TrimSpace(req.ClientName)
	if req.Title == "" || req.ClientName == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "عنوان پروژه و نام کارفرما الزامی است"})
	}

	if req.Priority != models.PriorityVIP {
		req.Priority = models.PriorityNormal
	}
	if req.Floors <= 0 {
		req.Floors = 1
	}
	if strings.TrimSpace(req.UsageType) == "" {
		req.UsageType = "مسکونی"
	}

	// Secretary & Intern project creation MUST be approved by OWNER or TECH_PARTNER before going live / sending SMS
	callerRole, _ := c.Locals(middleware.UserRoleContextKey).(models.UserRole)
	if callerRole == models.RoleSecretary || callerRole == models.RoleIntern {
		draft := models.DraftApprovalItem{
			SubmittedByUserID: middleware.GetUserUUID(c),
			ItemType:          "PROJECT_CREATE",
			Status:            "PENDING",
			PayloadJSON: models.JSONB{
				"title":              req.Title,
				"client_name":        req.ClientName,
				"client_national_id": strings.TrimSpace(req.ClientNationalID),
				"client_phone":       strings.TrimSpace(req.ClientPhone),
				"address":            strings.TrimSpace(req.Address),
				"area_sqm":           req.AreaSqm,
				"floors":             req.Floors,
				"usage_type":         req.UsageType,
				"template_id":        req.TemplateID,
				"priority":           string(req.Priority),
				"due_date":           req.DueDate,
				"contract_amount":    req.ContractAmount,
			},
		}
		if err := h.db.Create(&draft).Error; err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت پیش‌نویس پروژه"})
		}
		_ = h.db.Create(&models.AuditLog{
			UserID:     middleware.GetUserUUID(c),
			IP:         middleware.GetRealIP(c),
			Action:     "PROJECT_CREATE_DRAFT_SUBMITTED",
			EntityType: "draft_approval_item",
			EntityID:   draft.ID.String(),
			MetaJSON:   models.JSONB{"title": req.Title, "client_name": req.ClientName},
		}).Error
		return c.Status(fiber.StatusAccepted).JSON(fiber.Map{
			"queued_for_approval": true,
			"message":             "درخواست تعریف پروژه برای تایید مهندس یا همکار فنی در کارتابل پیش‌نویس‌ها ثبت شد (تا زمان تایید، پیامکی ارسال نمی‌شود).",
			"draft":               draft,
		})
	}

	var project *models.Project
	err := h.db.Transaction(func(tx *gorm.DB) error {
		var txErr error
		project, txErr = h.createProjectInTx(tx, req, middleware.GetUserUUID(c), middleware.GetRealIP(c))
		return txErr
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error()})
	}

	_ = h.db.Preload("Steps", func(db *gorm.DB) *gorm.DB {
		return db.Order("order_index ASC, created_at ASC")
	}).First(project, "id = ?", project.ID).Error

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"project": project})
}

func (h *ProjectHandler) createProjectInTx(tx *gorm.DB, req CreateProjectRequest, userID *uuid.UUID, ip string) (*models.Project, error) {
	if req.Priority != models.PriorityVIP {
		req.Priority = models.PriorityNormal
	}
	if req.Floors <= 0 {
		req.Floors = 1
	}
	if strings.TrimSpace(req.UsageType) == "" {
		req.UsageType = "مسکونی"
	}

	var tplID *uuid.UUID
	var tplSteps []models.WorkflowTemplateStep
	totalEstimatedDays := 0
	if strings.TrimSpace(req.TemplateID) != "" {
		parsed, err := uuid.Parse(req.TemplateID)
		if err != nil {
			return nil, fmt.Errorf("شناسه قالب نامعتبر است")
		}
		var tpl models.WorkflowTemplate
		if err := tx.Preload("Steps", func(db *gorm.DB) *gorm.DB {
			return db.Order("order_index ASC, created_at ASC")
		}).First(&tpl, "id = ?", parsed).Error; err != nil {
			return nil, fmt.Errorf("قالب انتخاب‌شده یافت نشد")
		}
		tplID = &tpl.ID
		tplSteps = tpl.Steps
		for _, s := range tplSteps {
			if !s.IsParallel {
				totalEstimatedDays += s.EstimatedDays
			}
		}
	}

	var dueDate *time.Time
	if strings.TrimSpace(req.DueDate) != "" {
		if parsed, err := time.Parse("2006-01-02", req.DueDate); err == nil {
			dueDate = &parsed
		}
	} else if totalEstimatedDays > 0 {
		est := time.Now().AddDate(0, 0, totalEstimatedDays)
		dueDate = &est
	}

	var maxOrder int
	_ = tx.Model(&models.Project{}).Select("COALESCE(MAX(manual_order), 0)").Scan(&maxOrder).Error

	project := models.Project{
		Code:             h.generateProjectCode(),
		Title:            req.Title,
		ClientName:       req.ClientName,
		ClientNationalID: strings.TrimSpace(req.ClientNationalID),
		ClientPhone:      strings.TrimSpace(req.ClientPhone),
		Address:          strings.TrimSpace(req.Address),
		AreaSqm:          req.AreaSqm,
		Floors:           req.Floors,
		UsageType:        req.UsageType,
		TemplateID:       tplID,
		Status:           models.ProjectStatusActive,
		Priority:         req.Priority,
		ManualOrder:      maxOrder + 1,
		ProgressPercent:  0,
		BallInCourt:      models.OwnerOffice,
		DueDate:          dueDate,
		AccessToken:      generateAccessToken(),
	}

	if err := tx.Create(&project).Error; err != nil {
		return nil, err
	}

	if req.ContractAmount > 0 {
		_ = tx.Create(&models.ProjectContract{
			ProjectID:   project.ID,
			TotalAmount: req.ContractAmount,
			Currency:    "تومان",
			Notes:       fmt.Sprintf("تعرفه ثبت‌شده هنگام ایجاد پروژه (%s)", project.UsageType),
		}).Error
	}

	if len(tplSteps) > 0 {
		steps := make([]models.ProjectStep, 0, len(tplSteps))
		cursor := time.Now()
		for i, ts := range tplSteps {
			stepStatus := models.StepStatusPending
			if i == 0 {
				stepStatus = models.StepStatusInProgress
			}
			stepDue := cursor.AddDate(0, 0, ts.EstimatedDays)
			if !ts.IsParallel {
				cursor = stepDue
			}
			steps = append(steps, models.ProjectStep{
				ProjectID:              project.ID,
				Title:                  ts.Title,
				Description:            ts.Description,
				OrderIndex:             ts.OrderIndex,
				WeightPercent:          ts.WeightPercent,
				EstimatedDays:          ts.EstimatedDays,
				IsParallel:             ts.IsParallel,
				Status:                 stepStatus,
				BallInCourt:            ts.DefaultOwnerRole,
				RequiresClientApproval: ts.RequiresClientApproval,
				RequiresFile:           ts.RequiresFile,
				DueDate:                &stepDue,
			})
		}
		if err := tx.Create(&steps).Error; err != nil {
			return nil, err
		}
		if err := recalculateProject(tx, project.ID); err != nil {
			return nil, err
		}
	}

	if err := tx.Create(&models.AuditLog{
		UserID:     userID,
		IP:         ip,
		Action:     "PROJECT_CREATED",
		EntityType: "project",
		EntityID:   project.ID.String(),
		MetaJSON:   models.JSONB{"code": project.Code, "title": project.Title},
	}).Error; err != nil {
		return nil, err
	}
	return &project, nil
}

func (h *ProjectHandler) Get(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}

	var project models.Project
	err = h.db.
		Preload("Steps", func(db *gorm.DB) *gorm.DB {
			return db.Order("order_index ASC, created_at ASC")
		}).
		First(&project, "id = ?", id).Error
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "پروژه یافت نشد"})
	}

	// Calculate FIFO rank
	var all []models.Project
	_ = h.db.Find(&all).Error
	sortProjectsByQueueMode(all, h.getQueueMode())
	for _, p := range all {
		if p.ID == project.ID {
			project.QueueRank = p.QueueRank
			break
		}
	}

	return c.JSON(fiber.Map{"project": project})
}

func (h *ProjectHandler) Update(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}

	var project models.Project
	if err := h.db.First(&project, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "پروژه یافت نشد"})
	}

	var body struct {
		Title            *string               `json:"title"`
		ClientName       *string               `json:"client_name"`
		ClientNationalID *string               `json:"client_national_id"`
		ClientPhone      *string               `json:"client_phone"`
		Address          *string               `json:"address"`
		AreaSqm          *float64              `json:"area_sqm"`
		Floors           *int                  `json:"floors"`
		UsageType        *string               `json:"usage_type"`
		Status           *models.ProjectStatus `json:"status"`
		DueDate          *string               `json:"due_date"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فرمت اطلاعات نامعتبر است"})
	}

	if body.Title != nil && strings.TrimSpace(*body.Title) != "" {
		project.Title = strings.TrimSpace(*body.Title)
	}
	if body.ClientName != nil && strings.TrimSpace(*body.ClientName) != "" {
		project.ClientName = strings.TrimSpace(*body.ClientName)
	}
	if body.ClientNationalID != nil {
		project.ClientNationalID = strings.TrimSpace(*body.ClientNationalID)
	}
	if body.ClientPhone != nil {
		project.ClientPhone = strings.TrimSpace(*body.ClientPhone)
	}
	if body.Address != nil {
		project.Address = strings.TrimSpace(*body.Address)
	}
	if body.AreaSqm != nil {
		project.AreaSqm = *body.AreaSqm
	}
	if body.Floors != nil {
		project.Floors = *body.Floors
	}
	if body.UsageType != nil {
		project.UsageType = *body.UsageType
	}
	if body.Status != nil {
		project.Status = *body.Status
	}
	if body.DueDate != nil && *body.DueDate != "" {
		if parsed, err := time.Parse("2006-01-02", *body.DueDate); err == nil {
			project.DueDate = &parsed
		}
	}

	if err := h.db.Save(&project).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ویرایش پروژه"})
	}

	return c.JSON(fiber.Map{"project": project})
}

func (h *ProjectHandler) UpdatePriority(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}

	var body struct {
		Priority models.ProjectPriority `json:"priority"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فرمت اطلاعات نامعتبر است"})
	}
	if body.Priority != models.PriorityVIP && body.Priority != models.PriorityNormal {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "اولویت نامعتبر است"})
	}

	if err := h.db.Model(&models.Project{}).Where("id = ?", id).Update("priority", body.Priority).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در تغییر اولویت"})
	}
	return c.JSON(fiber.Map{"message": "اولویت بروزرسانی شد", "priority": body.Priority})
}

func (h *ProjectHandler) Reorder(c *fiber.Ctx) error {
	var body struct {
		OrderedIDs []string `json:"ordered_ids"`
	}
	if err := c.BodyParser(&body); err != nil || len(body.OrderedIDs) == 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "لیست ترتیب پروژه‌ها نامعتبر است"})
	}

	err := h.db.Transaction(func(tx *gorm.DB) error {
		for idx, rawID := range body.OrderedIDs {
			parsed, err := uuid.Parse(rawID)
			if err != nil {
				continue
			}
			if err := tx.Model(&models.Project{}).Where("id = ?", parsed).Update("manual_order", idx+1).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در مرتب‌سازی صف"})
	}
	return c.JSON(fiber.Map{"message": "ترتیب صف دستی ذخیره شد"})
}

func (h *ProjectHandler) UpdateStep(c *fiber.Ctx) error {
	projectID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}
	stepID, err := uuid.Parse(c.Params("stepId"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه مرحله نامعتبر است"})
	}

	var step models.ProjectStep
	if err := h.db.Where("id = ? AND project_id = ?", stepID, projectID).First(&step).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "مرحله یافت نشد"})
	}

	// SECURITY LOCK: Completed steps are strictly read-only unless a 2-minute admin override unlock is active
	unlocked := h.isProjectTemporarilyUnlocked(projectID)
	if step.Status == models.StepStatusCompleted && !unlocked {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
			"error": "این مرحله تکمیل و قفل شده است؛ برای ویرایش موقت از دکمه باز کردن قفل توسط مدیر استفاده کنید.",
		})
	}

	// SEQUENTIAL LOCK: Prevent advancing future steps before blocking prior steps are done (e.g., تاییدیه نظام مهندسی unlocks discipline designs)
	if !unlocked {
		var allSteps []models.ProjectStep
		_ = h.db.Where("project_id = ?", projectID).Order("order_index ASC, created_at ASC").Find(&allSteps).Error
		targetIdx := -1
		for i := range allSteps {
			if allSteps[i].ID == step.ID {
				targetIdx = i
				break
			}
		}
		if locked, blocker := isStepSequentiallyLocked(allSteps, targetIdx); locked {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error": fmt.Sprintf("این مرحله تا تکمیل «%s» قفل است.", blocker),
			})
		}
	}

	var prevProject models.Project
	_ = h.db.First(&prevProject, "id = ?", projectID).Error
	wasCompleted := prevProject.Status == models.ProjectStatusCompleted
	wasWaitingClient := prevProject.BallInCourt == models.OwnerClient

	var body struct {
		Status       *models.StepStatus `json:"status"`
		BallInCourt  *models.OwnerRole  `json:"ball_in_court"`
		Note         *string            `json:"note"`
		InternalNote *string            `json:"internal_note"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فرمت اطلاعات نامعتبر است"})
	}

	// RBAC DRAFT QUEUE: INTERN & SECRETARY cannot directly complete/skip steps — route to manager approval queue
	callerRole, _ := c.Locals(middleware.UserRoleContextKey).(models.UserRole)
	if (callerRole == models.RoleIntern || callerRole == models.RoleSecretary) &&
		body.Status != nil && (*body.Status == models.StepStatusCompleted || *body.Status == models.StepStatusSkipped) {
		draft := models.DraftApprovalItem{
			ProjectID:         &projectID,
			StepID:            &step.ID,
			SubmittedByUserID: middleware.GetUserUUID(c),
			ItemType:          "STEP_UPDATE",
			Status:            "PENDING",
			PayloadJSON: models.JSONB{
				"step_title":       step.Title,
				"requested_status": string(*body.Status),
				"note":             body.Note,
			},
		}
		_ = h.db.Create(&draft).Error
		return c.Status(fiber.StatusAccepted).JSON(fiber.Map{
			"queued_for_approval": true,
			"draft":               draft,
			"message":             "تغییر وضعیت مرحله در کارتابل پیش‌نویس مدیر ثبت شد و پس از تایید اعمال می‌شود.",
		})
	}

	movedToClient := false
	err = h.db.Transaction(func(tx *gorm.DB) error {
		if body.Status != nil {
			step.Status = *body.Status
			if *body.Status == models.StepStatusCompleted || *body.Status == models.StepStatusSkipped {
				now := time.Now()
				step.CompletedAt = &now
			} else {
				step.CompletedAt = nil
			}
			// Sync ball_in_court with explicit waiting status
			switch *body.Status {
			case models.StepStatusWaitingClient:
				step.BallInCourt = models.OwnerClient
				movedToClient = true
			case models.StepStatusWaitingOrg:
				step.BallInCourt = models.OwnerOrg
			case models.StepStatusWaitingPartner:
				step.BallInCourt = models.OwnerPartner
			case models.StepStatusInProgress:
				if body.BallInCourt == nil {
					step.BallInCourt = models.OwnerOffice
				}
			}
		}
		if body.BallInCourt != nil {
			step.BallInCourt = *body.BallInCourt
			if *body.BallInCourt == models.OwnerClient {
				movedToClient = true
			}
		}
		if body.Note != nil {
			step.Note = *body.Note
		}
		if body.InternalNote != nil {
			step.InternalNote = *body.InternalNote
		}

		if err := tx.Save(&step).Error; err != nil {
			return err
		}

		// Auto-activate next pending step(s) when a step finishes
		if step.Status == models.StepStatusCompleted || step.Status == models.StepStatusSkipped {
			var allSteps []models.ProjectStep
			_ = tx.Where("project_id = ?", projectID).Order("order_index ASC, created_at ASC").Find(&allSteps).Error
			for i := range allSteps {
				if allSteps[i].Status == models.StepStatusPending {
					if locked, _ := isStepSequentiallyLocked(allSteps, i); !locked {
						allSteps[i].Status = models.StepStatusInProgress
						_ = tx.Save(&allSteps[i]).Error
						if !allSteps[i].IsParallel {
							break
						}
					} else {
						break
					}
				}
			}
		}
		return recalculateProject(tx, projectID)
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در بروزرسانی مرحله"})
	}

	var project models.Project
	_ = h.db.Preload("Steps", func(db *gorm.DB) *gorm.DB {
		return db.Order("order_index ASC, created_at ASC")
	}).First(&project, "id = ?", projectID).Error

	// Auto-publish latest PLAN drawing to client when entering "تایید کارفرما" & warn if missing
	clientPlanWarning := ""
	if project.BallInCourt == models.OwnerClient {
		var planDoc models.DrawingDocument
		if err := h.db.Where("project_id = ? AND category IN ?", projectID, []models.DocumentCategory{models.CatPlan, models.CatPlanP1, models.CatPlanP2}).
			Order("created_at DESC").First(&planDoc).Error; err == nil {
			if planDoc.Visibility != models.VisClient || planDoc.Status == models.DocDraft {
				planDoc.Visibility = models.VisClient
				if planDoc.Status == models.DocDraft {
					planDoc.Status = models.DocPendingReview
				}
				_ = h.db.Save(&planDoc).Error
			}
		} else {
			clientPlanWarning = "هنوز نقشه معماری فاز ۱ آپلود نشده است. لطفاً نقشه را آپلود کنید تا در لابی کارفرما نمایش داده شود."
		}
	}

	// Send SMS notification whenever the ball transitions to client (explicit OR auto-activated next step like «تایید کارفرما»)
	if h.sms != nil && (movedToClient || (!wasWaitingClient && project.BallInCourt == models.OwnerClient)) && project.ClientPhone != "" {
		_, _ = h.sms.Send(&project.ID, project.ClientPhone, "CLIENT", "BALL_TO_CLIENT", true)
	}
	// Send thank-you SMS when entire project completes!
	if h.sms != nil && !wasCompleted && project.Status == models.ProjectStatusCompleted && project.ClientPhone != "" {
		_, _ = h.sms.Send(&project.ID, project.ClientPhone, "CLIENT", "PROJECT_COMPLETED", true)
	}

	resp := fiber.Map{"project": project, "step": step}
	if clientPlanWarning != "" {
		resp["warning"] = clientPlanWarning
	}
	return c.JSON(resp)
}

func isStepSequentiallyLocked(steps []models.ProjectStep, targetIdx int) (bool, string) {
	if targetIdx <= 0 || targetIdx >= len(steps) {
		return false, ""
	}
	target := steps[targetIdx]
	isDone := func(st models.StepStatus) bool {
		return st == models.StepStatusCompleted || st == models.StepStatusSkipped
	}

	// Find the "نظام مهندسی" step index (if present in this template)
	engIdx := -1
	for i, s := range steps {
		if strings.Contains(s.Title, "نظام مهندسی") {
			engIdx = i
			break
		}
	}

	// RULE: Once "تاییدیه نظام مهندسی" is completed, ALL steps after it are UNLOCKED in parallel
	// EXCEPT the final permit step ("صدور پروانه"), which stays locked until prior steps finish.
	isFinalPermit := strings.Contains(target.Title, "صدور پروانه")
	if engIdx != -1 && isDone(steps[engIdx].Status) && targetIdx > engIdx && !isFinalPermit {
		return false, ""
	}

	for i := 0; i < targetIdx; i++ {
		prev := steps[i]
		if target.IsParallel && prev.IsParallel {
			continue
		}
		if !isDone(prev.Status) {
			return true, prev.Title
		}
	}
	return false, ""
}

func (h *ProjectHandler) AddStep(c *fiber.Ctx) error {
	projectID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}

	var body struct {
		Title         string           `json:"title"`
		Description   string           `json:"description"`
		WeightPercent int              `json:"weight_percent"`
		EstimatedDays int              `json:"estimated_days"`
		IsParallel    bool             `json:"is_parallel"`
		BallInCourt   models.OwnerRole `json:"ball_in_court"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فرمت اطلاعات نامعتبر است"})
	}
	body.Title = strings.TrimSpace(body.Title)
	if body.Title == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "عنوان مرحله الزامی است"})
	}
	if body.BallInCourt == "" {
		body.BallInCourt = models.OwnerOffice
	}
	if body.EstimatedDays <= 0 {
		body.EstimatedDays = 3
	}

	var maxIdx int
	_ = h.db.Model(&models.ProjectStep{}).Where("project_id = ?", projectID).Select("COALESCE(MAX(order_index), 0)").Scan(&maxIdx).Error

	step := models.ProjectStep{
		ProjectID:     projectID,
		Title:         body.Title,
		Description:   strings.TrimSpace(body.Description),
		OrderIndex:    maxIdx + 1,
		WeightPercent: body.WeightPercent,
		EstimatedDays: body.EstimatedDays,
		IsParallel:    body.IsParallel,
		Status:        models.StepStatusPending,
		BallInCourt:   body.BallInCourt,
	}

	err = h.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&step).Error; err != nil {
			return err
		}
		return recalculateProject(tx, projectID)
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در افزودن مرحله جدید"})
	}

	var project models.Project
	_ = h.db.Preload("Steps", func(db *gorm.DB) *gorm.DB {
		return db.Order("order_index ASC, created_at ASC")
	}).First(&project, "id = ?", projectID).Error

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"project": project, "step": step})
}

func (h *ProjectHandler) isProjectTemporarilyUnlocked(projectID uuid.UUID) bool {
	key := "unlock.project." + projectID.String()
	var s models.Setting
	if err := h.db.Where("key = ?", key).First(&s).Error; err != nil {
		return false
	}
	if expStr, ok := s.Value["until"].(string); ok {
		if t, err := time.Parse(time.RFC3339, expStr); err == nil {
			return time.Now().Before(t)
		}
	}
	return false
}

// UnlockSteps grants a strict 2-minute temporary override to edit completed steps after verifying the OWNER password.
func (h *ProjectHandler) UnlockSteps(c *fiber.Ctx) error {
	projectID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}
	var body struct {
		Code string `json:"code"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "درخواست نامعتبر است"})
	}
	uid := middleware.GetUserUUID(c)
	if uid == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "احراز هویت انجام نشده است"})
	}
	var user models.User
	if err := h.db.First(&user, "id = ?", *uid).Error; err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "کاربر یافت نشد"})
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(strings.TrimSpace(body.Code))); err != nil {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "رمز عبور مدیر اشتباه است"})
	}

	until := time.Now().Add(2 * time.Minute)
	key := "unlock.project." + projectID.String()
	_ = h.db.Save(&models.Setting{
		Key:   key,
		Value: models.JSONB{"until": until.Format(time.RFC3339)},
	}).Error

	_ = h.db.Create(&models.AuditLog{
		UserID:     middleware.GetUserUUID(c),
		IP:         middleware.GetRealIP(c),
		Action:     "STEPS_TEMPORARILY_UNLOCKED",
		EntityType: "project",
		EntityID:   projectID.String(),
		MetaJSON:   models.JSONB{"until": until.Format(time.RFC3339)},
	}).Error

	return c.JSON(fiber.Map{
		"unlocked":       true,
		"until":          until.Format(time.RFC3339),
		"seconds_remain": 120,
		"message":        "قفل مراحل به مدت ۲ دقیقه باز شد.",
	})
}
