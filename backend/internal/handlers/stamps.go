package handlers

import (
	"fmt"
	"io"
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/middleware"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/daftar-fani/backend/internal/stamp"
	"github.com/daftar-fani/backend/internal/storage"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type StampHandler struct {
	db    *gorm.DB
	store storage.Provider
}

func NewStampHandler(db *gorm.DB, store storage.Provider) *StampHandler {
	return &StampHandler{db: db, store: store}
}

func (h *StampHandler) List(c *fiber.Ctx) error {
	var profiles []models.StampProfile
	if err := h.db.Order("created_at DESC").Find(&profiles).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در دریافت پروفایل‌های مُهر"})
	}
	return c.JSON(fiber.Map{"stamps": profiles})
}

func (h *StampHandler) Create(c *fiber.Ctx) error {
	userID := middleware.GetUserUUID(c)
	if userID == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "عدم دسترسی"})
	}

	fileHeader, err := c.FormFile("file")
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "تصویر مُهر PNG ارسال نشده است"})
	}
	if fileHeader.Size > 5*1024*1024 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "حجم تصویر مُهر نباید بیش از ۵ مگابایت باشد"})
	}

	f, err := fileHeader.Open()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در خواندن فایل مُهر"})
	}
	defer f.Close()
	rawBytes, err := io.ReadAll(f)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در پردازش تصویر مُهر"})
	}

	// Optional simple white background removal
	if strings.EqualFold(c.FormValue("remove_bg", "true"), "true") {
		if cleaned, err := stamp.RemoveWhiteBackground(rawBytes); err == nil {
			rawBytes = cleaned
		}
	}

	res, err := h.store.Upload(c.Context(), "stamps", "stamp.png", "image/png", rawBytes)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ذخیره فایل مُهر"})
	}

	title := strings.TrimSpace(c.FormValue("title", "مُهر رسمی دفتر فنی"))
	pos := models.StampPosition(strings.ToUpper(strings.TrimSpace(c.FormValue("default_position", "BOTTOM_LEFT"))))
	includeDate := strings.EqualFold(c.FormValue("include_date", "true"), "true")
	includeCode := strings.EqualFold(c.FormValue("include_code", "true"), "true")
	flatten := strings.EqualFold(c.FormValue("flatten_pdf", "true"), "true")

	profile := models.StampProfile{
		UserID:          *userID,
		Title:           title,
		StampFileKey:    res.Key,
		DefaultPosition: pos,
		IncludeDate:     includeDate,
		IncludeCode:     includeCode,
		FlattenPDF:      flatten,
		IsActive:        true,
	}

	if err := h.db.Create(&profile).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت پروفایل مُهر"})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"stamp": profile})
}

