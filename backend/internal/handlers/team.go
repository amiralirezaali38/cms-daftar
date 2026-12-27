package handlers

import (
	"encoding/json"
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

type TeamHandler struct {
	db  *gorm.DB
	sms *sms.Service
}

func NewTeamHandler(db *gorm.DB, smsSvc *sms.Service) *TeamHandler {
	return &TeamHandler{db: db, sms: smsSvc}
}

func (h *TeamHandler) ListUsers(c *fiber.Ctx) error {
	var users []models.User
	if err := h.db.Order("created_at ASC").Find(&users).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در دریافت کاربران"})
	}
	return c.JSON(fiber.Map{"users": users})
}

func (h *TeamHandler) CreateUser(c *fiber.Ctx) error {
	var body struct {
		Name      string          `json:"name"`
		Username  string          `json:"username"`
		Phone     string          `json:"phone"`
		Password  string          `json:"password"`
		Role      models.UserRole `json:"role"`
		LicenseNo string          `json:"license_no"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فرمت اطلاعات نامعتبر است"})
	}
	body.Name = strings.TrimSpace(body.Name)
	body.Username = strings.TrimSpace(body.Username)
	if body.Name == "" || body.Username == "" || len(body.Password) < 6 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "نام، نام کاربری و رمز عبور (حداقل ۶ کاراکتر) الزامی است"})
	}
	switch body.Role {
	case models.RoleTechPartner, models.RoleSecretary, models.RoleIntern:
	default:
		body.Role = models.RoleSecretary
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(body.Password), bcrypt.DefaultCost)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در رمزنگاری رمز عبور"})
	}

	user := models.User{
		Name:         body.Name,
		Username:     body.Username,
		Phone:        normalizeIranPhone(body.Phone),
		PasswordHash: string(hash),
		Role:         body.Role,
		LicenseNo:    strings.TrimSpace(body.LicenseNo),
	}
	if err := h.db.Create(&user).Error; err != nil {
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": "این نام کاربری قبلاً ثبت شده است"})
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"user": user})
}

func (h *TeamHandler) UpdateRole(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه کاربر نامعتبر است"})
	}
	var body struct {
		Role models.UserRole `json:"role"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "درخواست نامعتبر است"})
	}
	if body.Role != models.RoleTechPartner && body.Role != models.RoleSecretary && body.Role != models.RoleIntern {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "نقش کاربری مجاز نیست"})
	}
	if err := h.db.Model(&models.User{}).Where("id = ? AND role <> ?", id, models.RoleOwner).Update("role", body.Role).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در تغییر نقش"})
	}
	return c.JSON(fiber.Map{"message": "نقش کاربر بروزرسانی شد"})
}

func (h *TeamHandler) DeleteUser(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه کاربر نامعتبر است"})
	}
	if err := h.db.Where("id = ? AND role <> ?", id, models.RoleOwner).Delete(&models.User{}).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در حذف کاربر"})
	}
	return c.JSON(fiber.Map{"message": "کاربر حذف شد"})
}

