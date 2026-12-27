package license

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/models"
	"gorm.io/gorm"
)

const (
	OfflineGraceDuration   = 7 * 24 * time.Hour
	ClockRollbackTolerance = 5 * time.Minute
	HeartbeatInterval      = 6 * time.Hour
	PrimaryStateID         = "primary"
)

var (
	ErrMissingLicense       = errors.New("لایسنس سامانه فعال نشده است")
	ErrInvalidSignature     = errors.New("امضای دیجیتال لایسنس نامعتبر یا دستکاری شده است")
	ErrExpired              = errors.New("مدت اعتبار لایسنس به پایان رسیده است")
	ErrRevoked              = errors.New("لایسنس توسط سرور مرکزی ابطال شده است")
	ErrDomainMismatch       = errors.New("دامنه فعلی برای این لایسنس مجاز نیست")
	ErrOfflineGraceExceeded = errors.New("بیش از ۷ روز از آخرین اتصال به سرور لایسنس گذشته است")
	ErrClockRollback        = errors.New("تغییر غیرمجاز ساعت سیستم (بازگشت به عقب) تشخیص داده شد")
	ErrStateTampered        = errors.New("دستکاری مستقیم در جدول license_state دیتابیس تشخیص داده شد")
)

type StateStore interface {
	LoadState() (*models.LicenseState, error)
	SaveState(state *models.LicenseState) error
	LogAudit(action string, meta models.JSONB)
}

type GormStateStore struct {
	db *gorm.DB
}

func NewGormStateStore(db *gorm.DB) *GormStateStore {
	return &GormStateStore{db: db}
}

func (s *GormStateStore) LoadState() (*models.LicenseState, error) {
	var st models.LicenseState
	if err := s.db.First(&st, "id = ?", PrimaryStateID).Error; err != nil {
		return nil, err
	}
	return &st, nil
}

func (s *GormStateStore) SaveState(st *models.LicenseState) error {
	if st.ID == "" {
		st.ID = PrimaryStateID
	}
	st.UpdatedAt = time.Now()
	return s.db.Save(st).Error
}

func (s *GormStateStore) LogAudit(action string, meta models.JSONB) {
	_ = s.db.Create(&models.AuditLog{
		Action:     action,
		EntityType: "license_state",
		EntityID:   PrimaryStateID,
		MetaJSON:   meta,
	}).Error
}

type ValidationResult struct {
	Valid          bool            `json:"valid"`
	Mode           string          `json:"mode"` // DEV_BYPASS | ONLINE | OFFLINE
	Payload        *LicensePayload `json:"payload,omitempty"`
	OfflineGraceOK bool            `json:"offline_grace_ok"`
}

type Validator struct {
	store   StateStore
	cfg     *config.Config
	nowFunc func() time.Time
	http    *http.Client
}

func NewValidator(store StateStore, cfg *config.Config) *Validator {
	return &Validator{
		store:   store,
		cfg:     cfg,
		nowFunc: time.Now,
		http:    &http.Client{Timeout: 15 * time.Second},
	}
}

func (v *Validator) SetNowFunc(fn func() time.Time) {
	if fn != nil {
		v.nowFunc = fn
	}
}

func (v *Validator) effectivePublicKey() string {
	if strings.TrimSpace(EmbeddedPublicKey) != "" {
		return strings.TrimSpace(EmbeddedPublicKey)
	}
	if v.cfg != nil {
		return strings.TrimSpace(v.cfg.LicensePublicKey)
	}
	return ""
}

func (v *Validator) integritySecret() string {
	if v.cfg != nil && strings.TrimSpace(v.cfg.LicenseIntegritySecret) != "" {
		return v.cfg.LicenseIntegritySecret
	}
	if v.cfg != nil {
		return v.cfg.JWTSecret
	}
	return "default-integrity-secret"
}

