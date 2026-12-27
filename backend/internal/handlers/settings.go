package handlers

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/license"
	"github.com/daftar-fani/backend/internal/middleware"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/daftar-fani/backend/internal/storage"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type SettingsHandler struct {
	db      *gorm.DB
	store   storage.Provider
	cfg     *config.Config
	license *license.Validator
}

func NewSettingsHandler(db *gorm.DB, store storage.Provider, cfg *config.Config, lic *license.Validator) *SettingsHandler {
	return &SettingsHandler{db: db, store: store, cfg: cfg, license: lic}
}

func (h *SettingsHandler) GetAll(c *fiber.Ctx) error {
	var rows []models.Setting
	if err := h.db.Find(&rows).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "خطا در خواندن تنظیمات",
		})
	}

	result := DefaultSettingsMap()
	for _, r := range rows {
		if val, exists := r.Value["value"]; exists {
			result[r.Key] = val
		}
	}

	return c.JSON(fiber.Map{
		"settings": result,
	})
}

type UpdateSettingsRequest struct {
	Settings map[string]any `json:"settings"`
}

func (h *SettingsHandler) Update(c *fiber.Ctx) error {
	var req UpdateSettingsRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "فرمت تنظیمات نامعتبر است",
		})
	}

	if len(req.Settings) == 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "هیچ تنظیمی برای ذخیره ارسال نشده است",
		})
	}

	err := h.db.Transaction(func(tx *gorm.DB) error {
		for k, v := range req.Settings {
			if k == "is_initialized" {
				continue
			}
			s := models.Setting{
				Key:   k,
				Value: models.JSONB{"value": v},
			}
			if err := tx.Save(&s).Error; err != nil {
				return err
			}
		}

		audit := models.AuditLog{
			UserID:     middleware.GetUserUUID(c),
			IP:         middleware.GetRealIP(c),
			Action:     "SETTINGS_UPDATED",
			EntityType: "settings",
			EntityID:   "global",
			MetaJSON:   models.JSONB{"updated_keys_count": len(req.Settings)},
		}
		return tx.Create(&audit).Error
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "خطا در بروزرسانی تنظیمات",
		})
	}

	return h.GetAll(c)
}

// ExportBackup returns a complete JSON snapshot of settings, projects, steps, contracts, payments, partners, and calendar events.
func (h *SettingsHandler) ExportBackup(c *fiber.Ctx) error {
	var settings []models.Setting
	var projects []models.Project
	var contracts []models.ProjectContract
	var payments []models.ProjectPayment
	var partners []models.PartnerEngineer
	var events []models.CalendarEvent

	_ = h.db.Find(&settings).Error
	_ = h.db.Preload("Steps").Order("created_at DESC").Find(&projects).Error
	_ = h.db.Find(&contracts).Error
	_ = h.db.Find(&payments).Error
	_ = h.db.Find(&partners).Error
	_ = h.db.Find(&events).Error

	return c.JSON(fiber.Map{
		"exported_at":     time.Now().Format(time.RFC3339),
		"settings":        settings,
		"projects":        projects,
		"contracts":       contracts,
		"payments":        payments,
		"partners":        partners,
		"calendar_events": events,
	})
}

