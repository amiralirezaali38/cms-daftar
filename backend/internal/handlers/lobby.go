package handlers

import (
	"crypto/rand"
	"fmt"
	"io"
	"log"
	"math/big"
	"path/filepath"
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/middleware"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/daftar-fani/backend/internal/storage"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

type LobbyHandler struct {
	db    *gorm.DB
	cfg   *config.Config
	store storage.Provider
}

func NewLobbyHandler(db *gorm.DB, cfg *config.Config, store storage.Provider) *LobbyHandler {
	return &LobbyHandler{db: db, cfg: cfg, store: store}
}

func (h *LobbyHandler) setLobbyCookie(c *fiber.Ctx, token string, expiresAt time.Time) {
	c.Cookie(&fiber.Cookie{
		Name:     middleware.LobbyCookieName,
		Value:    token,
		Expires:  expiresAt,
		HTTPOnly: true,
		Secure:   h.cfg.CookieSecure,
		SameSite: "Lax",
		Domain:   h.cfg.CookieDomain,
		Path:     "/",
	})
}

func (h *LobbyHandler) Auth(c *fiber.Ctx) error {
	var body struct {
		Token      string `json:"token"`
		NationalID string `json:"national_id"`
		Phone      string `json:"phone"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "درخواست نامعتبر است"})
	}

	var project models.Project
	var err error

	if tok := strings.TrimSpace(body.Token); tok != "" {
		err = h.db.Where("access_token = ?", tok).First(&project).Error
	} else {
		nid := strings.TrimSpace(body.NationalID)
		phone := strings.TrimSpace(body.Phone)
		if nid == "" || phone == "" {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error": "کد ملی و شماره موبایل یا لینک اختصاصی الزامی است",
			})
		}
		err = h.db.Where("client_national_id = ? AND client_phone = ?", nid, phone).First(&project).Error
	}

	if err != nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "پرونده‌ای با این مشخصات یافت نشد",
		})
	}

	token, expiresAt, err := middleware.GenerateLobbyJWT(h.cfg, &project)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ایجاد نشست لابی"})
	}

	h.setLobbyCookie(c, token, expiresAt)

	return c.JSON(fiber.Map{
		"token": token,
		"project": fiber.Map{
			"id":          project.ID,
			"code":        project.Code,
			"title":       project.Title,
			"client_name": project.ClientName,
		},
	})
}

func (h *LobbyHandler) RequestOTP(c *fiber.Ctx) error {
	projectID := middleware.GetLobbyProjectUUID(c)
	if projectID == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "نشست لابی نامعتبر است"})
	}

	var project models.Project
	if err := h.db.First(&project, "id = ?", *projectID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "پروژه یافت نشد"})
	}

	n, _ := rand.Int(rand.Reader, big.NewInt(900000))
	code := fmt.Sprintf("%06d", n.Int64()+100000)
	hash, _ := bcrypt.GenerateFromPassword([]byte(code), bcrypt.DefaultCost)

	otp := models.ClientOtpSession{
		ProjectID: project.ID,
		Phone:     project.ClientPhone,
		CodeHash:  string(hash),
		ExpiresAt: time.Now().Add(5 * time.Minute),
	}
	if err := h.db.Create(&otp).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ارسال کد تایید"})
	}

	log.Printf("[DEV OTP] project=%s phone=%s code=%s", project.Code, project.ClientPhone, code)

	resp := fiber.Map{
		"message":    "کد تایید ارسال شد",
		"expires_at": otp.ExpiresAt,
	}
	if h.cfg.AppEnv != "production" {
		resp["dev_code"] = code
	}
	return c.JSON(resp)
}

func (h *LobbyHandler) VerifyOTP(c *fiber.Ctx) error {
	projectID := middleware.GetLobbyProjectUUID(c)
	if projectID == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "نشست لابی نامعتبر است"})
	}

	var body struct {
		Code string `json:"code"`
	}
	if err := c.BodyParser(&body); err != nil || strings.TrimSpace(body.Code) == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "کد تایید الزامی است"})
	}

	var otp models.ClientOtpSession
	err := h.db.
		Where("project_id = ? AND verified_at IS NULL AND expires_at > ?", *projectID, time.Now()).
		Order("created_at DESC").
		First(&otp).Error
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "کد تایید منقضی شده یا وجود ندارد"})
	}

	if err := bcrypt.CompareHashAndPassword([]byte(otp.CodeHash), []byte(strings.TrimSpace(body.Code))); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "کد تایید اشتباه است"})
	}

	now := time.Now()
	otp.VerifiedAt = &now
	_ = h.db.Save(&otp).Error
	return c.JSON(fiber.Map{"verified": true, "message": "کد تایید با موفقیت احراز شد"})
}

func (h *LobbyHandler) GetProject(c *fiber.Ctx) error {
	projectID := middleware.GetLobbyProjectUUID(c)
	if projectID == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "نشست لابی نامعتبر است"})
	}

	var project models.Project
	err := h.db.
		Preload("Steps", func(db *gorm.DB) *gorm.DB {
			return db.Order("order_index ASC, created_at ASC")
		}).
		First(&project, "id = ?", *projectID).Error
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "پروژه یافت نشد"})
	}

	// Hide confidential internal notes from client
	for i := range project.Steps {
		project.Steps[i].InternalNote = ""
	}

	// Fetch visible documents (visibility != INTERNAL)
	var docs []models.DrawingDocument
	_ = h.db.
		Where("project_id = ? AND visibility <> ?", project.ID, models.VisInternal).
		Preload("Versions", func(db *gorm.DB) *gorm.DB {
			return db.Order("version_number DESC")
		}).
		Order("created_at DESC").
		Find(&docs).Error
	enrichDocumentsOpenPins(h.db, docs)

	// Queue rank if enabled
	showQueue := getSettingBool(h.db, "workflow.show_queue_to_client", true)
	queueRank := 0
	if showQueue {
		var all []models.Project
		_ = h.db.Find(&all).Error
		queueMode := "FIFO"
		var qs models.Setting
		if err := h.db.Where("key = ?", "workflow.queue_mode").First(&qs).Error; err == nil {
			if v, ok := qs.Value["value"].(string); ok && v != "" {
				queueMode = v
			}
		}
		sortProjectsByQueueMode(all, queueMode)
		for _, p := range all {
			if p.ID == project.ID {
				queueRank = p.QueueRank
				break
			}
		}
	}

	// Office branding
	officeName := "دفتر فنی"
	var ns models.Setting
	if err := h.db.Where("key = ?", "office.name").First(&ns).Error; err == nil {
		if v, ok := ns.Value["value"].(string); ok && v != "" {
			officeName = v
		}
	}

	var financeData any
	if getSettingBool(h.db, "modules.finance", true) {
		financeData = buildFinanceSummary(h.db, project.ID)
	}

	return c.JSON(fiber.Map{
		"office_name": officeName,
		"project":     project,
		"queue_rank":  queueRank,
		"documents":   docs,
		"finance":     financeData,
		"rules": fiber.Map{
			"show_queue":            showQueue,
			"max_free_revisions":    getSettingInt(h.db, "revisions.max_free", 3),
			"require_reject_reason": getSettingBool(h.db, "revisions.require_reject_reason", true),
			"pin_annotations":       getSettingBool(h.db, "revisions.pin_annotations", true),
			"client_doc_upload":     getSettingBool(h.db, "revisions.client_doc_upload", true),
			"otp_verification":      getSettingBool(h.db, "revisions.otp_verification", false),
			"auto_watermark":        getSettingBool(h.db, "revisions.auto_watermark", true),
		},
	})
}

func isArchitecturalPlanCategory(cat models.DocumentCategory) bool {
	return cat == models.CatPlan || cat == models.CatPlanP1 || cat == models.CatPlanP2
}

// ApplyDocumentReviewTx applies APPROVED or REVISION_REQUESTED on a drawing document,
// synchronizes linked & client-approval workflow steps, activates the next step,
// recalculates project progress, and writes an AuditLog entry.
func ApplyDocumentReviewTx(tx *gorm.DB, projectID uuid.UUID, doc *models.DrawingDocument, action, reason, sourceLabel, ip string, exceededFree bool) error {
	now := time.Now()
	if sourceLabel == "" {
		sourceLabel = "لابی کارفرما"
	}
	if action == "APPROVED" {
		doc.Status = models.DocApproved
		if doc.CurrentVersionID != nil {
			_ = tx.Model(&models.DrawingVersion{}).Where("id = ?", *doc.CurrentVersionID).Updates(map[string]any{
				"status":      models.VerApproved,
				"review_note": reason,
				"reviewed_at": now,
			}).Error
		}

		var steps []models.ProjectStep
		_ = tx.Where("project_id = ?", projectID).Order("order_index ASC, created_at ASC").Find(&steps).Error
		isUTMDoc := strings.Contains(strings.ToLower(doc.Title), "utm") || strings.Contains(doc.Title, "نقشه‌برداری") || strings.Contains(doc.Title, "نقشه برداری")
		lastCompletedIdx := -1

		// 1. If the document is directly linked to a step, complete it
		if doc.StepID != nil {
			for i := range steps {
				if steps[i].ID == *doc.StepID && steps[i].Status != models.StepStatusCompleted && steps[i].Status != models.StepStatusSkipped {
					steps[i].Status = models.StepStatusCompleted
					steps[i].CompletedAt = &now
					steps[i].Note = "تایید خودکار نقشه توسط کارفرما (" + sourceLabel + ")"
					_ = tx.Save(&steps[i]).Error
					lastCompletedIdx = i
					break
				}
			}
		}

		// 2. For architectural PLAN / PLAN_P1 / PLAN_P2 approvals, also auto-complete the "تایید کارفرما" step (NOT UTM!)
		if isArchitecturalPlanCategory(doc.Category) && !isUTMDoc {
			for i := range steps {
				s := &steps[i]
				isUTM := strings.Contains(strings.ToLower(s.Title), "utm") || strings.Contains(s.Title, "نقشه‌برداری") || strings.Contains(s.Title, "نقشه برداری")
				if isUTM || s.Status == models.StepStatusCompleted || s.Status == models.StepStatusSkipped {
					continue
				}
				if s.RequiresClientApproval || strings.Contains(s.Title, "تایید کارفرما") || (s.Status == models.StepStatusWaitingClient && s.BallInCourt == models.OwnerClient) {
					s.Status = models.StepStatusCompleted
					s.CompletedAt = &now
					s.Note = "تایید خودکار پس از تایید نقشه (" + sourceLabel + ")"
					_ = tx.Save(s).Error
					if i > lastCompletedIdx {
						lastCompletedIdx = i
					}
					break
				}
			}
		} else if isUTMDoc {
			for i := range steps {
				s := &steps[i]
				if s.Status == models.StepStatusCompleted || s.Status == models.StepStatusSkipped {
					continue
				}
				if strings.Contains(strings.ToLower(s.Title), "utm") || strings.Contains(s.Title, "نقشه‌برداری") || strings.Contains(s.Title, "نقشه برداری") {
					s.Status = models.StepStatusCompleted
					s.CompletedAt = &now
					s.Note = "تایید خودکار نقشه‌برداری UTM (" + sourceLabel + ")"
					_ = tx.Save(s).Error
					if i > lastCompletedIdx {
						lastCompletedIdx = i
					}
					break
				}
			}
		}

		// Activate the next pending step sequentially
		if lastCompletedIdx != -1 {
			for j := lastCompletedIdx + 1; j < len(steps); j++ {
				if steps[j].Status == models.StepStatusPending {
					steps[j].Status = models.StepStatusInProgress
					_ = tx.Save(&steps[j]).Error
					break
				}
			}
		}
		_ = recalculateProject(tx, projectID)
	} else {
		doc.Status = models.DocRevisionRequested
		if doc.CurrentVersionID != nil {
			_ = tx.Model(&models.DrawingVersion{}).Where("id = ?", *doc.CurrentVersionID).Updates(map[string]any{
				"status":      models.VerRejected,
				"review_note": reason,
				"reviewed_at": now,
			}).Error
		}
		// AUTO-SYNC: Bounce project back to architect (OFFICE) and RE-OPEN linked/approval step if previously COMPLETED
		if doc.StepID != nil {
			_ = tx.Model(&models.ProjectStep{}).
				Where("id = ? AND project_id = ?", *doc.StepID, projectID).
				Updates(map[string]any{
					"status":        models.StepStatusInProgress,
					"ball_in_court": models.OwnerOffice,
					"completed_at":  nil,
					"note":          "بازگشایی خودکار جهت اعمال اصلاحیه کارفرما (" + sourceLabel + "): " + reason,
				}).Error
		}
		_ = tx.Model(&models.ProjectStep{}).
			Where("project_id = ? AND (requires_client_approval = ? OR title LIKE ?) AND status IN ?",
				projectID, true, "%تایید کارفرما%", []models.StepStatus{models.StepStatusCompleted, models.StepStatusWaitingClient}).
			Updates(map[string]any{
				"status":        models.StepStatusInProgress,
				"ball_in_court": models.OwnerOffice,
				"completed_at":  nil,
			}).Error
		_ = recalculateProject(tx, projectID)
		_ = tx.Model(&models.Project{}).Where("id = ?", projectID).Updates(map[string]any{
			"status":        models.ProjectStatusActive,
			"ball_in_court": models.OwnerOffice,
		}).Error
	}

	if err := tx.Save(doc).Error; err != nil {
		return err
	}

	return tx.Create(&models.AuditLog{
		IP:         ip,
		Action:     "CLIENT_DOCUMENT_" + action,
		EntityType: "drawing_document",
		EntityID:   doc.ID.String(),
		MetaJSON: models.JSONB{
			"project_id":    projectID.String(),
			"reason":        reason,
			"source":        sourceLabel,
			"exceeded_free": exceededFree,
		},
	}).Error
}

func (h *LobbyHandler) ReviewDocument(c *fiber.Ctx) error {
	projectID := middleware.GetLobbyProjectUUID(c)
	if projectID == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "نشست لابی نامعتبر است"})
	}
	docID, err := uuid.Parse(c.Params("docId"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه سند نامعتبر است"})
	}

	var doc models.DrawingDocument
	if err := h.db.Where("id = ? AND project_id = ? AND visibility <> ?", docID, *projectID, models.VisInternal).First(&doc).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "نقشه یا مدرک یافت نشد"})
	}

	var body struct {
		Action string `json:"action"` // APPROVED | REVISION_REQUESTED
		Reason string `json:"reason"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فرمت درخواست نامعتبر است"})
	}
	body.Action = strings.ToUpper(strings.TrimSpace(body.Action))
	body.Reason = strings.TrimSpace(body.Reason)

	if body.Action != "APPROVED" && body.Action != "REVISION_REQUESTED" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "وضعیت تایید نامعتبر است"})
	}

	requireReason := getSettingBool(h.db, "revisions.require_reject_reason", true)
	if body.Action == "REVISION_REQUESTED" && requireReason && body.Reason == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "لطفاً دلیل درخواست اصلاحیه را بنویسید",
		})
	}

	maxFree := getSettingInt(h.db, "revisions.max_free", 3)
	exceededFree := body.Action == "REVISION_REQUESTED" && doc.RevisionCount >= maxFree

	err = h.db.Transaction(func(tx *gorm.DB) error {
		return ApplyDocumentReviewTx(tx, *projectID, &doc, body.Action, body.Reason, "لابی کارفرما", middleware.GetRealIP(c), exceededFree)
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت نظر کارفرما"})
	}

	return c.JSON(fiber.Map{
		"message":       "نظر شما با موفقیت ثبت شد",
		"status":        doc.Status,
		"exceeded_free": exceededFree,
	})
}