func NormalizeHost(raw string) string {
	h := strings.ToLower(strings.TrimSpace(raw))
	if h == "" {
		return ""
	}
	// Strip comma-separated proxy list (take first)
	if idx := strings.Index(h, ","); idx != -1 {
		h = strings.TrimSpace(h[:idx])
	}
	// Strip scheme if accidentally passed
	h = strings.TrimPrefix(h, "https://")
	h = strings.TrimPrefix(h, "http://")
	if idx := strings.Index(h, "/"); idx != -1 {
		h = h[:idx]
	}
	// Strip port
	if host, _, err := net.SplitHostPort(h); err == nil {
		h = host
	}
	return strings.TrimSuffix(h, ".")
}

// Validate performs full Ed25519 signature, DB integrity, anti-clock-rollback,
// expiration, 7-day offline grace, and domain checks.
func (v *Validator) Validate(reqHost string, forwardedHost string, fromTrustedProxy bool) (*ValidationResult, error) {
	if v.cfg != nil && v.cfg.LicenseBypass && strings.ToLower(v.cfg.AppEnv) != "production" {
		return &ValidationResult{
			Valid:          true,
			Mode:           "DEV_BYPASS",
			OfflineGraceOK: true,
		}, nil
	}

	st, err := v.store.LoadState()
	if err != nil || st == nil || strings.TrimSpace(st.Token) == "" {
		return nil, ErrMissingLicense
	}

	pubKey := v.effectivePublicKey()
	if !VerifyStateIntegrity(st.Token, st.MaxSeenUnix, pubKey, v.integritySecret(), st.IntegrityHash) {
		v.store.LogAudit("LICENSE_TAMPER_DETECTED", models.JSONB{
			"reason":        "integrity_hash_mismatch",
			"max_seen_unix": st.MaxSeenUnix,
		})
		return nil, ErrStateTampered
	}

	payload, err := VerifyToken(st.Token, pubKey)
	if err != nil {
		v.store.LogAudit("LICENSE_INVALID_SIGNATURE", models.JSONB{"error": err.Error()})
		return nil, ErrInvalidSignature
	}

	if payload.Revoked {
		v.store.LogAudit("LICENSE_REVOKED", models.JSONB{"lid": payload.LID})
		return nil, ErrRevoked
	}

	nowUnix := v.nowFunc().Unix()

	// Anti-clock-rollback: reject if system clock moved backward more than 5 minutes
	if st.MaxSeenUnix > 0 && nowUnix+int64(ClockRollbackTolerance.Seconds()) < st.MaxSeenUnix {
		v.store.LogAudit("LICENSE_CLOCK_ROLLBACK", models.JSONB{
			"lid":           payload.LID,
			"now_unix":      nowUnix,
			"max_seen_unix": st.MaxSeenUnix,
		})
		return nil, ErrClockRollback
	}

	// Expiry check
	if payload.EXP > 0 && nowUnix > payload.EXP {
		return nil, ErrExpired
	}

	// Offline grace period (7 days from last_verified_at)
	if payload.LV <= 0 || nowUnix-payload.LV > int64(OfflineGraceDuration.Seconds()) {
		return nil, ErrOfflineGraceExceeded
	}

	// Strict Host / Domain check:
	// Only trust X-Forwarded-Host when TRUSTED_PROXY=true AND request actually came from a trusted proxy.
	effectiveHost := NormalizeHost(reqHost)
	if v.cfg != nil && v.cfg.TrustedProxy && fromTrustedProxy && strings.TrimSpace(forwardedHost) != "" {
		effectiveHost = NormalizeHost(forwardedHost)
	}
	// If ALLOWED_DOMAIN is pinned in server config, incoming host MUST also match it (prevents Host header spoofing)
	if v.cfg != nil && v.cfg.AllowedDomain != "" && effectiveHost != "" && effectiveHost != NormalizeHost(v.cfg.AllowedDomain) {
		v.store.LogAudit("LICENSE_HOST_SPOOF_ATTEMPT", models.JSONB{
			"lid":            payload.LID,
			"effective_host": effectiveHost,
			"allowed_domain": v.cfg.AllowedDomain,
		})
		return nil, ErrDomainMismatch
	}
	if effectiveHost == "" && v.cfg != nil && v.cfg.AllowedDomain != "" {
		effectiveHost = NormalizeHost(v.cfg.AllowedDomain)
	}

	expectedDomain := NormalizeHost(payload.Domain)
	if expectedDomain == "" || effectiveHost != expectedDomain {
		v.store.LogAudit("LICENSE_DOMAIN_MISMATCH", models.JSONB{
			"lid":             payload.LID,
			"effective_host":  effectiveHost,
			"licensed_domain": expectedDomain,
		})
		return nil, ErrDomainMismatch
	}

	// Monotonic advance of max_seen_unix + refreshed integrity hash
	if nowUnix > st.MaxSeenUnix {
		st.MaxSeenUnix = nowUnix
		st.IntegrityHash = ComputeStateIntegrity(st.Token, st.MaxSeenUnix, pubKey, v.integritySecret())
		_ = v.store.SaveState(st)
	}

	mode := "OFFLINE"
	if v.cfg != nil && v.cfg.LicenseServerURL != "" {
		mode = "ONLINE"
	}
	return &ValidationResult{
		Valid:          true,
		Mode:           mode,
		Payload:        payload,
		OfflineGraceOK: true,
	}, nil
}

