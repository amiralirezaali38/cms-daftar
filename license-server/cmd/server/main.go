package main

import (
	"crypto/ed25519"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"
)

type LicensePayload struct {
	LID     string `json:"lid"`
	Domain  string `json:"domain"`
	Plan    string `json:"plan,omitempty"`
	IAT     int64  `json:"iat"`
	EXP     int64  `json:"exp"`
	LV      int64  `json:"lv"`
	Revoked bool   `json:"revoked"`
}

type LicenseRecord struct {
	LID            string    `json:"lid"`
	LicenseKey     string    `json:"license_key"`
	Domain         string    `json:"domain"`
	Plan           string    `json:"plan"`
	ExpiresAt      time.Time `json:"expires_at"`
	Revoked        bool      `json:"revoked"`
	LastVerifiedAt time.Time `json:"last_verified_at"`
	CreatedAt      time.Time `json:"created_at"`
}

type LicenseServer struct {
	mu           sync.RWMutex
	privKey      ed25519.PrivateKey
	pubKey       ed25519.PublicKey
	adminKey     string
	byKey        map[string]*LicenseRecord
	byLID        map[string]*LicenseRecord
	usedNonces   map[string]time.Time
	rateLimiter  map[string][]time.Time
	nowFunc      func() time.Time
}

func NewLicenseServer(privB64, adminKey string) (*LicenseServer, error) {
	privBytes, err := base64.RawURLEncoding.DecodeString(strings.TrimSpace(privB64))
	if err != nil || len(privBytes) != ed25519.PrivateKeySize {
		return nil, fmt.Errorf("invalid LICENSE_PRIVATE_KEY (must be base64url Ed25519 private key)")
	}
	priv := ed25519.PrivateKey(privBytes)
	pub := priv.Public().(ed25519.PublicKey)
	return &LicenseServer{
		privKey:     priv,
		pubKey:      pub,
		adminKey:    adminKey,
		byKey:       make(map[string]*LicenseRecord),
		byLID:       make(map[string]*LicenseRecord),
		usedNonces:  make(map[string]time.Time),
		rateLimiter: make(map[string][]time.Time),
		nowFunc:     time.Now,
	}, nil
}

func (s *LicenseServer) sign(p LicensePayload) (string, error) {
	raw, err := json.Marshal(p)
	if err != nil {
		return "", err
	}
	part := base64.RawURLEncoding.EncodeToString(raw)
	sig := ed25519.Sign(s.privKey, []byte(part))
	return part + "." + base64.RawURLEncoding.EncodeToString(sig), nil
}

func (s *LicenseServer) verify(token string) (*LicensePayload, error) {
	parts := strings.Split(strings.TrimSpace(token), ".")
	if len(parts) != 2 {
		return nil, fmt.Errorf("malformed token")
	}
	sig, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil || len(sig) != ed25519.SignatureSize {
		return nil, fmt.Errorf("invalid signature")
	}
	if !ed25519.Verify(s.pubKey, []byte(parts[0]), sig) {
		return nil, fmt.Errorf("signature mismatch")
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return nil, fmt.Errorf("invalid payload")
	}
	var p LicensePayload
	if err := json.Unmarshal(raw, &p); err != nil {
		return nil, err
	}
	return &p, nil
}

func (s *LicenseServer) allowRate(ip string, maxPerMin int) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	now := s.nowFunc()
	cutoff := now.Add(-time.Minute)
	entries := s.rateLimiter[ip]
	kept := entries[:0]
	for _, ts := range entries {
		if ts.After(cutoff) {
			kept = append(kept, ts)
		}
	}
	if len(kept) >= maxPerMin {
		s.rateLimiter[ip] = kept
		return false
	}
	s.rateLimiter[ip] = append(kept, now)
	return true
}

func clientIP(r *http.Request) string {
	if host, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
		return host
	}
	return r.RemoteAddr
}

func writeJSON(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}

func (s *LicenseServer) requireAdmin(r *http.Request) bool {
	if s.adminKey == "" {
		return false
	}
	got := strings.TrimSpace(r.Header.Get("X-Admin-Key"))
	return subtle.ConstantTimeCompare([]byte(got), []byte(s.adminKey)) == 1
}

