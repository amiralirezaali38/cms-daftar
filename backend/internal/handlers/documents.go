package handlers

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"io"
	"mime"
	"path/filepath"
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/license"
	"github.com/daftar-fani/backend/internal/middleware"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/daftar-fani/backend/internal/sms"
	"github.com/daftar-fani/backend/internal/stamp"
	"github.com/daftar-fani/backend/internal/storage"
	"github.com/gofiber/fiber/v2"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type DocumentHandler struct {
	db         *gorm.DB
	cfg        *config.Config
	store      storage.Provider
	sms        *sms.Service
	messengers *MessengerHandler
	license    *license.Validator
}

func NewDocumentHandler(db *gorm.DB, cfg *config.Config, store storage.Provider, smsSvc *sms.Service) *DocumentHandler {
	return &DocumentHandler{db: db, cfg: cfg, store: store, sms: smsSvc}
}

func (h *DocumentHandler) SetMessengerHandler(m *MessengerHandler) {
	h.messengers = m
}

func (h *DocumentHandler) SetLicenseValidator(v *license.Validator) {
	h.license = v
}

func buildStandardFileName(projectCode string, cat models.DocumentCategory, verNum int, ext string) string {
	code := strings.TrimSpace(projectCode)
	if code == "" {
		code = "PRJ"
	}
	catCode := string(cat)
	switch cat {
	case models.CatPlan, models.CatPlanP1:
		catCode = "ARC-P1"
	case models.CatPlanP2:
		catCode = "ARC-P2"
	case models.CatStructural:
		catCode = "STR"
	case models.CatMechanical:
		catCode = "MEC"
	case models.CatElectrical:
		catCode = "ELC"
	case models.CatFacade:
		catCode = "FAC"
	case models.CatInterior:
		catCode = "INT"
	case models.CatDetail:
		catCode = "DET"
	}
	return fmt.Sprintf("%s_%s_R%02d.%s", code, catCode, verNum, strings.ToLower(ext))
}

func getSettingBool(db *gorm.DB, key string, fallback bool) bool {
	var s models.Setting
	if err := db.Where("key = ?", key).First(&s).Error; err == nil {
		if v, ok := s.Value["value"].(bool); ok {
			return v
		}
	}
	return fallback
}

func getSettingInt(db *gorm.DB, key string, fallback int) int {
	var s models.Setting
	if err := db.Where("key = ?", key).First(&s).Error; err == nil {
		switch v := s.Value["value"].(type) {
		case float64:
			return int(v)
		case int:
			return v
		}
	}
	return fallback
}

func getAllowedFormats(db *gorm.DB) map[string]bool {
	allowed := map[string]bool{
		"DWG": true, "DXF": true, "PDF": true, "JPG": true, "JPEG": true, "PNG": true, "WEBP": true, "ZIP": true, "RVT": true, "MAX": true, "3DS": true,
	}
	var s models.Setting
	if err := db.Where("key = ?", "revisions.allowed_formats").First(&s).Error; err == nil {
		if list, ok := s.Value["value"].([]any); ok && len(list) > 0 {
			allowed = make(map[string]bool)
			for _, item := range list {
				if str, ok := item.(string); ok {
					u := strings.ToUpper(strings.TrimSpace(str))
					allowed[u] = true
					if u == "JPG" {
						allowed["JPEG"] = true
					}
				}
			}
		}
	}
	return allowed
}

func generateSecureToken(bytesLen int) string {
	b := make([]byte, bytesLen)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func enrichDocumentsOpenPins(db *gorm.DB, docs []models.DrawingDocument) {
	for i := range docs {
		docOpen := 0
		for j := range docs[i].Versions {
			v := &docs[i].Versions[j]
			var cnt int64
			_ = db.Model(&models.DrawingPin{}).
				Where("version_id = ? AND is_resolved = ?", v.ID, false).
				Count(&cnt).Error
			v.OpenPinsCount = int(cnt)
			docOpen += int(cnt)
		}
		docs[i].OpenPinsCount = docOpen
	}
}

func (h *DocumentHandler) ListByProject(c *fiber.Ctx) error {
	projectID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}

	var docs []models.DrawingDocument
	err = h.db.
		Where("project_id = ?", projectID).
		Preload("Versions", func(db *gorm.DB) *gorm.DB {
			return db.Order("version_number DESC")
		}).
		Order("created_at DESC").
		Find(&docs).Error
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در دریافت نقشه‌ها و مدارک"})
	}

	enrichDocumentsOpenPins(h.db, docs)
	maxFree := getSettingInt(h.db, "revisions.max_free", 3)

	return c.JSON(fiber.Map{
		"documents":          docs,
		"max_free_revisions": maxFree,
	})
}