// SaveVerifiedToken verifies an Ed25519 token and persists it with a fresh integrity hash.
func (v *Validator) SaveVerifiedToken(token string) (*LicensePayload, error) {
	pubKey := v.effectivePublicKey()
	payload, err := VerifyToken(token, pubKey)
	if err != nil {
		return nil, ErrInvalidSignature
	}
	if payload.Revoked {
		return nil, ErrRevoked
	}
	nowUnix := v.nowFunc().Unix()
	maxSeen := nowUnix
	if prev, err := v.store.LoadState(); err == nil && prev != nil && prev.MaxSeenUnix > maxSeen {
		maxSeen = prev.MaxSeenUnix
	}
	if payload.LV > maxSeen {
		maxSeen = payload.LV
	}
	now := v.nowFunc()
	st := &models.LicenseState{
		ID:              PrimaryStateID,
		Token:           strings.TrimSpace(token),
		MaxSeenUnix:     maxSeen,
		IntegrityHash:   ComputeStateIntegrity(token, maxSeen, pubKey, v.integritySecret()),
		LastHeartbeatAt: &now,
		UpdatedAt:       now,
	}
	if err := v.store.SaveState(st); err != nil {
		return nil, err
	}
	return payload, nil
}

// RunHeartbeat contacts the central license server with a one-time challenge nonce
// and stores the freshly signed token with an updated last_verified_at (lv).
func (v *Validator) RunHeartbeat(ctx context.Context) error {
	if v.cfg == nil || v.cfg.LicenseServerURL == "" {
		return nil
	}
	st, err := v.store.LoadState()
	if err != nil || st == nil || st.Token == "" {
		return ErrMissingLicense
	}

	nonceBytes := make([]byte, 16)
	_, _ = rand.Read(nonceBytes)
	nonce := hex.EncodeToString(nonceBytes)

	body, _ := json.Marshal(map[string]string{
		"token":  st.Token,
		"nonce":  nonce,
		"domain": v.cfg.AllowedDomain,
	})
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, v.cfg.LicenseServerURL+"/v1/license/heartbeat", bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := v.http.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("heartbeat rejected with status %d", resp.StatusCode)
	}

	var res struct {
		Token string `json:"token"`
		Nonce string `json:"nonce"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&res); err != nil {
		return err
	}
	if res.Nonce != nonce {
		return errors.New("heartbeat nonce mismatch (possible replay)")
	}
	_, err = v.SaveVerifiedToken(res.Token)
	return err
}

// StartHeartbeatScheduler runs a background heartbeat every 6 hours when LICENSE_SERVER_URL is configured.
func (v *Validator) StartHeartbeatScheduler(ctx context.Context) {
	if v.cfg == nil || v.cfg.LicenseServerURL == "" {
		return
	}
	go func() {
		ticker := time.NewTicker(HeartbeatInterval)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				if err := v.RunHeartbeat(ctx); err != nil {
					log.Printf("[license] heartbeat warning: %v", err)
				}
			}
		}
	}()
}
