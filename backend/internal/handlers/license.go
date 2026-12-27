package handlers

import (
	"bytes"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/license"
	"github.com/daftar-fani/backend/internal/middleware"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type LicenseHandler struct {
	db        *gorm.DB
	cfg       *config.Config
	validator *license.Validator
}

func NewLicenseHandler(db *gorm.DB, cfg *config.Config, validator *license.Validator) *LicenseHandler {
	return &LicenseHandler{db: db, cfg: cfg, validator: validator}
}

func (h *LicenseHandler) Status(c *fiber.Ctx) error {
	if h.validator != nil {
		reqHost, fwdHost, trusted := middleware.ExtractVerifiedHost(c, h.cfg)
		res, err := h.validator.Validate(reqHost, fwdHost, trusted)
		if err == nil && res != nil {
			var exp *time.Time
			lid := "DEV-BYPASS"
			plan := "PRO"
			if res.Payload != nil {
				t := time.Unix(res.Payload.EXP, 0)
				exp = &t
				lid = res.Payload.LID
				if res.Payload.Plan != "" {
					plan = res.Payload.Plan
				}
			}
			return c.JSON(license.StatusInfo{
				Valid:          true,
				Mode:           res.Mode,
				Status:         "ACTIVE",
				Plan:           plan,
				LicenseKey:     lid,
				ExpiresAt:      exp,
				OfflineGraceOK: res.OfflineGraceOK,
			})
		}
		if err != nil {
			return c.JSON(license.StatusInfo{
				Valid:  false,
				Mode:   "OFFLINE",
				Status: err.Error(),
			})
		}
	}
	return c.JSON(license.CheckStatus(h.db, h.cfg))
}

func (h *LicenseHandler) Activate(c *fiber.Ctx) error {
	var body struct {
		LicenseKey string `json:"license_key"`
		Token      string `json:"token"`
		Domain     string `json:"domain"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "درخواست نامعتبر است"})
	}
	token := strings.TrimSpace(body.Token)
	key := strings.TrimSpace(body.LicenseKey)
	if token == "" && strings.Contains(key, ".") {
		token = key
	}

	// If central license server is configured and a raw license_key was provided, exchange it for an Ed25519 token
	if token == "" && key != "" && h.cfg.LicenseServerURL != "" {
		domain := strings.TrimSpace(body.Domain)
		if domain == "" {
			domain = h.cfg.AllowedDomain
		}
		reqBody, _ := json.Marshal(map[string]string{"license_key": key, "domain": domain})
		client := &http.Client{Timeout: 12 * time.Second}
		resp, err := client.Post(h.cfg.LicenseServerURL+"/v1/license/activate", "application/json", bytes.NewReader(reqBody))
		if err != nil {
			return c.Status(fiber.StatusBadGateway).JSON(fiber.Map{"error": "عدم اتصال به سرور مرکزی لایسنس"})
		}
		defer resp.Body.Close()
		var res struct {
			Token string `json:"token"`
			Error string `json:"error"`
		}
		_ = json.NewDecoder(resp.Body).Decode(&res)
		if resp.StatusCode != http.StatusOK || res.Token == "" {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "فعال‌سازی توسط سرور لایسنس رد شد: " + res.Error})
		}
		token = res.Token
	}

	if token != "" && h.validator != nil {
		payload, err := h.validator.SaveVerifiedToken(token)
		if err != nil {
			_ = h.db.Create(&models.AuditLog{
				UserID:     middleware.GetUserUUID(c),
				IP:         middleware.GetRealIP(c),
				Action:     "LICENSE_ACTIVATE_FAILED",
				EntityType: "license_state",
				EntityID:   license.PrimaryStateID,
				MetaJSON:   models.JSONB{"error": err.Error()},
			}).Error
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error()})
		}
		exp := time.Unix(payload.EXP, 0)
		return c.JSON(fiber.Map{
			"message": "لایسنس Ed25519 با موفقیت فعال شد",
			"status": license.StatusInfo{
				Valid:          true,
				Mode:           "ONLINE",
				Status:         "ACTIVE",
				Plan:           payload.Plan,
				LicenseKey:     payload.LID,
				ExpiresAt:      &exp,
				OfflineGraceOK: true,
			},
		})
	}

	if !h.cfg.LicenseBypass {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "توکن امضاشده Ed25519 الزامی است"})
	}

	return c.JSON(fiber.Map{
		"message": "حالت توسعه فعال است",
		"status":  license.CheckStatus(h.db, h.cfg),
	})
}

func (h *LicenseHandler) SaveTourStatus(c *fiber.Ctx) error {
	var body struct {
		Completed   bool   `json:"completed"`
		TourVersion string `json:"tour_version"`
	}
	_ = c.BodyParser(&body)
	if body.TourVersion == "" {
		body.TourVersion = "1.0"
	}

	_ = h.db.Save(&models.Setting{
		Key:   "onboarding.tour_completed",
		Value: models.JSONB{"value": body.Completed},
	}).Error
	_ = h.db.Save(&models.Setting{
		Key:   "onboarding.tour_version",
		Value: models.JSONB{"value": body.TourVersion},
	}).Error

	return c.JSON(fiber.Map{"ok": true, "completed": body.Completed, "tour_version": body.TourVersion})
}