func (h *DocumentHandler) CreateDocument(c *fiber.Ctx) error {
	if h.license != nil {
		reqHost, fwdHost, trusted := middleware.ExtractVerifiedHost(c, h.cfg)
		if _, err := h.license.Validate(reqHost, fwdHost, trusted); err != nil {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": err.Error(), "license_fail": true})
		}
	}
	projectID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}

	var project models.Project
	if err := h.db.First(&project, "id = ?", projectID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "پروژه یافت نشد"})
	}

	fileHeader, err := c.FormFile("file")
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فایل نقشه الزامی است (فیلد file)"})
	}
	if fileHeader.Size > 25*1024*1024 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "حجم فایل نباید بیش از ۲۵ مگابایت باشد"})
	}

	ext := strings.TrimPrefix(strings.ToUpper(filepath.Ext(fileHeader.Filename)), ".")
	allowed := getAllowedFormats(h.db)
	if !allowed[ext] {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": fmt.Sprintf("فرمت %s در تنظیمات سامانه مجاز نیست", ext),
		})
	}

	title := strings.TrimSpace(c.FormValue("title"))
	if title == "" {
		title = strings.TrimSuffix(fileHeader.Filename, filepath.Ext(fileHeader.Filename))
	}
	category := models.DocumentCategory(strings.ToUpper(strings.TrimSpace(c.FormValue("category", "PLAN"))))
	visibility := models.DocumentVisibility(strings.ToUpper(strings.TrimSpace(c.FormValue("visibility", "CLIENT"))))
	label := strings.TrimSpace(c.FormValue("label"))
	if label == "" {
		label = "نسخه ۱ - اولیه"
	}

	var stepID *uuid.UUID
	if rawStep := strings.TrimSpace(c.FormValue("step_id")); rawStep != "" {
		if parsed, err := uuid.Parse(rawStep); err == nil {
			stepID = &parsed
		}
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

	res, err := h.store.Upload(c.Context(), fmt.Sprintf("projects/%s", projectID.String()), fileHeader.Filename, mimeType, data)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ذخیره فایل در فضای ابری"})
	}

	userID := middleware.GetUserUUID(c)
	callerRole, _ := c.Locals(middleware.UserRoleContextKey).(models.UserRole)
	needsManagerApproval := callerRole == models.RoleIntern || callerRole == models.RoleSecretary
	effectiveVis := visibility
	if needsManagerApproval {
		effectiveVis = models.VisInternal
	}
	stdName := buildStandardFileName(project.Code, category, 1, ext)

	doc := models.DrawingDocument{
		ProjectID:     projectID,
		StepID:        stepID,
		Title:         title,
		Category:      category,
		Visibility:    effectiveVis,
		RevisionCount: 0,
		Status:        models.DocPendingReview,
		CreatedBy:     userID,
	}

	var ver models.DrawingVersion
	err = h.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&doc).Error; err != nil {
			return err
		}
		ver = models.DrawingVersion{
			DocumentID:       doc.ID,
			VersionNumber:    1,
			Label:            label,
			Changelog:        strings.TrimSpace(c.FormValue("changelog")),
			ChangeType:       "MINOR",
			StandardFileName: stdName,
			FileKey:          res.Key,
			FileName:         fileHeader.Filename,
			FileExt:          ext,
			MimeType:         mimeType,
			FileSize:         fileHeader.Size,
			Status:           models.VerPending,
			UploadedBy:       userID,
		}
		if err := tx.Create(&ver).Error; err != nil {
			return err
		}
		doc.CurrentVersionID = &ver.ID
		if err := tx.Save(&doc).Error; err != nil {
			return err
		}
		if needsManagerApproval {
			return tx.Create(&models.DraftApprovalItem{
				ProjectID:         &projectID,
				StepID:            stepID,
				DocumentID:        &doc.ID,
				SubmittedByUserID: userID,
				ItemType:          "DOCUMENT_VERSION",
				Status:            "PENDING",
				PayloadJSON: models.JSONB{
					"title":              doc.Title,
					"version_number":     1,
					"standard_file_name": stdName,
					"requested_vis":      string(visibility),
				},
			}).Error
		}

		// Auto-advance linked step on drawing upload (lock step if no client approval required)
		if stepID != nil {
			var step models.ProjectStep
			if err := tx.First(&step, "id = ? AND project_id = ?", *stepID, projectID).Error; err == nil {
				if step.Status != models.StepStatusCompleted {
					now := time.Now()
					if step.RequiresClientApproval {
						step.Status = models.StepStatusWaitingClient
						step.BallInCourt = models.OwnerClient
					} else {
						step.Status = models.StepStatusCompleted
						step.CompletedAt = &now
						step.Note = "تکمیل و قفل‌شده خودکار پس از آپلود نقشه"
					}
					_ = tx.Save(&step).Error
					_ = recalculateProject(tx, projectID)
				}
			}
		}
		// If a Phase 1 PLAN / PLAN_P1 / PLAN_P2 drawing is uploaded with CLIENT visibility, ensure client lobby shows it as PENDING_REVIEW
		if isArchitecturalPlanCategory(category) && visibility == models.VisClient {
			_ = tx.Model(&models.ProjectStep{}).
				Where("project_id = ? AND (requires_client_approval = ? OR title LIKE ?) AND status = ?",
					projectID, true, "%تایید کارفرما%", models.StepStatusPending).
				Update("status", models.StepStatusInProgress).Error
		}
		return nil
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت اطلاعات نقشه"})
	}

	_ = h.db.Create(&models.AuditLog{
		UserID:     userID,
		IP:         middleware.GetRealIP(c),
		Action:     "DOCUMENT_UPLOADED",
		EntityType: "drawing_document",
		EntityID:   doc.ID.String(),
		MetaJSON:   models.JSONB{"project_id": projectID.String(), "title": doc.Title, "ext": ext},
	}).Error

	if !needsManagerApproval && effectiveVis == models.VisClient && h.messengers != nil {
		h.messengers.AutoDispatchDocument(&project, &doc, &ver)
	}

	doc.Versions = []models.DrawingVersion{ver}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"document": doc})
}