func (h *LobbyHandler) CreatePin(c *fiber.Ctx) error {
	projectID := middleware.GetLobbyProjectUUID(c)
	if projectID == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "نشست لابی نامعتبر است"})
	}
	if !getSettingBool(h.db, "revisions.pin_annotations", true) {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "قابلیت پین‌گذاری روی نقشه غیرفعال است"})
	}

	versionID, err := uuid.Parse(c.Params("versionId"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه نسخه نامعتبر است"})
	}

	var ver models.DrawingVersion
	if err := h.db.First(&ver, "id = ?", versionID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "نسخه نقشه یافت نشد"})
	}
	var doc models.DrawingDocument
	if err := h.db.Where("id = ? AND project_id = ? AND visibility <> ?", ver.DocumentID, *projectID, models.VisInternal).First(&doc).Error; err != nil {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "عدم دسترسی به این نقشه"})
	}

	var body struct {
		PageNumber int     `json:"page_number"`
		XPercent   float64 `json:"x_percent"`
		YPercent   float64 `json:"y_percent"`
		Comment    string  `json:"comment"`
		IssueType  string  `json:"issue_type"`
		Priority   string  `json:"priority"`
		Discipline string  `json:"discipline"`
	}
	if err := c.BodyParser(&body); err != nil || strings.TrimSpace(body.Comment) == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "متن کامنت الزامی است"})
	}
	if body.PageNumber <= 0 {
		body.PageNumber = 1
	}
	if body.IssueType == "" {
		body.IssueType = "REVISION"
	}
	if body.Priority == "" {
		body.Priority = "MEDIUM"
	}

	var maxPin int
	_ = h.db.Model(&models.DrawingPin{}).Where("version_id = ?", versionID).Select("COALESCE(MAX(pin_number), 0)").Scan(&maxPin).Error

	pin := models.DrawingPin{
		VersionID:  versionID,
		PinNumber:  maxPin + 1,
		PageNumber: body.PageNumber,
		XPercent:   body.XPercent,
		YPercent:   body.YPercent,
		Comment:    strings.TrimSpace(body.Comment),
		IssueType:  strings.ToUpper(body.IssueType),
		Priority:   strings.ToUpper(body.Priority),
		Discipline: strings.TrimSpace(body.Discipline),
		AuthorType: "CLIENT",
		AuthorName: middleware.GetLobbyClientName(c),
	}
	if err := h.db.Create(&pin).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت پین"})
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"pin": pin})
}

