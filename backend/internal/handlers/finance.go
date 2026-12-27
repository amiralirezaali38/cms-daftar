package handlers

import (
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/models"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type FinanceHandler struct {
	db *gorm.DB
}

func NewFinanceHandler(db *gorm.DB) *FinanceHandler {
	return &FinanceHandler{db: db}
}

func buildFinanceSummary(db *gorm.DB, projectID uuid.UUID) fiber.Map {
	var contract models.ProjectContract
	hasContract := db.Where("project_id = ?", projectID).First(&contract).Error == nil

	var payments []models.ProjectPayment
	_ = db.Where("project_id = ?", projectID).Order("due_date ASC NULLS LAST, created_at ASC").Find(&payments).Error

	var totalPaid int64
	var totalPending int64
	var totalExpenses int64
	for _, p := range payments {
		if strings.ToUpper(p.EntryType) == "EXPENSE" {
			if p.Status == "PAID" {
				totalExpenses += p.Amount
			}
			continue
		}
		if p.Status == "PAID" {
			totalPaid += p.Amount
		} else {
			totalPending += p.Amount
		}
	}
	netProfit := totalPaid - totalExpenses
	currency := strings.TrimSpace(contract.Currency)
	if currency == "" {
		currency = "تومان"
	}
	remaining := int64(0)
	overpaid := int64(0)
	if hasContract {
		if contract.TotalAmount >= totalPaid {
			remaining = contract.TotalAmount - totalPaid
		} else {
			overpaid = totalPaid - contract.TotalAmount
		}
	}

	var contractResp any
	if hasContract {
		contractResp = contract
	}
	return fiber.Map{
		"contract":       contractResp,
		"has_contract":   hasContract,
		"payments":       payments,
		"total_amount":   contract.TotalAmount,
		"total_paid":     totalPaid,
		"total_pending":  totalPending,
		"total_expenses": totalExpenses,
		"net_profit":     netProfit,
		"remaining":      remaining,
		"overpaid":       overpaid,
		"currency":       currency,
	}
}

func (h *FinanceHandler) GetByProject(c *fiber.Ctx) error {
	projectID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}
	return c.JSON(buildFinanceSummary(h.db, projectID))
}

func (h *FinanceHandler) UpsertContract(c *fiber.Ctx) error {
	projectID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}
	var body struct {
		TotalAmount int64  `json:"total_amount"`
		Currency    string `json:"currency"`
		SignedAt    string `json:"signed_at"`
		Notes       string `json:"notes"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فرمت اطلاعات نامعتبر است"})
	}
	if body.TotalAmount < 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "مبلغ کل قرارداد نمی‌تواند منفی باشد"})
	}
	if body.Currency == "" {
		body.Currency = "تومان"
	}

	var contract models.ProjectContract
	err = h.db.Where("project_id = ?", projectID).First(&contract).Error
	if err != nil {
		contract = models.ProjectContract{ProjectID: projectID}
	}
	contract.TotalAmount = body.TotalAmount
	contract.Currency = strings.TrimSpace(body.Currency)
	contract.Notes = strings.TrimSpace(body.Notes)
	if parsed, err := time.Parse("2006-01-02", strings.TrimSpace(body.SignedAt)); err == nil {
		contract.SignedAt = &parsed
	}

	if err := h.db.Save(&contract).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ذخیره قرارداد"})
	}
	return c.JSON(buildFinanceSummary(h.db, projectID))
}

func (h *FinanceHandler) CreatePayment(c *fiber.Ctx) error {
	projectID, err := uuid.Parse(c.Params("id"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}
	var body struct {
		Title       string `json:"title"`
		Amount      int64  `json:"amount"`
		EntryType   string `json:"entry_type"`
		DueDate     string `json:"due_date"`
		Status      string `json:"status"`
		ReceiptNote string `json:"receipt_note"`
	}
	if err := c.BodyParser(&body); err != nil || strings.TrimSpace(body.Title) == "" || body.Amount <= 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "عنوان و مبلغ قسط الزامی است"})
	}

	entryType := strings.ToUpper(strings.TrimSpace(body.EntryType))
	if entryType != "EXPENSE" {
		entryType = "INCOME"
	}
	status := strings.ToUpper(strings.TrimSpace(body.Status))
	if status != "PAID" && status != "OVERDUE" {
		status = "PENDING"
	}
	var due *time.Time
	if parsed, err := time.Parse("2006-01-02", strings.TrimSpace(body.DueDate)); err == nil {
		due = &parsed
	}
	var paidAt *time.Time
	if status == "PAID" {
		now := time.Now()
		paidAt = &now
	}

	pay := models.ProjectPayment{
		ProjectID:   projectID,
		Title:       strings.TrimSpace(body.Title),
		Amount:      body.Amount,
		EntryType:   entryType,
		DueDate:     due,
		PaidAt:      paidAt,
		Status:      status,
		ReceiptNote: strings.TrimSpace(body.ReceiptNote),
	}
	if err := h.db.Create(&pay).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ثبت قسط"})
	}
	return c.Status(fiber.StatusCreated).JSON(buildFinanceSummary(h.db, projectID))
}

func (h *FinanceHandler) UpdatePayment(c *fiber.Ctx) error {
	payID, err := uuid.Parse(c.Params("paymentId"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه قسط نامعتبر است"})
	}
	var pay models.ProjectPayment
	if err := h.db.First(&pay, "id = ?", payID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "قسط یافت نشد"})
	}
	var body struct {
		Status      *string `json:"status"`
		ReceiptNote *string `json:"receipt_note"`
	}
	_ = c.BodyParser(&body)
	if body.Status != nil {
		st := strings.ToUpper(strings.TrimSpace(*body.Status))
		if st == "PAID" || st == "PENDING" || st == "OVERDUE" {
			pay.Status = st
			if st == "PAID" {
				now := time.Now()
				pay.PaidAt = &now
			} else {
				pay.PaidAt = nil
			}
		}
	}
	if body.ReceiptNote != nil {
		pay.ReceiptNote = strings.TrimSpace(*body.ReceiptNote)
	}
	_ = h.db.Save(&pay).Error
	return c.JSON(buildFinanceSummary(h.db, pay.ProjectID))
}

func (h *FinanceHandler) DeletePayment(c *fiber.Ctx) error {
	payID, err := uuid.Parse(c.Params("paymentId"))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه قسط نامعتبر است"})
	}
	var pay models.ProjectPayment
	if err := h.db.First(&pay, "id = ?", payID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "قسط یافت نشد"})
	}
	_ = h.db.Delete(&pay).Error
	return c.JSON(buildFinanceSummary(h.db, pay.ProjectID))
}