func (h *DocumentHandler) UploadVersion(c *fiber.Ctx) error {
	docID, err := uuid.Parse(c.Params("docId"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه سند نامعتبر است"})
	}

	var doc models.DrawingDocument
	if err := h.db.First(&doc, "id = ?", docID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "سند یافت نشد"})
	}

	fileHeader, err := c.FormFile("file")
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فایل نسخه جدید ارسال نشده است"})
	}
	if fileHeader.Size > 25*1024*1024 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "حجم فایل نباید بیش از ۲۵ مگابایت باشد"})
	}

	ext := strings.TrimPrefix(strings.ToUpper(filepath.Ext(fileHeader.Filename)), ".")
	allowed := getAllowedFormats(h.db)
	if !allowed[ext] {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": fmt.Sprintf("فرمت %s در تنظیمات سامانه مجاز نیست", ext),
		})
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

	res, err := h.store.Upload(c.Context(), fmt.Sprintf("projects/%s", doc.ProjectID.String()), fileHeader.Filename, mimeType, data)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ذخیره فایل نسخه جدید"})
	}

	var maxVer int
	_ = h.db.Model(&models.DrawingVersion{}).Where("document_id = ?", doc.ID).Select("COALESCE(MAX(version_number), 0)").Scan(&maxVer).Error
	nextVer := maxVer + 1
	label := strings.TrimSpace(c.FormValue("label"))
	if label == "" {
		label = fmt.Sprintf("نسخه %d - اصلاحیه", nextVer)
	}
	changelog := strings.TrimSpace(c.FormValue("changelog"))
	changeType := strings.ToUpper(strings.TrimSpace(c.FormValue("change_type")))
	if changeType != "REDESIGN" {
		changeType = "MINOR"
	}

	var prj models.Project
	_ = h.db.First(&prj, "id = ?", doc.ProjectID).Error
	stdName := buildStandardFileName(prj.Code, doc.Category, nextVer, ext)

	// Count open pins from previous version so they are summarized/carried forward
	var openPins int64
	if doc.CurrentVersionID != nil {
		_ = h.db.Model(&models.DrawingPin{}).Where("version_id = ? AND is_resolved = ?", *doc.CurrentVersionID, false).Count(&openPins).Error
	}

	callerRole, _ := c.Locals(middleware.UserRoleContextKey).(models.UserRole)
	needsManagerApproval := callerRole == models.RoleIntern || callerRole == models.RoleSecretary

	var ver models.DrawingVersion
	err = h.db.Transaction(func(tx *gorm.DB) error {
		ver = models.DrawingVersion{
			DocumentID:       doc.ID,
			VersionNumber:    nextVer,
			Label:            label,
			Changelog:        changelog,
			ChangeType:       changeType,
			StandardFileName: stdName,
			CarriedOpenPins:  int(openPins),
			FileKey:          res.Key,
			FileName:         fileHeader.Filename,
			FileExt:          ext,
			MimeType:         mimeType,
			FileSize:         fileHeader.Size,
			Status:           models.VerPending,
			UploadedBy:       middleware.GetUserUUID(c),
		}
		if err := tx.Create(&ver).Error; err != nil {
			return err
		}
		if needsManagerApproval {
			pid := doc.ProjectID
			return tx.Create(&models.DraftApprovalItem{
				ProjectID:         &pid,
				StepID:            doc.StepID,
				DocumentID:        &doc.ID,
				SubmittedByUserID: middleware.GetUserUUID(c),
				ItemType:          "DOCUMENT_VERSION",
				Status:            "PENDING",
				PayloadJSON: models.JSONB{
					"title":              doc.Title,
					"version_number":     nextVer,
					"standard_file_name": stdName,
					"changelog":          changelog,
				},
			}).Error
		}
		doc.CurrentVersionID = &ver.ID
		doc.RevisionCount = doc.RevisionCount + 1
		doc.Status = models.DocPendingReview
		if err := tx.Save(&doc).Error; err != nil {
			return err
		}

		// WORKFLOW SYNC: Update linked step & BallInCourt to CLIENT on new client-visible version
		if doc.Visibility == models.VisClient {
			if doc.StepID != nil {
				_ = tx.Model(&models.ProjectStep{}).Where("id = ?", *doc.StepID).Updates(map[string]any{
					"status":        models.StepStatusWaitingClient,
					"ball_in_court": models.OwnerClient,
				}).Error
			}
			_ = recalculateProject(tx, doc.ProjectID)
		}
		return nil
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ذخیره نسخه جدید"})
	}

	// Notify client via SMS & enabled messengers when a new version is published for review
	if !needsManagerApproval && doc.Visibility == models.VisClient {
		if h.sms != nil && prj.ClientPhone != "" {
			_, _ = h.sms.SendWithVars(&doc.ProjectID, prj.ClientPhone, "CLIENT", "BALL_TO_CLIENT", true, map[string]string{"step": doc.Title})
		}
		if h.messengers != nil {
			h.messengers.AutoDispatchDocument(&prj, &doc, &ver)
		}
	}

	// Active architectural revision alert: flag ALL partner assignments & notify them via SMS
	if !needsManagerApproval && (doc.Category == models.CatPlan || doc.Category == models.CatPlanP1 || doc.Category == models.CatPlanP2) {
		var assignments []models.PartnerAssignment
		_ = h.db.Preload("Partner").Where("project_id = ?", doc.ProjectID).Find(&assignments).Error
		if len(assignments) > 0 {
			_ = h.db.Model(&models.PartnerAssignment{}).Where("project_id = ?", doc.ProjectID).Update("arch_changed_alert", true).Error
			origin := "http://localhost:3001"
			if h.cfg != nil && len(h.cfg.CORSOrigins) > 0 && h.cfg.CORSOrigins[0] != "" {
				origin = strings.TrimRight(h.cfg.CORSOrigins[0], "/")
			}
			for _, a := range assignments {
				if h.sms != nil && a.Partner != nil && a.Partner.Phone != "" {
					_, _ = h.sms.SendWithVars(&doc.ProjectID, a.Partner.Phone, "PARTNER", "PARTNER_ASSIGNED", true, map[string]string{
						"step": fmt.Sprintf("تغییر نسخه معماری (%s)", stdName),
						"link": fmt.Sprintf("%s/partner/%s", origin, a.AccessToken),
					})
				}
			}
			_ = h.db.Create(&models.AuditLog{
				UserID:     middleware.GetUserUUID(c),
				IP:         middleware.GetRealIP(c),
				Action:     "ARCH_REVISION_PARTNER_ALERT",
				EntityType: "drawing_document",
				EntityID:   doc.ID.String(),
				MetaJSON: models.JSONB{
					"project_id":                 doc.ProjectID.String(),
					"active_partner_assignments": len(assignments),
					"version_number":             ver.VersionNumber,
					"change_type":                changeType,
				},
			}).Error
		}
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"version":             ver,
		"document":            doc,
		"queued_for_approval": needsManagerApproval,
	})
}

