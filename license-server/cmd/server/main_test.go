package main

import (
	"bytes"
	"crypto/ed25519"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestCentralLicenseServerLifecycleAndAntiReplay(t *testing.T) {
	_, priv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatalf("keygen failed: %v", err)
	}
	privB64 := base64.RawURLEncoding.EncodeToString(priv)
	srv, err := NewLicenseServer(privB64, "super-admin-secret")
	if err != nil {
		t.Fatalf("NewLicenseServer failed: %v", err)
	}
	h := srv.Handler()

	// 1. Issue license
	issueBody, _ := json.Marshal(map[string]any{
		"lid":         "lic-central-1",
		"license_key": "KEY-2026-XYZ",
		"domain":      "client.example.com",
		"plan":        "ENTERPRISE",
		"valid_days":  365,
	})
	req := httptest.NewRequest(http.MethodPost, "/v1/license/issue", bytes.NewReader(issueBody))
	req.Header.Set("X-Admin-Key", "super-admin-secret")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201 issue, got %d: %s", rec.Code, rec.Body.String())
	}

	// 2. Activate license
	actBody, _ := json.Marshal(map[string]string{
		"license_key": "KEY-2026-XYZ",
		"domain":      "client.example.com",
	})
	req = httptest.NewRequest(http.MethodPost, "/v1/license/activate", bytes.NewReader(actBody))
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 activate, got %d: %s", rec.Code, rec.Body.String())
	}
	var actRes struct {
		Token string `json:"token"`
	}
	_ = json.Unmarshal(rec.Body.Bytes(), &actRes)
	if actRes.Token == "" {
		t.Fatalf("expected signed token")
	}

	// 3. Heartbeat with unique nonce -> 200 OK
	hbBody, _ := json.Marshal(map[string]string{
		"token":  actRes.Token,
		"nonce":  "unique-nonce-001",
		"domain": "client.example.com",
	})
	req = httptest.NewRequest(http.MethodPost, "/v1/license/heartbeat", bytes.NewReader(hbBody))
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 heartbeat, got %d: %s", rec.Code, rec.Body.String())
	}

	// 4. Replay same nonce -> 409 Conflict
	req = httptest.NewRequest(http.MethodPost, "/v1/license/heartbeat", bytes.NewReader(hbBody))
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusConflict {
		t.Fatalf("expected 409 on replay attack, got %d: %s", rec.Code, rec.Body.String())
	}

	// 5. Instant Revoke -> subsequent heartbeat rejected with 403 Forbidden
	revBody, _ := json.Marshal(map[string]string{"lid": "lic-central-1"})
	req = httptest.NewRequest(http.MethodPost, "/v1/license/revoke", bytes.NewReader(revBody))
	req.Header.Set("X-Admin-Key", "super-admin-secret")
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 revoke, got %d", rec.Code)
	}

	hbBody2, _ := json.Marshal(map[string]string{
		"token":  actRes.Token,
		"nonce":  "unique-nonce-002",
		"domain": "client.example.com",
	})
	req = httptest.NewRequest(http.MethodPost, "/v1/license/heartbeat", bytes.NewReader(hbBody2))
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 after revoke, got %d: %s", rec.Code, rec.Body.String())
	}
}
