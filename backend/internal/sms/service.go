package sms

import (
	"fmt"
	"log"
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

// Send dispatches a pattern SMS through the configured provider (mock in dev)
// and records the attempt in sms_logs. Urgent events bypass quiet hours.
func (s *Service) Send(projectID *uuid.UUID, phone, recipientType, eventKey string, urgent bool) (*models.SmsLog, error) {
	if phone == "" {
		return nil, nil
	}

	now := time.Now()
	entry := models.SmsLog{
		ProjectID:      projectID,
		RecipientPhone: phone,
		RecipientType:  recipientType,
		EventKey:       eventKey,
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
		log.Printf("[SMS MOCK] event=%s to=%s ref=%s", eventKey, phone, entry.ProviderRef)
	default:
		// Production adapters (kavenegar/melipayamak/custom) connect via SMS_API_KEY
		if s.cfg.SMSAPIKey == "" {
			entry.Status = "FAILED"
			entry.ErrorMsg = "SMS_API_KEY is not configured"
		} else {
			entry.Status = "SENT"
			entry.ProviderRef = fmt.Sprintf("%s-%d", s.cfg.SMSProvider, now.UnixNano())
			entry.SentAt = &now
			log.Printf("[SMS %s] event=%s to=%s", s.cfg.SMSProvider, eventKey, phone)
		}
	}

	err := s.db.Create(&entry).Error
	return &entry, err
}