// ExportFullBackupZip streams a complete ZIP archive containing ALL database tables + ALL uploaded files from storage.
func (h *SettingsHandler) ExportFullBackupZip(c *fiber.Ctx) error {
	if h.license != nil {
		reqHost, fwdHost, trusted := middleware.ExtractVerifiedHost(c, h.cfg)
		if _, err := h.license.Validate(reqHost, fwdHost, trusted); err != nil {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": err.Error()})
		}
	}

	var (
		settings    []models.Setting
		users       []models.User
		templates   []models.WorkflowTemplate
		projects    []models.Project
		documents   []models.DrawingDocument
		pins        []models.DrawingPin
		shareLinks  []models.GuestShareLink
		stamps      []models.StampProfile
		stampLogs   []models.StampApplicationLog
		inspections []models.FieldInspection
		partners    []models.PartnerEngineer
		assignments []models.PartnerAssignment
		drafts      []models.DraftApprovalItem
		voiceNotes  []models.VoiceNote
		smsTpls     []models.SmsTemplate
		smsLogs     []models.SmsLog
		portfolio   []models.PortfolioProject
		leads       []models.ConsultationLead
		contracts   []models.ProjectContract
		payments    []models.ProjectPayment
		events      []models.CalendarEvent
		auditLogs   []models.AuditLog
	)

	_ = h.db.Find(&settings).Error
	_ = h.db.Select("id, name, username, phone, role, license_no, created_at").Find(&users).Error
	_ = h.db.Preload("Steps").Find(&templates).Error
	_ = h.db.Preload("Steps").Order("created_at DESC").Find(&projects).Error
	_ = h.db.Preload("Versions").Find(&documents).Error
	_ = h.db.Find(&pins).Error
	_ = h.db.Find(&shareLinks).Error
	_ = h.db.Find(&stamps).Error
	_ = h.db.Find(&stampLogs).Error
	_ = h.db.Preload("Photos").Find(&inspections).Error
	_ = h.db.Find(&partners).Error
	_ = h.db.Find(&assignments).Error
	_ = h.db.Find(&drafts).Error
	_ = h.db.Find(&voiceNotes).Error
	_ = h.db.Find(&smsTpls).Error
	_ = h.db.Find(&smsLogs).Error
	_ = h.db.Find(&portfolio).Error
	_ = h.db.Find(&leads).Error
	_ = h.db.Find(&contracts).Error
	_ = h.db.Find(&payments).Error
	_ = h.db.Find(&events).Error
	_ = h.db.Order("created_at DESC").Limit(5000).Find(&auditLogs).Error

	dump := map[string]any{
		"exported_at":            time.Now().Format(time.RFC3339),
		"settings":               settings,
		"users":                  users,
		"workflow_templates":     templates,
		"projects":               projects,
		"drawing_documents":      documents,
		"drawing_pins":           pins,
		"guest_share_links":      shareLinks,
		"stamp_profiles":         stamps,
		"stamp_application_logs": stampLogs,
		"field_inspections":      inspections,
		"partner_engineers":      partners,
		"partner_assignments":    assignments,
		"draft_approval_items":   drafts,
		"voice_notes":            voiceNotes,
		"sms_templates":          smsTpls,
		"sms_logs":               smsLogs,
		"portfolio_projects":     portfolio,
		"consultation_leads":     leads,
		"project_contracts":      contracts,
		"project_payments":       payments,
		"calendar_events":        events,
		"audit_logs":             auditLogs,
	}

	dumpBytes, err := json.MarshalIndent(dump, "", "  ")
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در تولید فایل پشتیبان"})
	}
	dumpHash := sha256.Sum256(dumpBytes)

	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)

	if w, err := zw.Create("database/full_dump.json"); err == nil {
		_, _ = w.Write(dumpBytes)
	}

	// Collect all unique storage file keys across the entire system
	keySet := make(map[string]struct{})
	addKey := func(k string) {
		k = strings.TrimSpace(k)
		if k != "" && !strings.HasPrefix(k, "http://") && !strings.HasPrefix(k, "https://") {
			keySet[k] = struct{}{}
		}
	}
	for _, d := range documents {
		for _, v := range d.Versions {
			addKey(v.FileKey)
		}
	}
	for _, s := range stamps {
		addKey(s.StampFileKey)
		addKey(s.SignatureFileKey)
	}
	for _, sl := range stampLogs {
		addKey(sl.OutputFileKey)
	}
	for _, ins := range inspections {
		addKey(ins.VoiceFileKey)
		for _, ph := range ins.Photos {
			addKey(ph.FileKey)
		}
	}
	for _, a := range assignments {
		addKey(a.OutputFileKey)
	}
	for _, vn := range voiceNotes {
		addKey(vn.FileKey)
	}
	for _, pf := range portfolio {
		addKey(pf.CoverFileKey)
	}

	archivedFiles := make([]string, 0, len(keySet))
	if h.store != nil {
		for k := range keySet {
			if raw, err := h.store.Read(c.Context(), k); err == nil && len(raw) > 0 {
				clean := strings.TrimLeft(strings.ReplaceAll(k, "\\", "/"), "/")
				if w, err := zw.Create("files/" + clean); err == nil {
					_, _ = w.Write(raw)
					archivedFiles = append(archivedFiles, clean)
				}
			}
		}
	}

	manifest := map[string]any{
		"exported_at":        time.Now().Format(time.RFC3339),
		"database_sha256":    hex.EncodeToString(dumpHash[:]),
		"projects_count":     len(projects),
		"documents_count":    len(documents),
		"archived_files_cnt": len(archivedFiles),
		"archived_files":     archivedFiles,
	}
	if mBytes, err := json.MarshalIndent(manifest, "", "  "); err == nil {
		if w, err := zw.Create("manifest.json"); err == nil {
			_, _ = w.Write(mBytes)
		}
	}

	if err := zw.Close(); err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در بسته‌بندی فایل ZIP"})
	}

	filename := fmt.Sprintf("daftar-fani-full-backup-%s.zip", time.Now().Format("2006-01-02"))
	c.Set("Content-Type", "application/zip")
	c.Set("Content-Disposition", fmt.Sprintf(`attachment; filename="%s"`, filename))
	return c.Send(buf.Bytes())
}