// POST /v1/license/issue (Admin only)
func (s *LicenseServer) handleIssue(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}
	if !s.requireAdmin(r) {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}
	var req struct {
		LID        string `json:"lid"`
		LicenseKey string `json:"license_key"`
		Domain     string `json:"domain"`
		Plan       string `json:"plan"`
		ValidDays  int    `json:"valid_days"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.LicenseKey == "" || req.Domain == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "license_key and domain required"})
		return
	}
	if req.LID == "" {
		req.LID = fmt.Sprintf("lic-%d", s.nowFunc().UnixNano())
	}
	if req.Plan == "" {
		req.Plan = "PRO"
	}
	if req.ValidDays <= 0 {
		req.ValidDays = 365
	}
	now := s.nowFunc()
	rec := &LicenseRecord{
		LID:            req.LID,
		LicenseKey:     strings.TrimSpace(req.LicenseKey),
		Domain:         strings.ToLower(strings.TrimSpace(req.Domain)),
		Plan:           req.Plan,
		ExpiresAt:      now.Add(time.Duration(req.ValidDays) * 24 * time.Hour),
		Revoked:        false,
		LastVerifiedAt: now,
		CreatedAt:      now,
	}
	s.mu.Lock()
	s.byKey[rec.LicenseKey] = rec
	s.byLID[rec.LID] = rec
	s.mu.Unlock()

	writeJSON(w, http.StatusCreated, map[string]any{"license": rec})
}

// POST /v1/license/activate
func (s *LicenseServer) handleActivate(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}
	if !s.allowRate(clientIP(r), 20) {
		writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "rate limit exceeded"})
		return
	}
	var req struct {
		LicenseKey string `json:"license_key"`
		Domain     string `json:"domain"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid request"})
		return
	}
	domain := strings.ToLower(strings.TrimSpace(req.Domain))

	s.mu.Lock()
	rec, ok := s.byKey[strings.TrimSpace(req.LicenseKey)]
	if !ok {
		s.mu.Unlock()
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "license key not found"})
		return
	}
	now := s.nowFunc()
	if rec.Revoked {
		s.mu.Unlock()
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "license revoked"})
		return
	}
	if now.After(rec.ExpiresAt) {
		s.mu.Unlock()
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "license expired"})
		return
	}
	if rec.Domain != domain {
		s.mu.Unlock()
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "domain mismatch"})
		return
	}
	rec.LastVerifiedAt = now
	payload := LicensePayload{
		LID:     rec.LID,
		Domain:  rec.Domain,
		Plan:    rec.Plan,
		IAT:     rec.CreatedAt.Unix(),
		EXP:     rec.ExpiresAt.Unix(),
		LV:      now.Unix(),
		Revoked: rec.Revoked,
	}
	s.mu.Unlock()

	token, err := s.sign(payload)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "signing failed"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"token": token, "payload": payload})
}

// POST /v1/license/heartbeat (with one-time challenge nonce anti-replay)
func (s *LicenseServer) handleHeartbeat(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}
	if !s.allowRate(clientIP(r), 60) {
		writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "rate limit exceeded"})
		return
	}
	var req struct {
		Token  string `json:"token"`
		Nonce  string `json:"nonce"`
		Domain string `json:"domain"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || strings.TrimSpace(req.Nonce) == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "token and nonce are required"})
		return
	}

	payload, err := s.verify(req.Token)
	if err != nil {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "invalid token signature"})
		return
	}

	nonce := strings.TrimSpace(req.Nonce)
	now := s.nowFunc()

	s.mu.Lock()
	if _, seen := s.usedNonces[nonce]; seen {
		s.mu.Unlock()
		writeJSON(w, http.StatusConflict, map[string]string{"error": "replay attack detected: nonce already used"})
		return
	}
	s.usedNonces[nonce] = now

	rec, ok := s.byLID[payload.LID]
	if !ok {
		s.mu.Unlock()
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "license not found"})
		return
	}
	if rec.Revoked {
		s.mu.Unlock()
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "license revoked"})
		return
	}
	if now.After(rec.ExpiresAt) {
		s.mu.Unlock()
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "license expired"})
		return
	}
	if req.Domain != "" && strings.ToLower(strings.TrimSpace(req.Domain)) != rec.Domain {
		s.mu.Unlock()
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "domain mismatch"})
		return
	}
	rec.LastVerifiedAt = now
	refreshed := LicensePayload{
		LID:     rec.LID,
		Domain:  rec.Domain,
		Plan:    rec.Plan,
		IAT:     rec.CreatedAt.Unix(),
		EXP:     rec.ExpiresAt.Unix(),
		LV:      now.Unix(),
		Revoked: false,
	}
	s.mu.Unlock()

	newToken, err := s.sign(refreshed)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "signing failed"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"token":   newToken,
		"nonce":   nonce,
		"payload": refreshed,
	})
}

// POST /v1/license/revoke (Admin only — instant revocation)
func (s *LicenseServer) handleRevoke(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}
	if !s.requireAdmin(r) {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
		return
	}
	var req struct {
		LID        string `json:"lid"`
		LicenseKey string `json:"license_key"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid request"})
		return
	}

	s.mu.Lock()
	var rec *LicenseRecord
	if req.LID != "" {
		rec = s.byLID[req.LID]
	} else if req.LicenseKey != "" {
		rec = s.byKey[req.LicenseKey]
	}
	if rec == nil {
		s.mu.Unlock()
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "license not found"})
		return
	}
	rec.Revoked = true
	s.mu.Unlock()

	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "lid": rec.LID, "revoked": true})
}

func (s *LicenseServer) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})
	mux.HandleFunc("/v1/license/issue", s.handleIssue)
	mux.HandleFunc("/v1/license/activate", s.handleActivate)
	mux.HandleFunc("/v1/license/heartbeat", s.handleHeartbeat)
	mux.HandleFunc("/v1/license/revoke", s.handleRevoke)
	return mux
}

func main() {
	privB64 := os.Getenv("LICENSE_PRIVATE_KEY")
	adminKey := os.Getenv("LICENSE_ADMIN_KEY")
	port := os.Getenv("PORT")
	if port == "" {
		port = "9090"
	}
	srv, err := NewLicenseServer(privB64, adminKey)
	if err != nil {
		log.Fatalf("startup error: %v", err)
	}
	log.Printf("Central Ed25519 License Server listening on :%s", port)
	if err := http.ListenAndServe(":"+port, srv.Handler()); err != nil {
		log.Fatalf("server error: %v", err)
	}
}
