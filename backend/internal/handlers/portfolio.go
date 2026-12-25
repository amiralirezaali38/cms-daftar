package handlers

import (
	"io"
	"path/filepath"
	"strings"

	"github.com/daftar-fani/backend/internal/middleware"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/daftar-fani/backend/internal/storage"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type PortfolioHandler struct {
	db    *gorm.DB
	store storage.Provider
}

func NewPortfolioHandler(db *gorm.DB, store storage.Provider) *PortfolioHandler {
	return &PortfolioHandler{db: db, store: store}
}

func (h *PortfolioHandler) AdminUploadAsset(c *fiber.Ctx) error {
	fh, err := c.FormFile("file")
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فایلی ارسال نشده است"})
	}
	if fh.Size > 25*1024*1024 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "حجم فایل نباید بیش از ۲۵ مگابایت باشد"})
	}
	ext := strings.ToLower(filepath.Ext(fh.Filename))
	switch ext {
	case ".png", ".jpg", ".jpeg", ".webp", ".pdf":
	default:
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فقط عکس (PNG/JPG/WEBP) یا PDF مجاز است"})
	}
	f, err := fh.Open()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در خواندن فایل"})
	}
	defer f.Close()
	data, _ := io.ReadAll(f)
	mime := fh.Header.Get("Content-Type")
	if mime == "" {
		mime = "application/octet-stream"
	}
	res, err := h.store.Upload(c.Context(), "portfolio", fh.Filename, mime, data)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ذخیره فایل"})
	}
	return c.Status(fiber.StatusCreated).JSON(res)
}

// PublicPortfolio returns office profile + published showcase projects (only when modules.portfolio is ON).
func (h *PortfolioHandler) PublicPortfolio(c *fiber.Ctx) error {
	if !getSettingBool(h.db, "modules.portfolio", true) {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"enabled": false,
			"error":   "ویترین عمومی رزومه غیرفعال است",
		})
	}

	category := strings.ToUpper(strings.TrimSpace(c.Query("category")))
	q := strings.TrimSpace(c.Query("q"))

	query := h.db.Where("is_published = ?", true)
	if category != "" && category != "ALL" {
		query = query.Where("category = ?", category)
	}
	if q != "" {
		like := "%" + q + "%"
		query = query.Where("title ILIKE ? OR city_district ILIKE ? OR summary ILIKE ?", like, like, like)
	}

	var items []models.PortfolioProject
	_ = query.Order("is_featured DESC, sort_order ASC, created_at DESC").Find(&items).Error

	getString := func(key, fallback string) string {
		var s models.Setting
		if err := h.db.Where("key = ?", key).First(&s).Error; err == nil {
			if v, ok := s.Value["value"].(string); ok && v != "" {
				return v
			}
		}
		return fallback
	}

	return c.JSON(fiber.Map{
		"enabled": true,
		"office": fiber.Map{
			"name":       getString("office.name", "دفتر فنی و مهندسی"),
			"license_no": getString("office.license_no", ""),
			"logo_url":   getString("office.logo_url", ""),
		},
		"projects": items,
	})
}

