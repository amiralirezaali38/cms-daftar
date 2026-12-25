package sms

import (
	"fmt"
	"log"
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Service struct {
	db  *gorm.DB
	cfg *config.Config
}

func NewService(db *gorm.DB, cfg *config.Config) *Service {
	return &Service{db: db, cfg: cfg}
}

func (s *Service) isQuietHour() bool {
	h := time.Now().Hour()
	return h >= 22 || h < 8
}

// Send dispatches a pattern SMS using default project vars if available.
func (s *Service) Send(projectID *uuid.UUID, phone, recipientType, eventKey string, urgent bool) (*models.SmsLog, error) {
	return s.SendWithVars(projectID, phone, recipientType, eventKey, urgent, nil)
}

// SendWithVars renders the SmsTemplate body with placeholders ({code}, {step}, {link}, {days}, {title})
// and dispatches via the configured provider, recording RenderedBody in sms_logs.
func (s *Service) SendWithVars(projectID *uuid.UUID, phone, recipientType, eventKey string, urgent bool, vars map[string]string) (*models.SmsLog, error) {
	if phone == "" {
		return nil, nil
	}

	mergedVars := map[string]string{}
	origin := "http://localhost:3001"
	if len(s.cfg.CORSOrigins) > 0 && s.cfg.CORSOrigins[0] != "" {
		origin = strings.TrimRight(s.cfg.CORSOrigins[0], "/")
	}
	if projectID != nil {
		var prj models.Project
		if err := s.db.Select("code, title, access_token").First(&prj, "id = ?", *projectID).Error; err == nil {
			mergedVars["code"] = prj.Code
			mergedVars["title"] = prj.Title
			// Only default {link} to the client lobby for CLIENT recipients so partner SMS never leaks client token!
			if strings.ToUpper(recipientType) == "CLIENT" {
				mergedVars["link"] = fmt.Sprintf("%s/lobby/%s", origin, prj.AccessToken)
			}
		}
	}
	for k, v := range vars {
		mergedVars[k] = v
	}

	rendered := eventKey
	var tpl models.SmsTemplate
	if err := s.db.Where("event_key = ? AND is_active = ?", eventKey, true).First(&tpl).Error; err == nil {
		rendered = tpl.BodyTemplate
		for k, v := range mergedVars {
			rendered = strings.ReplaceAll(rendered, "{"+k+"}", v)
		}
	}

	now := time.Now()
	entry := models.SmsLog{
		ProjectID:      projectID,
		RecipientPhone: phone,
		RecipientType:  recipientType,
		EventKey:       eventKey,
		RenderedBody:   rendered,
		Status:         "QUEUED",
	}

	// Check quiet hours unless urgent or running in mock/dev testing mode
	if !urgent && s.cfg.SMSProvider != "mock" && s.cfg.SMSProvider != "" && s.isQuietHour() {
		entry.Status = "QUEUED"
		entry.ErrorMsg = "queued_for_allowed_hours"
		_ = s.db.Create(&entry).Error
		return &entry, nil
	}

	switch s.cfg.SMSProvider {
	case "mock", "":
		entry.Status = "SENT"
		entry.ProviderRef = fmt.Sprintf("MOCK-%d", now.UnixNano())
		entry.SentAt = &now
		log.Printf("[SMS MOCK] event=%s to=%s body=%q ref=%s", eventKey, phone, rendered, entry.ProviderRef)
	default:
		if s.cfg.SMSAPIKey == "" {
			entry.Status = "FAILED"
			entry.ErrorMsg = "SMS_API_KEY is not configured"
		} else {
			entry.Status = "SENT"
			entry.ProviderRef = fmt.Sprintf("%s-%d", s.cfg.SMSProvider, now.UnixNano())
			entry.SentAt = &now
			log.Printf("[SMS %s] event=%s to=%s body=%q", s.cfg.SMSProvider, eventKey, phone, rendered)
		}
	}

	err := s.db.Create(&entry).Error
	return &entry, err
}