// GetPresignedURL returns a short-lived (10-minute) signed S3 URL after verifying user auth and license.
func (h *DocumentHandler) GetPresignedURL(c *fiber.Ctx) error {
	if h.license != nil {
		reqHost, fwdHost, trusted := middleware.ExtractVerifiedHost(c, h.cfg)
		if _, err := h.license.Validate(reqHost, fwdHost, trusted); err != nil {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": err.Error(), "license_fail": true})
		}
	}
	versionID, err := uuid.Parse(c.Params("versionId"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه نسخه نامعتبر است"})
	}
	var ver models.DrawingVersion
	if err := h.db.First(&ver, "id = ?", versionID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "فایل یافت نشد"})
	}
	url, err := h.store.PresignGet(c.Context(), ver.FileKey, 10*time.Minute)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در تولید لینک امن دانلود"})
	}
	return c.JSON(fiber.Map{
		"url":                url,
		"expires_in_seconds": 600,
	})
}

// ServeFile securely streams a drawing version file after checking staff, lobby, or guest access.
func (h *DocumentHandler) ServeFile(c *fiber.Ctx) error {
	versionID, err := uuid.Parse(c.Params("versionId"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه نسخه نامعتبر است"})
	}

	var ver models.DrawingVersion
	if err := h.db.First(&ver, "id = ?", versionID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "فایل یافت نشد"})
	}

	var doc models.DrawingDocument
	if err := h.db.First(&doc, "id = ?", ver.DocumentID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "سند یافت نشد"})
	}

	// Verify authorization: staff JWT, lobby JWT, valid guest token, or valid partner token
	authorized := false
	guestToken := strings.TrimSpace(c.Query("guest_token"))
	partnerToken := strings.TrimSpace(c.Query("partner_token"))

	if partnerToken != "" {
		// SECURITY: Require verified Partner OTP session cookie AND forbid INTERNAL documents!
		if _, ok := middleware.ValidatePartnerCookie(c, h.cfg, partnerToken); ok {
			var pa models.PartnerAssignment
			if err := h.db.Where("access_token = ?", partnerToken).First(&pa).Error; err == nil {
				isArchPlan := doc.Category == models.CatPlan || doc.Category == models.CatPlanP1 || doc.Category == models.CatPlanP2
				if pa.ProjectID == doc.ProjectID && isArchPlan && doc.Visibility != models.VisInternal {
					authorized = true
				}
			}
		}
	} else if guestToken != "" {
		var link models.GuestShareLink
		if err := h.db.Where("token = ? AND is_revoked = ?", guestToken, false).First(&link).Error; err == nil {
			if link.ExpiresAt == nil || time.Now().Before(*link.ExpiresAt) {
				if link.ProjectID == doc.ProjectID && doc.Visibility == models.VisContractor {
					if link.DocumentID == nil || *link.DocumentID == doc.ID {
						authorized = true
					}
				}
			}
		}
	} else {
		// Check staff cookie (strictly verify HMAC signing method & staff claims to prevent cross-token type confusion)
		if staffTok := c.Cookies(h.cfg.CookieName); staffTok != "" {
			staffClaims := &middleware.Claims{}
			if tok, err := jwt.ParseWithClaims(staffTok, staffClaims, func(t *jwt.Token) (any, error) {
				if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
					return nil, fiber.ErrUnauthorized
				}
				return []byte(h.cfg.JWTSecret), nil
			}); err == nil && tok.Valid && staffClaims.UserID != "" && staffClaims.Role != "" {
				authorized = true
			}
		}
		// Check lobby cookie
		if !authorized {
			if lobbyTok := c.Cookies(middleware.LobbyCookieName); lobbyTok != "" {
				claims := &middleware.LobbyClaims{}
				if tok, err := jwt.ParseWithClaims(lobbyTok, claims, func(t *jwt.Token) (any, error) {
					return []byte(h.cfg.JWTSecret), nil
				}); err == nil && tok.Valid && claims.TokenType == "LOBBY" {
					if claims.ProjectID == doc.ProjectID.String() && doc.Visibility != models.VisInternal {
						authorized = true
					}
				}
			}
		}
		// PUBLIC PORTFOLIO: Allow read-only access ONLY for image covers/renders of published portfolio projects
		// (never expose DWG/DXF/RVT/PDF engineering drawings publicly).
		extUpper := strings.ToUpper(ver.FileExt)
		isPublicImage := extUpper == "PNG" || extUpper == "JPG" || extUpper == "JPEG" || extUpper == "WEBP"
		if !authorized && isPublicImage && doc.Visibility != models.VisInternal && doc.Category != models.CatClientDoc {
			var pfCnt int64
			_ = h.db.Model(&models.PortfolioProject{}).
				Where("project_id = ? AND is_published = ?", doc.ProjectID, true).
				Count(&pfCnt).Error
			if pfCnt > 0 {
				authorized = true
			}
		}
	}

	if !authorized {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "عدم دسترسی به این فایل"})
	}

	data, err := h.store.Read(c.Context(), ver.FileKey)
	if err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "فایل در فضای ذخیره‌سازی یافت نشد"})
	}

	// Apply real server-side watermark until document/version is finally approved (both view AND download!)
	isApproved := doc.Status == models.DocApproved || ver.Status == models.VerApproved
	autoWM := getSettingBool(h.db, "revisions.auto_watermark", true)
	if !isApproved && doc.Category != models.CatClientDoc && autoWM {
		officeName := "DRAFT - PREVIEW"
		var ns models.Setting
		if err := h.db.Where("key = ?", "office.name").First(&ns).Error; err == nil {
			if v, ok := ns.Value["value"].(string); ok && strings.TrimSpace(v) != "" {
				officeName = "DRAFT - " + strings.TrimSpace(v)
			}
		}
		if wmData, applied := stamp.ApplyWatermarkToFile(data, ver.FileExt, officeName); applied {
			data = wmData
		}
		c.Set("X-Daftar-Watermark", "DRAFT-PREVIEW")
	}

	c.Set("Content-Type", ver.MimeType)
	c.Set("X-Content-Type-Options", "nosniff")
	safeName := filepath.Base(ver.FileName)
	dispType := "inline"
	if c.Query("download") == "1" {
		dispType = "attachment"
	}
	if cd := mime.FormatMediaType(dispType, map[string]string{"filename": safeName}); cd != "" {
		c.Set("Content-Disposition", cd)
	} else {
		c.Set("Content-Disposition", dispType)
	}
	return c.Send(data)
}