func (h *TeamHandler) UpdateUser(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه کاربر نامعتبر است"})
	}
	var user models.User
	if err := h.db.First(&user, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "کاربر یافت نشد"})
	}

	var body struct {
		Name      *string          `json:"name"`
		Phone     *string          `json:"phone"`
		LicenseNo *string          `json:"license_no"`
		Role      *models.UserRole `json:"role"`
		Password  *string          `json:"password"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فرمت اطلاعات نامعتبر است"})
	}

	if body.Name != nil && strings.TrimSpace(*body.Name) != "" {
		user.Name = strings.TrimSpace(*body.Name)
	}
	if body.Phone != nil {
		user.Phone = normalizeIranPhone(*body.Phone)
	}
	if body.LicenseNo != nil {
		user.LicenseNo = strings.TrimSpace(*body.LicenseNo)
	}
	if body.Role != nil && user.Role != models.RoleOwner {
		switch *body.Role {
		case models.RoleTechPartner, models.RoleSecretary, models.RoleIntern:
			user.Role = *body.Role
		}
	}
	if body.Password != nil && strings.TrimSpace(*body.Password) != "" {
		if len(*body.Password) < 6 {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "رمز عبور جدید باید حداقل ۶ کاراکتر باشد"})
		}
		hash, err := bcrypt.GenerateFromPassword([]byte(*body.Password), bcrypt.DefaultCost)
		if err == nil {
			user.PasswordHash = string(hash)
		}
	}

	if err := h.db.Save(&user).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ویرایش کاربر"})
	}
	return c.JSON(fiber.Map{"user": user, "message": "مشخصات کاربر بروزرسانی شد"})
}

// ==================== DRAFT APPROVAL QUEUE ====================

func (h *TeamHandler) ListDrafts(c *fiber.Ctx) error {
	var drafts []models.DraftApprovalItem
	err := h.db.
		Preload("Project").
		Order("CASE WHEN status = 'PENDING' THEN 0 ELSE 1 END, created_at DESC").
		Find(&drafts).Error
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در دریافت کارتابل پیش‌نویس‌ها"})
	}
	return c.JSON(fiber.Map{"drafts": drafts})
}

func (h *TeamHandler) ApproveDraft(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پیش‌نویس نامعتبر است"})
	}
	var item models.DraftApprovalItem
	if err := h.db.First(&item, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "آیتم یافت نشد"})
	}
	if item.Status != "PENDING" {
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": "این پیش‌نویس قبلاً بررسی شده است"})
	}
	now := time.Now()
	reviewer := middleware.GetUserUUID(c)
	item.Status = "APPROVED"
	item.ReviewedAt = &now
	item.ReviewedByUserID = reviewer

	err = h.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Save(&item).Error; err != nil {
			return err
		}
		if item.AssignmentID != nil {
			var a models.PartnerAssignment
			if err := tx.First(&a, "id = ?", *item.AssignmentID).Error; err == nil {
				a.Status = models.AssignApproved
				a.ApprovedAt = &now
				a.ArchChangedAlert = false
				a.QaChecked = true
				if err := tx.Save(&a).Error; err != nil {
					return err
				}
				if err := publishPartnerOutputToProject(tx, &a, reviewer); err != nil {
					return err
				}
			}
		}
		if item.ItemType == "DOCUMENT_VERSION" && item.DocumentID != nil {
			var doc models.DrawingDocument
			if err := tx.First(&doc, "id = ?", *item.DocumentID).Error; err == nil {
				if rawVis, ok := item.PayloadJSON["requested_vis"].(string); ok && rawVis != "" {
					doc.Visibility = models.DocumentVisibility(rawVis)
				} else if doc.Visibility == models.VisInternal {
					doc.Visibility = models.VisClient
				}
				if rawVer, ok := item.PayloadJSON["version_number"].(float64); ok && int(rawVer) > 0 {
					verNum := int(rawVer)
					var ver models.DrawingVersion
					if err := tx.Where("document_id = ? AND version_number = ?", doc.ID, verNum).First(&ver).Error; err == nil {
						doc.CurrentVersionID = &ver.ID
						if verNum > 1 {
							doc.RevisionCount = doc.RevisionCount + 1
						}
					}
				}
				doc.Status = models.DocPendingReview
				if err := tx.Save(&doc).Error; err != nil {
					return err
				}
			}
		}
		if item.ItemType == "PROJECT_CREATE" {
			rawBytes, _ := json.Marshal(item.PayloadJSON)
			var req CreateProjectRequest
			if err := json.Unmarshal(rawBytes, &req); err != nil {
				return err
			}
			ph := NewProjectHandler(tx, h.sms)
			created, err := ph.createProjectInTx(tx, req, reviewer, middleware.GetRealIP(c))
			if err != nil {
				return err
			}
			item.ProjectID = &created.ID
			if err := tx.Save(&item).Error; err != nil {
				return err
			}
		}
		if item.ItemType == "STEP_UPDATE" && item.StepID != nil && item.ProjectID != nil {
			var step models.ProjectStep
			if err := tx.First(&step, "id = ? AND project_id = ?", *item.StepID, *item.ProjectID).Error; err == nil {
				if rawSt, ok := item.PayloadJSON["requested_status"].(string); ok && rawSt != "" {
					step.Status = models.StepStatus(rawSt)
					if step.Status == models.StepStatusCompleted {
						step.CompletedAt = &now
					}
				}
				if rawNote, ok := item.PayloadJSON["note"].(string); ok {
					step.Note = rawNote
				}
				if err := tx.Save(&step).Error; err != nil {
					return err
				}
				if err := recalculateProject(tx, *item.ProjectID); err != nil {
					return err
				}
			}
		}
		return nil
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در تایید پیش‌نویس"})
	}
	return c.JSON(fiber.Map{"message": "پیش‌نویس تایید و در لابی کارفرما منتشر شد", "draft": item})
}

func (h *TeamHandler) RejectDraft(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پیش‌نویس نامعتبر است"})
	}
	var body struct {
		Note string `json:"note"`
	}
	_ = c.BodyParser(&body)

	var item models.DraftApprovalItem
	if err := h.db.First(&item, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "آیتم یافت نشد"})
	}
	if item.Status != "PENDING" {
		return c.Status(fiber.StatusConflict).JSON(fiber.Map{"error": "این پیش‌نویس قبلاً بررسی شده است"})
	}
	now := time.Now()
	item.Status = "REJECTED"
	item.ReviewerNote = strings.TrimSpace(body.Note)
	item.ReviewedAt = &now
	item.ReviewedByUserID = middleware.GetUserUUID(c)

	err = h.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Save(&item).Error; err != nil {
			return err
		}
		if item.AssignmentID != nil {
			if err := tx.Model(&models.PartnerAssignment{}).Where("id = ?", *item.AssignmentID).Updates(map[string]any{
				"status":       models.AssignRevisionRequested,
				"manager_note": item.ReviewerNote,
				"approved_at":  nil,
			}).Error; err != nil {
				return err
			}
		}
		if item.ItemType == "DOCUMENT_VERSION" && item.DocumentID != nil {
			if rawVer, ok := item.PayloadJSON["version_number"].(float64); ok && int(rawVer) > 0 {
				_ = tx.Model(&models.DrawingVersion{}).
					Where("document_id = ? AND version_number = ?", *item.DocumentID, int(rawVer)).
					Updates(map[string]any{"status": models.VerRejected, "review_note": item.ReviewerNote, "reviewed_at": now}).Error
			}
		}
		return nil
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در رد پیش‌نویس"})
	}
	return c.JSON(fiber.Map{"message": "پیش‌نویس برای اصلاح برگشت داده شد", "draft": item})
}