func (h *LobbyHandler) UploadClientDoc(c *fiber.Ctx) error {
	projectID := middleware.GetLobbyProjectUUID(c)
	if projectID == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "نشست لابی نامعتبر است"})
	}
	if !getSettingBool(h.db, "revisions.client_doc_upload", true) {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "آپلود مدرک توسط کارفرما غیرفعال است"})
	}

	fileHeader, err := c.FormFile("file")
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فایل مدرک ارسال نشده است"})
	}
	if fileHeader.Size > 15*1024*1024 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "حجم فایل نباید بیش از ۱۵ مگابایت باشد"})
	}

	ext := strings.TrimPrefix(strings.ToUpper(filepath.Ext(fileHeader.Filename)), ".")
	title := strings.TrimSpace(c.FormValue("title"))
	if title == "" {
		title = "مدرک ارسالی کارفرما - " + fileHeader.Filename
	}

	f, err := fileHeader.Open()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در خواندن فایل"})
	}
	defer f.Close()
	data, err := io.ReadAll(f)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در پردازش فایل"})
	}

	mimeType := fileHeader.Header.Get("Content-Type")
	if mimeType == "" {
		mimeType = "application/octet-stream"
	}

	res, err := h.store.Upload(c.Context(), fmt.Sprintf("projects/%s/client-docs", projectID.String()), fileHeader.Filename, mimeType, data)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در آپلود مدرک"})
	}

	var stepID *uuid.UUID
	if rawStep := strings.TrimSpace(c.FormValue("step_id")); rawStep != "" {
		if parsed, err := uuid.Parse(rawStep); err == nil {
			stepID = &parsed
		}
	} else if strings.Contains(strings.ToLower(title), "utm") || strings.Contains(title, "نقشه‌برداری") || strings.Contains(title, "نقشه برداری") {
		var utmStep models.ProjectStep
		if err := h.db.Where("project_id = ? AND (title ILIKE ? OR title LIKE ?)", *projectID, "%utm%", "%نقش%برداری%").First(&utmStep).Error; err == nil {
			stepID = &utmStep.ID
		}
	}

	doc := models.DrawingDocument{
		ProjectID:  *projectID,
		StepID:     stepID,
		Title:      title,
		Category:   models.CatClientDoc,
		Visibility: models.VisClient,
		Status:     models.DocPendingReview,
	}
	err = h.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&doc).Error; err != nil {
			return err
		}
		ver := models.DrawingVersion{
			DocumentID:    doc.ID,
			VersionNumber: 1,
			Label:         "آپلودشده توسط کارفرما — منتظر تایید مهندس",
			FileKey:       res.Key,
			FileName:      fileHeader.Filename,
			FileExt:       ext,
			MimeType:      mimeType,
			FileSize:      fileHeader.Size,
			Status:        models.VerPending,
		}
		if err := tx.Create(&ver).Error; err != nil {
			return err
		}
		doc.CurrentVersionID = &ver.ID
		if err := tx.Save(&doc).Error; err != nil {
			return err
		}
		return tx.Create(&models.AuditLog{
			IP:         middleware.GetRealIP(c),
			Action:     "CLIENT_DOC_UPLOADED",
			EntityType: "drawing_document",
			EntityID:   doc.ID.String(),
			MetaJSON: models.JSONB{
				"project_id": projectID.String(),
				"title":      doc.Title,
			},
		}).Error
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت مدرک"})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"document": doc})
}