func (h *DocumentHandler) ListPins(c *fiber.Ctx) error {
	versionID, err := uuid.Parse(c.Params("versionId"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه نسخه نامعتبر است"})
	}
	var pins []models.DrawingPin
	if err := h.db.Where("version_id = ?", versionID).Order("pin_number ASC").Find(&pins).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در دریافت پین‌ها"})
	}
	return c.JSON(fiber.Map{"pins": pins})
}

func (h *DocumentHandler) CreatePin(c *fiber.Ctx) error {
	versionID, err := uuid.Parse(c.Params("versionId"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه نسخه نامعتبر است"})
	}
	var body struct {
		PageNumber int     `json:"page_number"`
		XPercent   float64 `json:"x_percent"`
		YPercent   float64 `json:"y_percent"`
		Comment    string  `json:"comment"`
		IssueType  string  `json:"issue_type"`
		Priority   string  `json:"priority"`
		Discipline string  `json:"discipline"`
		AssignedTo string  `json:"assigned_to"`
		DueDate    string  `json:"due_date"`
	}
	if err := c.BodyParser(&body); err != nil || strings.TrimSpace(body.Comment) == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "متن کامنت پین الزامی است"})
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
	var due *time.Time
	if parsed, err := time.Parse("2006-01-02", strings.TrimSpace(body.DueDate)); err == nil {
		due = &parsed
	}

	var maxPin int
	_ = h.db.Model(&models.DrawingPin{}).Where("version_id = ?", versionID).Select("COALESCE(MAX(pin_number), 0)").Scan(&maxPin).Error

	authorName, _ := c.Locals(middleware.UsernameContextKey).(string)
	if authorName == "" {
		authorName = "دفتر فنی"
	}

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
		AssignedTo: strings.TrimSpace(body.AssignedTo),
		DueDate:    due,
		AuthorType: "STAFF",
		AuthorName: authorName,
	}
	if err := h.db.Create(&pin).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت پین"})
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"pin": pin})
}

