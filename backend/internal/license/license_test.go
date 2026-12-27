package license

import (
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/models"
)

type memoryStateStore struct {
	state  *models.LicenseState
	audits []string
}

func (m *memoryStateStore) LoadState() (*models.LicenseState, error) {
	if m.state == nil {
		return nil, errors.New("not found")
	}
	cp := *m.state
	return &cp, nil
}

func (m *memoryStateStore) SaveState(st *models.LicenseState) error {
	cp := *st
	m.state = &cp
	return nil
}

func (m *memoryStateStore) LogAudit(action string, _ models.JSONB) {
	m.audits = append(m.audits, action)
}

func setupTestValidator(t *testing.T, baseNow time.Time, payload LicensePayload) (*Validator, *memoryStateStore, string, string) {
	t.Helper()
	pub, priv, err := GenerateKeyPair()
	if err != nil {
		t.Fatalf("GenerateKeyPair failed: %v", err)
	}
	token, err := SignToken(payload, priv)
	if err != nil {
		t.Fatalf("SignToken failed: %v", err)
	}
	cfg := &config.Config{
		AppEnv:                 "production",
		LicenseBypass:          false,
		LicensePublicKey:       pub,
		LicenseIntegritySecret: "test-integrity-secret",
		AllowedDomain:          "office.example.com",
		TrustedProxy:           true,
	}
	store := &memoryStateStore{}
	v := NewValidator(store, cfg)
	v.SetNowFunc(func() time.Time { return baseNow })

	if _, err := v.SaveVerifiedToken(token); err != nil {
		t.Fatalf("SaveVerifiedToken failed: %v", err)
	}
	return v, store, pub, priv
}

// 1. Valid Ed25519 license + matching domain -> PASS
func TestValidLicenseAndDomain(t *testing.T) {
	now := time.Unix(1760000000, 0)
	v, _, _, _ := setupTestValidator(t, now, LicensePayload{
		LID:    "lic-001",
		Domain: "office.example.com",
		Plan:   "PRO",
		IAT:    now.Add(-24 * time.Hour).Unix(),
		EXP:    now.Add(30 * 24 * time.Hour).Unix(),
		LV:     now.Add(-2 * time.Hour).Unix(),
	})

	res, err := v.Validate("office.example.com", "", false)
	if err != nil || res == nil || !res.Valid {
		t.Fatalf("expected valid license, got res=%+v err=%v", res, err)
	}
}

// 2. Expired license -> REJECT
func TestExpiredLicenseRejected(t *testing.T) {
	now := time.Unix(1760000000, 0)
	v, _, _, _ := setupTestValidator(t, now, LicensePayload{
		LID:    "lic-002",
		Domain: "office.example.com",
		IAT:    now.Add(-60 * 24 * time.Hour).Unix(),
		EXP:    now.Add(-1 * time.Hour).Unix(), // expired 1 hour ago
		LV:     now.Add(-2 * time.Hour).Unix(),
	})

	_, err := v.Validate("office.example.com", "", false)
	if !errors.Is(err, ErrExpired) {
		t.Fatalf("expected ErrExpired, got %v", err)
	}
}

// 3. Unauthorized domain OR spoofed Host / X-Forwarded-Host header -> REJECT
func TestUnauthorizedDomainAndSpoofedHostRejected(t *testing.T) {
	now := time.Unix(1760000000, 0)
	v, _, _, _ := setupTestValidator(t, now, LicensePayload{
		LID:    "lic-003",
		Domain: "office.example.com",
		IAT:    now.Add(-24 * time.Hour).Unix(),
		EXP:    now.Add(30 * 24 * time.Hour).Unix(),
		LV:     now.Unix(),
	})

	// Case A: Wrong Host header
	if _, err := v.Validate("evil.attacker.com", "", false); !errors.Is(err, ErrDomainMismatch) {
		t.Fatalf("expected ErrDomainMismatch for wrong host, got %v", err)
	}

	// Case B: Spoofed X-Forwarded-Host from an UNTRUSTED proxy (fromTrustedProxy=false)
	if _, err := v.Validate("evil.attacker.com", "office.example.com", false); !errors.Is(err, ErrDomainMismatch) {
		t.Fatalf("expected ErrDomainMismatch for untrusted X-Forwarded-Host spoof, got %v", err)
	}

	// Case C: Legitimate X-Forwarded-Host from a TRUSTED reverse proxy (Nginx) -> PASS
	if res, err := v.Validate("127.0.0.1:8080", "office.example.com", true); err != nil || !res.Valid {
		t.Fatalf("expected valid license via trusted proxy, got res=%+v err=%v", res, err)
	}
}

