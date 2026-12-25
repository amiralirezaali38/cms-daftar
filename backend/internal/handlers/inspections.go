package handlers

import (
	"fmt"
	"io"
	"strings"

	"github.com/daftar-fani/backend/internal/middleware"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/daftar-fani/backend/internal/storage"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type InspectionHandler struct {
	db    *gorm.DB
	store storage.Provider
}

func NewInspectionHandler(db *gorm.DB, store storage.Provider) *InspectionHandler {
	return &InspectionHandler{db: db, store: store}
}

func (h *InspectionHandler) ListByProject(c *fiber.Ctx) error {
	projectID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}

	var inspections []models.FieldInspection
	err = h.db.
		Where("project_id = ?", projectID).
		Preload("Photos", func(db *gorm.DB) *gorm.DB {
			return db.Order("order_index ASC, created_at ASC")
		}).
		Order("created_at DESC").
		Find(&inspections).Error
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در دریافت گزارش‌های بازدید"})
	}

	return c.JSON(fiber.Map{"inspections": inspections})
}

func (h *InspectionHandler) Create(c *fiber.Ctx) error {
	userID := middleware.GetUserUUID(c)
	if userID == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{"error": "عدم دسترسی"})
	}

	projectID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}

	summary := strings.TrimSpace(c.FormValue("summary"))
	if summary == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "خلاصه گزارش بازدید الزامی است"})
	}

	status := models.InspectionStatus(strings.ToUpper(strings.TrimSpace(c.FormValue("status", "APPROVED_CONTINUE"))))
	if status != models.InspectionRejectedFixRequired {
		status = models.InspectionApprovedContinue
	}

	var stepID *uuid.UUID
	if rawStep := strings.TrimSpace(c.FormValue("step_id")); rawStep != "" {
		if parsed, err := uuid.Parse(rawStep); err == nil {
			stepID = &parsed
		}
	}

	// Optional voice note upload
	voiceKey := ""
	if voiceHeader, err := c.FormFile("voice"); err == nil && voiceHeader != nil {
		if vf, err := voiceHeader.Open(); err == nil {
			vBytes, _ := io.ReadAll(vf)
			_ = vf.Close()
			if len(vBytes) > 0 {
				if res, err := h.store.Upload(
					c.Context(),
					fmt.Sprintf("projects/%s/inspections/voice", projectID.String()),
					voiceHeader.Filename,
					voiceHeader.Header.Get("Content-Type"),
					vBytes,
				); err == nil {
					voiceKey = res.Key
				}
			}
		}
	}

	// Upload optional photos (field name: "photos")
	uploadedPhotos := make([]models.FieldInspectionPhoto, 0)
	if form, err := c.MultipartForm(); err == nil && form != nil {
		files := form.File["photos"]
		for idx, fh := range files {
			pf, err := fh.Open()
			if err != nil {
				continue
			}
			pBytes, _ := io.ReadAll(pf)
			_ = pf.Close()
			if len(pBytes) == 0 {
				continue
			}
			res, err := h.store.Upload(
				c.Context(),
				fmt.Sprintf("projects/%s/inspections/photos", projectID.String()),
				fh.Filename,
				fh.Header.Get("Content-Type"),
				pBytes,
			)
			if err == nil {
				uploadedPhotos = append(uploadedPhotos, models.FieldInspectionPhoto{
					FileKey:    res.Key,
					Caption:    fmt.Sprintf("عکس بازدید #%d", idx+1),
					OrderIndex: idx + 1,
				})
			}
		}
	}

	inspection := models.FieldInspection{
		ProjectID:       projectID,
		StepID:          stepID,
		InspectorUserID: *userID,
		Status:          status,
		Summary:         summary,
		VoiceFileKey:    voiceKey,
		Photos:          uploadedPhotos,
	}

	err = h.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&inspection).Error; err != nil {
			return err
		}

		// When inspection is rejected, pause project / flag step for client fix
		if status == models.InspectionRejectedFixRequired {
			_ = tx.Model(&models.Project{}).Where("id = ?", projectID).Updates(map[string]any{
				"status":        models.ProjectStatusOnHold,
				"ball_in_court": models.OwnerClient,
			}).Error
			if stepID != nil {
				_ = tx.Model(&models.ProjectStep{}).Where("id = ?", *stepID).Updates(map[string]any{
					"status":        models.StepStatusWaitingClient,
					"ball_in_court": models.OwnerClient,
				}).Error
			}
		} else if status == models.InspectionApprovedContinue {
			// Restore ON_HOLD project / WAITING_CLIENT step when a follow-up inspection approves continuation
			_ = tx.Model(&models.Project{}).Where("id = ? AND status = ?", projectID, models.ProjectStatusOnHold).Updates(map[string]any{
				"status":        models.ProjectStatusActive,
				"ball_in_court": models.OwnerOffice,
			}).Error
			if stepID != nil {
				_ = tx.Model(&models.ProjectStep{}).Where("id = ? AND status = ?", *stepID, models.StepStatusWaitingClient).Updates(map[string]any{
					"status":        models.StepStatusInProgress,
					"ball_in_court": models.OwnerOffice,
				}).Error
			}
		}

		return tx.Create(&models.AuditLog{
			UserID:     userID,
			IP:         middleware.GetRealIP(c),
			Action:     "FIELD_INSPECTION_" + string(status),
			EntityType: "field_inspection",
			EntityID:   inspection.ID.String(),
			MetaJSON:   models.JSONB{"project_id": projectID.String(), "photos_count": len(uploadedPhotos)},
		}).Error
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت گزارش بازدید"})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"inspection": inspection})
}

func (h *InspectionHandler) UploadFixPhoto(c *fiber.Ctx) error {
	inspectionID, err := uuid.Parse(c.Params("inspectionId"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه بازدید نامعتبر است"})
	}

	var inspection models.FieldInspection
	if err := h.db.First(&inspection, "id = ?", inspectionID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "گزارش بازدید یافت نشد"})
	}

	fh, err := c.FormFile("photo")
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "عکس رفع ایراد ارسال نشده است"})
	}
	f, err := fh.Open()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در خواندن عکس"})
	}
	defer f.Close()
	data, _ := io.ReadAll(f)

	res, err := h.store.Upload(
		c.Context(),
		fmt.Sprintf("projects/%s/inspections/fixes", inspection.ProjectID.String()),
		fh.Filename,
		fh.Header.Get("Content-Type"),
		data,
	)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ذخیره عکس"})
	}

	var maxOrder int
	_ = h.db.Model(&models.FieldInspectionPhoto{}).Where("inspection_id = ?", inspectionID).Select("COALESCE(MAX(order_index), 0)").Scan(&maxOrder).Error

	caption := strings.TrimSpace(c.FormValue("caption", "عکس رفع ایراد"))
	photo := models.FieldInspectionPhoto{
		InspectionID: inspectionID,
		FileKey:      res.Key,
		Caption:      caption,
		OrderIndex:   maxOrder + 1,
	}
	if err := h.db.Create(&photo).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت عکس رفع ایراد"})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"photo": photo})
}