func (h *StampHandler) ApplyToVersion(c *fiber.Ctx) error {
	userID := middleware.GetUserUUID(c)
	if userID == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "عدم دسترسی"})
	}

	versionID, err := uuid.Parse(c.Params("versionId"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه نسخه نامعتبر است"})
	}

	var body struct {
		StampProfileID string `json:"stamp_profile_id"`
		Position       string `json:"position"`
		Pages          string `json:"pages"` // "1", "1-3", or "all"
		Flatten        *bool  `json:"flatten"`
	}
	_ = c.BodyParser(&body)

	var ver models.DrawingVersion
	if err := h.db.First(&ver, "id = ?", versionID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "نسخه نقشه یافت نشد"})
	}

	var doc models.DrawingDocument
	if err := h.db.First(&doc, "id = ?", ver.DocumentID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "سند یافت نشد"})
	}

	var project models.Project
	_ = h.db.Preload("Steps").First(&project, "id = ?", doc.ProjectID).Error

	// Permit-gate rule: digital stamp is only allowed after "صدور پروانه" step is completed
	permitApproved := doc.Category == models.CatPermit
	if !permitApproved {
		for _, st := range project.Steps {
			if strings.Contains(st.Title, "صدور پروانه") && st.Status == models.StepStatusCompleted {
				permitApproved = true
				break
			}
		}
	}
	if !permitApproved {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "مُهر زدن نقشه فقط پس از تکمیل مرحله «صدور پروانه» مجاز است.",
		})
	}

	var profile models.StampProfile
	if strings.TrimSpace(body.StampProfileID) != "" {
		pid, err := uuid.Parse(body.StampProfileID)
		if err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه مُهر نامعتبر است"})
		}
		if err := h.db.First(&profile, "id = ?", pid).Error; err != nil {
			return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "پروفایل مُهر یافت نشد"})
		}
	} else {
		if err := h.db.Where("is_active = ?", true).Order("created_at DESC").First(&profile).Error; err != nil {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "هنوز هیچ مُهر دیجیتالی ثبت نشده است"})
		}
	}

	position := strings.ToUpper(strings.TrimSpace(body.Position))
	if position == "" {
		position = string(profile.DefaultPosition)
	}
	flatten := profile.FlattenPDF
	if body.Flatten != nil {
		flatten = *body.Flatten
	}
	pages := strings.TrimSpace(body.Pages)
	if pages == "" {
		pages = "1"
	}

	origBytes, err := h.store.Read(c.Context(), ver.FileKey)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در خواندن فایل اصلی نقشه"})
	}
	stampBytes, _ := h.store.Read(c.Context(), profile.StampFileKey)

	stampText := ""
	if profile.IncludeCode || profile.IncludeDate {
		parts := make([]string, 0, 2)
		if profile.IncludeCode && project.Code != "" {
			parts = append(parts, project.Code)
		}
		if profile.IncludeDate {
			parts = append(parts, time.Now().Format("2006-01-02"))
		}
		stampText = strings.Join(parts, " | ")
	}

	outBytes, stampedWithPDFCPU, err := stamp.ApplyStampToPDF(origBytes, stampBytes, position, pages, flatten, stampText)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در اعمال مُهر روی PDF"})
	}

	stampedName := fmt.Sprintf("stamped-%s", ver.FileName)
	uploadRes, err := h.store.Upload(
		c.Context(),
		fmt.Sprintf("projects/%s/stamped", doc.ProjectID.String()),
		stampedName,
		ver.MimeType,
		outBytes,
	)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ذخیره نسخه مُهرشده"})
	}

	var maxVer int
	_ = h.db.Model(&models.DrawingVersion{}).Where("document_id = ?", doc.ID).Select("COALESCE(MAX(version_number), 0)").Scan(&maxVer).Error

	var newVer models.DrawingVersion
	var appLog models.StampApplicationLog

	err = h.db.Transaction(func(tx *gorm.DB) error {
		newVer = models.DrawingVersion{
			DocumentID:    doc.ID,
			VersionNumber: maxVer + 1,
			Label:         fmt.Sprintf("نسخه %d - مُهرشده نهایی", maxVer+1),
			FileKey:       uploadRes.Key,
			FileName:      stampedName,
			FileExt:       ver.FileExt,
			MimeType:      ver.MimeType,
			FileSize:      int64(len(outBytes)),
			IsWatermarked: false,
			Status:        models.VerApproved,
			UploadedBy:    userID,
		}
		if err := tx.Create(&newVer).Error; err != nil {
			return err
		}

		doc.CurrentVersionID = &newVer.ID
		doc.Status = models.DocApproved
		if err := tx.Save(&doc).Error; err != nil {
			return err
		}

		appLog = models.StampApplicationLog{
			VersionID:       newVer.ID,
			ProjectID:       doc.ProjectID,
			AppliedByUserID: *userID,
			PositionJSON: models.JSONB{
				"position":    position,
				"pages":       pages,
				"stamp_text":  stampText,
				"pdfcpu_used": stampedWithPDFCPU,
			},
			Flattened:     flatten,
			OutputFileKey: uploadRes.Key,
		}
		if err := tx.Create(&appLog).Error; err != nil {
			return err
		}

		return tx.Create(&models.AuditLog{
			UserID:     userID,
			IP:         middleware.GetRealIP(c),
			Action:     "DIGITAL_STAMP_APPLIED",
			EntityType: "drawing_version",
			EntityID:   newVer.ID.String(),
			MetaJSON: models.JSONB{
				"project_id": doc.ProjectID.String(),
				"position":   position,
				"pages":      pages,
				"flattened":  flatten,
			},
		}).Error
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت نسخه مُهرشده"})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"message":        "مُهر دیجیتال با موفقیت اعمال و نسخه نهایی ثبت شد",
		"version":        newVer,
		"stamp_log":      appLog,
		"pdfcpu_applied": stampedWithPDFCPU,
	})
}