// 4. Tampered signature -> REJECT
func TestTamperedSignatureRejected(t *testing.T) {
	now := time.Unix(1760000000, 0)
	v, store, pub, _ := setupTestValidator(t, now, LicensePayload{
		LID:    "lic-004",
		Domain: "office.example.com",
		IAT:    now.Unix(),
		EXP:    now.Add(30 * 24 * time.Hour).Unix(),
		LV:     now.Unix(),
	})

	// Flip characters in the signature part AND recompute DB integrity to isolate Ed25519 signature rejection
	parts := strings.Split(store.state.Token, ".")
	tamperedSig := "AAAA" + parts[1][4:]
	if tamperedSig == parts[1] {
		tamperedSig = "BBBB" + parts[1][4:]
	}
	store.state.Token = parts[0] + "." + tamperedSig
	store.state.IntegrityHash = ComputeStateIntegrity(store.state.Token, store.state.MaxSeenUnix, pub, "test-integrity-secret")

	if _, err := v.Validate("office.example.com", "", false); !errors.Is(err, ErrInvalidSignature) {
		t.Fatalf("expected ErrInvalidSignature, got %v", err)
	}
}

// 5. More than 7 days since last offline Heartbeat -> REJECT
func TestOfflineGraceExceededRejected(t *testing.T) {
	now := time.Unix(1760000000, 0)
	v, _, _, _ := setupTestValidator(t, now, LicensePayload{
		LID:    "lic-005",
		Domain: "office.example.com",
		IAT:    now.Add(-20 * 24 * time.Hour).Unix(),
		EXP:    now.Add(30 * 24 * time.Hour).Unix(),
		LV:     now.Add(-(7*24*time.Hour + 10*time.Minute)).Unix(), // 7d + 10m ago
	})

	if _, err := v.Validate("office.example.com", "", false); !errors.Is(err, ErrOfflineGraceExceeded) {
		t.Fatalf("expected ErrOfflineGraceExceeded, got %v", err)
	}
}

// 6. Server clock rolled back more than 5 minutes -> REJECT
func TestClockRollbackRejected(t *testing.T) {
	now := time.Unix(1760000000, 0)
	v, _, _, _ := setupTestValidator(t, now, LicensePayload{
		LID:    "lic-006",
		Domain: "office.example.com",
		IAT:    now.Add(-24 * time.Hour).Unix(),
		EXP:    now.Add(30 * 24 * time.Hour).Unix(),
		LV:     now.Unix(),
	})

	// First check at `now` succeeds and records max_seen_unix = now
	if _, err := v.Validate("office.example.com", "", false); err != nil {
		t.Fatalf("initial validate failed: %v", err)
	}

	// Within 5-minute tolerance (4m back) -> still allowed
	v.SetNowFunc(func() time.Time { return now.Add(-4 * time.Minute) })
	if _, err := v.Validate("office.example.com", "", false); err != nil {
		t.Fatalf("expected 4m skew to be tolerated, got %v", err)
	}

	// Rolled back 6 minutes (>5m tolerance) -> REJECT
	v.SetNowFunc(func() time.Time { return now.Add(-6 * time.Minute) })
	if _, err := v.Validate("office.example.com", "", false); !errors.Is(err, ErrClockRollback) {
		t.Fatalf("expected ErrClockRollback, got %v", err)
	}
}

// 7. Direct tampering of license_state record in database -> REJECT
func TestDatabaseStateTamperingRejected(t *testing.T) {
	now := time.Unix(1760000000, 0)
	v, store, _, _ := setupTestValidator(t, now, LicensePayload{
		LID:    "lic-007",
		Domain: "office.example.com",
		IAT:    now.Add(-24 * time.Hour).Unix(),
		EXP:    now.Add(30 * 24 * time.Hour).Unix(),
		LV:     now.Unix(),
	})

	// Attacker manually edits max_seen_unix directly in PostgreSQL to bypass clock rollback
	store.state.MaxSeenUnix = now.Add(-48 * time.Hour).Unix()

	if _, err := v.Validate("office.example.com", "", false); !errors.Is(err, ErrStateTampered) {
		t.Fatalf("expected ErrStateTampered on direct DB edit, got %v", err)
	}
}