func (h *DocumentHandler) ResolvePin(c *fiber.Ctx) error {
	pinID, err := uuid.Parse(c.Params("pinId"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پین نامعتبر است"})
	}
	if err := h.db.Model(&models.DrawingPin{}).Where("id = ?", pinID).Update("is_resolved", true).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در بستن پین"})
	}
	return c.JSON(fiber.Map{"message": "پین با موفقیت بسته شد"})
}

func (h *DocumentHandler) ListShareLinks(c *fiber.Ctx) error {
	projectID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}
	var links []models.GuestShareLink
	if err := h.db.Where("project_id = ?", projectID).Order("created_at DESC").Find(&links).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در دریافت لینک‌ها"})
	}
	return c.JSON(fiber.Map{"links": links})
}

func (h *DocumentHandler) CreateShareLink(c *fiber.Ctx) error {
	projectID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}

	var body struct {
		DocumentID  string `json:"document_id"`
		Label       string `json:"label"`
		ExpireHours int    `json:"expire_hours"` // 0 = no expiration
	}
	_ = c.BodyParser(&body)

	var docID *uuid.UUID
	if strings.TrimSpace(body.DocumentID) != "" {
		parsed, err := uuid.Parse(strings.TrimSpace(body.DocumentID))
		if err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه سند نامعتبر است"})
		}
		docID = &parsed
	}

	var expiresAt *time.Time
	if body.ExpireHours > 0 {
		t := time.Now().Add(time.Duration(body.ExpireHours) * time.Hour)
		expiresAt = &t
	} else if body.ExpireHours == -1 {
		// Use default from settings
		defH := getSettingInt(h.db, "revisions.guest_link_expire_hours", 72)
		t := time.Now().Add(time.Duration(defH) * time.Hour)
		expiresAt = &t
	}

	link := models.GuestShareLink{
		ProjectID:  projectID,
		DocumentID: docID,
		Token:      generateSecureToken(18),
		Label:      strings.TrimSpace(body.Label),
		ExpiresAt:  expiresAt,
		CreatedBy:  middleware.GetUserUUID(c),
	}
	if link.Label == "" {
		link.Label = "لینک اشتراک پیمانکار"
	}

	if err := h.db.Create(&link).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ساخت لینک مهمان"})
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"link": link})
}