func (h *PortfolioHandler) CreateConsultation(c *fiber.Ctx) error {
	if !getSettingBool(h.db, "modules.portfolio", true) {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "ویترین عمومی غیرفعال است"})
	}

	var body struct {
		FullName     string  `json:"full_name"`
		Phone        string  `json:"phone"`
		UsageType    string  `json:"usage_type"`
		AreaSqm      float64 `json:"area_sqm"`
		CityDistrict string  `json:"city_district"`
		Message      string  `json:"message"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فرمت اطلاعات نامعتبر است"})
	}
	body.FullName = strings.TrimSpace(body.FullName)
	body.Phone = strings.TrimSpace(body.Phone)
	if body.FullName == "" || body.Phone == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "نام و شماره تماس الزامی است"})
	}

	lead := models.ConsultationLead{
		FullName:     body.FullName,
		Phone:        body.Phone,
		UsageType:    strings.TrimSpace(body.UsageType),
		AreaSqm:      body.AreaSqm,
		CityDistrict: strings.TrimSpace(body.CityDistrict),
		Message:      strings.TrimSpace(body.Message),
		Status:       "NEW",
	}
	if err := h.db.Create(&lead).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت درخواست مشاوره"})
	}

	_ = h.db.Create(&models.AuditLog{
		IP:         middleware.GetRealIP(c),
		Action:     "PUBLIC_CONSULTATION_CREATED",
		EntityType: "consultation_lead",
		EntityID:   lead.ID.String(),
		MetaJSON:   models.JSONB{"phone": lead.Phone},
	}).Error

	return c.Status(fiber.StatusCreated).JSON(fiber.Map{
		"message": "درخواست مشاوره شما با موفقیت ثبت شد. به زودی با شما تماس می‌گیریم.",
		"lead":    lead,
	})
}

// ==================== ADMIN PORTFOLIO & LEADS ====================

func (h *PortfolioHandler) AdminList(c *fiber.Ctx) error {
	var items []models.PortfolioProject
	_ = h.db.Order("sort_order ASC, created_at DESC").Find(&items).Error
	return c.JSON(fiber.Map{"projects": items})
}

func (h *PortfolioHandler) AdminCreate(c *fiber.Ctx) error {
	var body models.PortfolioProject
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فرمت اطلاعات نامعتبر است"})
	}
	body.Title = strings.TrimSpace(body.Title)
	if body.Title == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "عنوان نمونه‌کار الزامی است"})
	}
	if body.Category == "" {
		body.Category = "RESIDENTIAL"
	}
	if err := h.db.Create(&body).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ذخیره نمونه‌کار"})
	}
	return c.Status(fiber.StatusCreated).JSON(fiber.Map{"project": body})
}

func (h *PortfolioHandler) AdminUpdate(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه نامعتبر است"})
	}
	var item models.PortfolioProject
	if err := h.db.First(&item, "id = ?", id).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "نمونه‌کار یافت نشد"})
	}
	var body models.PortfolioProject
	_ = c.BodyParser(&body)
	if strings.TrimSpace(body.Title) != "" {
		item.Title = strings.TrimSpace(body.Title)
	}
	if body.Category != "" {
		item.Category = body.Category
	}
	item.AreaSqm = body.AreaSqm
	item.Floors = body.Floors
	item.CityDistrict = body.CityDistrict
	item.YearLabel = body.YearLabel
	item.Summary = body.Summary
	item.IsFeatured = body.IsFeatured
	item.IsPublished = body.IsPublished
	item.SortOrder = body.SortOrder

	if err := h.db.Save(&item).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ویرایش نمونه‌کار"})
	}
	return c.JSON(fiber.Map{"project": item})
}

func (h *PortfolioHandler) AdminDelete(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه نامعتبر است"})
	}
	_ = h.db.Delete(&models.PortfolioProject{}, "id = ?", id).Error
	return c.JSON(fiber.Map{"message": "نمونه‌کار حذف شد"})
}

func (h *PortfolioHandler) AdminListLeads(c *fiber.Ctx) error {
	var leads []models.ConsultationLead
	_ = h.db.Order("created_at DESC").Find(&leads).Error
	return c.JSON(fiber.Map{"leads": leads})
}

func (h *PortfolioHandler) AdminUpdateLeadStatus(c *fiber.Ctx) error {
	id, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه نامعتبر است"})
	}
	var body struct {
		Status string `json:"status"`
	}
	_ = c.BodyParser(&body)
	st := strings.ToUpper(strings.TrimSpace(body.Status))
	switch st {
	case "NEW", "CONTACTED", "CONVERTED", "CLOSED":
	default:
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "وضعیت نامعتبر است"})
	}
	_ = h.db.Model(&models.ConsultationLead{}).Where("id = ?", id).Update("status", st).Error
	return c.JSON(fiber.Map{"message": "وضعیت بروزرسانی شد", "status": st})
}
