package license

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/models"
	"gorm.io/gorm"
)

const OfflineGraceDays = 14

type StatusInfo struct {
	Valid          bool       `json:"valid"`
	Mode           string     `json:"mode"` // DEV_BYPASS | ONLINE | OFFLINE
	Status         string     `json:"status"`
	Plan           string     `json:"plan"`
	LicenseKey     string     `json:"license_key"`
	ExpiresAt      *time.Time `json:"expires_at"`
	OfflineGraceOK bool       `json:"offline_grace_ok"`
}

// VerifyOfflineKey validates a signed offline key formatted as PLAN-PAYLOAD-HMAC8.
func VerifyOfflineKey(key, secret string) bool {
	if key == "" || secret == "" {
		return false
	}
	parts := strings.Split(strings.TrimSpace(key), "-")
	if len(parts) < 3 {
		return false
	}
	sig := strings.ToLower(parts[len(parts)-1])
	payload := strings.Join(parts[:len(parts)-1], "-")

	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(payload))
	expected := hex.EncodeToString(mac.Sum(nil))[:8]
	return hmac.Equal([]byte(sig), []byte(expected))
}

func CheckStatus(db *gorm.DB, cfg *config.Config) StatusInfo {
	if cfg.LicenseBypass {
		return StatusInfo{
			Valid:          true,
			Mode:           "DEV_BYPASS",
			Status:         "ACTIVE",
			Plan:           "PRO_DEV",
			LicenseKey:     "DEV-BYPASS",
			OfflineGraceOK: true,
		}
	}

	var lic models.License
	if err := db.Order("updated_at DESC").First(&lic).Error; err != nil {
		return StatusInfo{Valid: false, Mode: "OFFLINE", Status: "MISSING"}
	}

	if lic.IsDevMode && cfg.AppEnv != "production" {
		return StatusInfo{
			Valid:          true,
			Mode:           "DEV_BYPASS",
			Status:         "ACTIVE",
			Plan:           lic.Plan,
			LicenseKey:     lic.LicenseKey,
			ExpiresAt:      lic.ExpiresAt,
			OfflineGraceOK: true,
		}
	}

	now := time.Now()
	if lic.ExpiresAt != nil && now.After(*lic.ExpiresAt) {
		return StatusInfo{
			Valid:      false,
			Mode:       "OFFLINE",
			Status:     "EXPIRED",
			Plan:       lic.Plan,
			LicenseKey: lic.LicenseKey,
			ExpiresAt:  lic.ExpiresAt,
		}
	}

	graceOK := now.Sub(lic.UpdatedAt) <= OfflineGraceDays*24*time.Hour
	mode := "OFFLINE"
	if cfg.LicenseServerURL != "" {
		mode = "ONLINE"
	}

	return StatusInfo{
		Valid:          lic.Status == "ACTIVE" || (graceOK && lic.Status == "DEV_BYPASS"),
		Mode:           mode,
		Status:         lic.Status,
		Plan:           lic.Plan,
		LicenseKey:     lic.LicenseKey,
		ExpiresAt:      lic.ExpiresAt,
		OfflineGraceOK: graceOK,
	}
}