func (h *DocumentHandler) RevokeShareLink(c *fiber.Ctx) error {
	linkID, err := uuid.Parse(c.Params("linkId"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه لینک نامعتبر است"})
	}
	if err := h.db.Model(&models.GuestShareLink{}).Where("id = ?", linkID).Update("is_revoked", true).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ابطال لینک"})
	}
	return c.JSON(fiber.Map{"message": "لینک مهمان ابطال شد"})
}

func (h *DocumentHandler) GetQRCodeData(c *fiber.Ctx) error {
	projectID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}
	var project models.Project
	if err := h.db.First(&project, "id = ?", projectID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "پروژه یافت نشد"})
	}

	origin := "http://localhost:3000"
	if len(h.cfg.CORSOrigins) > 0 && h.cfg.CORSOrigins[0] != "" {
		origin = strings.TrimRight(h.cfg.CORSOrigins[0], "/")
	}
	lobbyURL := fmt.Sprintf("%s/lobby/%s", origin, project.AccessToken)
	return c.JSON(fiber.Map{
		"access_token": project.AccessToken,
		"lobby_url":    lobbyURL,
		"project_code": project.Code,
		"project_name": project.Title,
	})
}

// ReviewClientKYC handles engineer approval or rejection (hard-delete!) of uploaded KYC/deed documents.
func (h *DocumentHandler) ReviewClientKYC(c *fiber.Ctx) error {
	docID, err := uuid.Parse(c.Params("docId"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه مدرک نامعتبر است"})
	}
	var body struct {
		Action string `json:"action"` // APPROVE | REJECT
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "درخواست نامعتبر است"})
	}
	action := strings.ToUpper(strings.TrimSpace(body.Action))

	var doc models.DrawingDocument
	if err := h.db.Preload("Versions").First(&doc, "id = ?", docID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "مدرک یافت نشد"})
	}

	if action == "APPROVE" {
		err = h.db.Transaction(func(tx *gorm.DB) error {
			doc.Status = models.DocApproved
			if err := tx.Save(&doc).Error; err != nil {
				return err
			}
			if doc.CurrentVersionID != nil {
				_ = tx.Model(&models.DrawingVersion{}).Where("id = ?", *doc.CurrentVersionID).Update("status", models.VerApproved).Error
			}

			// AUTO-COMPLETE linked step or UTM/نقشه‌برداری step when engineer approves the uploaded doc
			var steps []models.ProjectStep
			_ = tx.Where("project_id = ?", doc.ProjectID).Order("order_index ASC, created_at ASC").Find(&steps).Error
			now := time.Now()
			titleLower := strings.ToLower(doc.Title)
			isUTM := strings.Contains(titleLower, "utm") || strings.Contains(doc.Title, "نقشه‌برداری") || strings.Contains(doc.Title, "نقشه برداری")
			advanced := false
			for i := range steps {
				s := &steps[i]
				if s.Status == models.StepStatusCompleted || s.Status == models.StepStatusSkipped {
					continue
				}
				matchByID := doc.StepID != nil && s.ID == *doc.StepID
				matchByUTM := isUTM && (strings.Contains(strings.ToLower(s.Title), "utm") || strings.Contains(s.Title, "نقشه‌برداری") || strings.Contains(s.Title, "نقشه برداری"))
				if matchByID || matchByUTM {
					s.Status = models.StepStatusCompleted
					s.CompletedAt = &now
					s.Note = "تایید خودکار مدرک توسط مهندس دفتر فنی"
					_ = tx.Save(s).Error
					if i+1 < len(steps) && steps[i+1].Status == models.StepStatusPending {
						steps[i+1].Status = models.StepStatusInProgress
						_ = tx.Save(&steps[i+1]).Error
					}
					advanced = true
					break
				}
			}
			if advanced {
				_ = recalculateProject(tx, doc.ProjectID)
			}
			return nil
		})
		if err != nil {
			return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در تایید مدرک"})
		}
		return c.JSON(fiber.Map{"message": "مدرک تایید شد", "status": "APPROVED"})
	}

	if action == "REJECT" {
		if doc.Category != models.CatClientDoc {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error": "حذف مستقیم فقط برای مدارک آپلودشده توسط کارفرما مجاز است",
			})
		}
		// Hard-delete document + versions so client must re-upload into the cleared slot
		_ = h.db.Transaction(func(tx *gorm.DB) error {
			_ = tx.Where("document_id = ?", doc.ID).Delete(&models.DrawingVersion{}).Error
			return tx.Delete(&doc).Error
		})
		_ = h.db.Create(&models.AuditLog{
			UserID:     middleware.GetUserUUID(c),
			IP:         middleware.GetRealIP(c),
			Action:     "CLIENT_KYC_REJECTED_DELETED",
			EntityType: "drawing_document",
			EntityID:   doc.ID.String(),
			MetaJSON:   models.JSONB{"project_id": doc.ProjectID.String(), "title": doc.Title},
		}).Error
		return c.JSON(fiber.Map{"message": "مدرک رد و برای آپلود مجدد کارفرما حذف شد", "deleted": true})
	}

	return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "عملیات نامعتبر است (APPROVE یا REJECT)"})
}
