package handlers

import (
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/middleware"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/gofiber/fiber/v2"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

type SetupHandler struct {
	db  *gorm.DB
	cfg *config.Config
}

func NewSetupHandler(db *gorm.DB, cfg *config.Config) *SetupHandler {
	return &SetupHandler{db: db, cfg: cfg}
}

func (h *SetupHandler) Status(c *fiber.Ctx) error {
	var setting models.Setting
	err := h.db.Where("key = ?", "is_initialized").First(&setting).Error
	initialized := false
	if err == nil {
		if v, ok := setting.Value["value"].(bool); ok {
			initialized = v
		}
	}

	return c.JSON(fiber.Map{
		"is_initialized": initialized,
		"license_bypass": h.cfg.LicenseBypass,
	})
}

type InitializeRequest struct {
	// Step 1: Office & Owner
	OfficeName    string `json:"office_name"`
	OwnerName     string `json:"owner_name"`
	LicenseNo     string `json:"license_no"`
	LogoURL       string `json:"logo_url"`
	Username      string `json:"username"`
	Password      string `json:"password"`
	Phone         string `json:"phone"`
	LicenseKey    string `json:"license_key"`
	LicenseDevUse bool   `json:"license_dev_bypass"`

	// Full Wizard Feature Flags & Settings
	Settings map[string]any `json:"settings"`
}

func (h *SetupHandler) Initialize(c *fiber.Ctx) error {
	var existing models.Setting
	if err := h.db.Where("key = ?", "is_initialized").First(&existing).Error; err == nil {
		if v, ok := existing.Value["value"].(bool); ok && v {
			return c.Status(fiber.StatusConflict).JSON(fiber.Map{
				"error": "سامانه قبلاً راه‌اندازی شده است",
			})
		}
	}

	var req InitializeRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "فرمت داده‌های ارسالی نامعتبر است",
		})
	}

	req.OfficeName = strings.TrimSpace(req.OfficeName)
	req.Username = strings.TrimSpace(req.Username)
	req.OwnerName = strings.TrimSpace(req.OwnerName)
	if req.OwnerName == "" {
		req.OwnerName = req.OfficeName
	}

	if req.OfficeName == "" || req.Username == "" || len(req.Password) < 6 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "نام دفتر فنی، نام کاربری و رمز عبور (حداقل ۶ کاراکتر) الزامی است",
		})
	}

	if !h.cfg.LicenseBypass && strings.TrimSpace(req.LicenseKey) == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "کلید لایسنس الزامی است",
		})
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "خطا در رمزنگاری رمز عبور",
		})
	}

	var createdUser models.User
	err = h.db.Transaction(func(tx *gorm.DB) error {
		createdUser = models.User{
			Name:         req.OwnerName,
			Username:     req.Username,
			Phone:        strings.TrimSpace(req.Phone),
			PasswordHash: string(hash),
			Role:         models.RoleOwner,
			LicenseNo:    strings.TrimSpace(req.LicenseNo),
		}
		if err := tx.Create(&createdUser).Error; err != nil {
			return err
		}

		licenseKey := strings.TrimSpace(req.LicenseKey)
		licenseStatus := "ACTIVE"
		if licenseKey == "" || h.cfg.LicenseBypass {
			if licenseKey == "" {
				licenseKey = "DEV-BYPASS-" + time.Now().Format("20060102150405")
			}
			licenseStatus = "DEV_BYPASS"
		}
		lic := models.License{
			LicenseKey: licenseKey,
			Status:     licenseStatus,
			Plan:       "PRO",
			IsDevMode:  h.cfg.LicenseBypass,
			MetaJSON: models.JSONB{
				"initialized_by": req.Username,
			},
		}
		if err := tx.Create(&lic).Error; err != nil {
			return err
		}

		// Merge default settings + wizard settings
		merged := DefaultSettingsMap()
		merged["office.name"] = req.OfficeName
		merged["office.license_no"] = strings.TrimSpace(req.LicenseNo)
		merged["office.logo_url"] = strings.TrimSpace(req.LogoURL)
		for k, v := range req.Settings {
			merged[k] = v
		}
		merged["is_initialized"] = true

		for k, v := range merged {
			s := models.Setting{
				Key:   k,
				Value: models.JSONB{"value": v},
			}
			if err := tx.Save(&s).Error; err != nil {
				return err
			}
		}

		audit := models.AuditLog{
			UserID:     &createdUser.ID,
			IP:         middleware.GetRealIP(c),
			Action:     "SYSTEM_INITIALIZED",
			EntityType: "system",
			EntityID:   createdUser.ID.String(),
			MetaJSON: models.JSONB{
				"office_name":    req.OfficeName,
				"license_status": licenseStatus,
			},
		}
		return tx.Create(&audit).Error
	})
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "خطا در ذخیره‌سازی اطلاعات راه‌اندازی",
		})
	}

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"message":        "سامانه با موفقیت راه‌اندازی شد",
		"is_initialized": true,
		"owner": fiber.Map{
			"id":       createdUser.ID,
			"name":     createdUser.Name,
			"username": createdUser.Username,
			"role":     createdUser.Role,
		},
	})
}

func DefaultSettingsMap() map[string]any {
	return map[string]any{
		"office.name":                       "دفتر فنی مهندسی",
		"office.license_no":                 "",
		"office.logo_url":                   "",
		"modules.pricing":                   true,
		"modules.templates":                 false,
		"modules.drafts":                    false,
		"modules.sms_panel":                 false,
		"modules.finance":                   false,
		"modules.portfolio":                 false,
		"modules.partners":                  false,
		"modules.team":                      false,
		"modules.digital_stamp":             false,
		"modules.pdf_report":                false,
		"modules.telegram":                  false,
		"modules.eitaa":                     false,
		"modules.whatsapp":                  false,
		"modules.pwa":                       true,
		"workflow.templates":                []string{"residential_5", "supervision"},
		"workflow.queue_mode":               "FIFO",
		"workflow.show_queue_to_client":     true,
		"workflow.conflict_calendar":        true,
		"team.mode":                         "SOLO",
		"revisions.allowed_formats":         []string{"DWG", "DXF", "PDF", "JPG", "PNG"},
		"revisions.max_free":                3,
		"revisions.require_reject_reason":   true,
		"revisions.pin_annotations":         true,
		"revisions.auto_watermark":          true,
		"revisions.guest_link_expire_hours": 72,
		"revisions.client_doc_upload":       true,
		"revisions.otp_verification":        false,
		"stamp.image_url":                   "",
		"stamp.default_position":            "bottom-left",
		"stamp.include_date_code":           true,
		"stamp.flatten_pdf":                 true,
		"pdf.sections":                      []string{"specs", "timeline", "approvals", "qr"},
		"sms.mode":                          "HYBRID",
		"sms.nudge_days":                    3,
		"lobby.finance_visibility":          "WARNING_ONLY",
		"onboarding.tour_completed":         false,
	}
}
