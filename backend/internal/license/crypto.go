package license

import (
	"crypto/ed25519"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
)

// EmbeddedPublicKey can be injected at compile time via:
// -ldflags="-X github.com/daftar-fani/backend/internal/license.EmbeddedPublicKey=<base64url>"
// Only the Ed25519 public key is ever embedded in customer binaries; the private key stays on the central server.
var EmbeddedPublicKey = ""

// LicensePayload is the signed payload inside every Ed25519 license token.
type LicensePayload struct {
	LID     string `json:"lid"`            // Unique license ID
	Domain  string `json:"domain"`         // Authorized domain (e.g. "app.example.com")
	Plan    string `json:"plan,omitempty"` // Plan tier (e.g. "PRO", "ENTERPRISE")
	IAT     int64  `json:"iat"`            // Issued-at Unix timestamp
	EXP     int64  `json:"exp"`            // Expiration Unix timestamp
	LV      int64  `json:"lv"`             // Last verified Unix timestamp (updated by heartbeat)
	Revoked bool   `json:"revoked"`        // Revocation flag
}

// GenerateKeyPair creates a new Ed25519 key pair encoded as raw base64url (no padding).
func GenerateKeyPair() (pubB64 string, privB64 string, err error) {
	pub, priv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		return "", "", err
	}
	return base64.RawURLEncoding.EncodeToString(pub),
		base64.RawURLEncoding.EncodeToString(priv),
		nil
}

// SignToken signs a LicensePayload with an Ed25519 private key (base64url)
// and returns the compact format: base64url(json).base64url(signature).
func SignToken(payload LicensePayload, privB64 string) (string, error) {
	privBytes, err := base64.RawURLEncoding.DecodeString(strings.TrimSpace(privB64))
	if err != nil {
		return "", fmt.Errorf("invalid private key encoding: %w", err)
	}
	if len(privBytes) != ed25519.PrivateKeySize {
		return "", fmt.Errorf("invalid ed25519 private key length: got %d", len(privBytes))
	}

	rawJSON, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	payloadPart := base64.RawURLEncoding.EncodeToString(rawJSON)
	sig := ed25519.Sign(ed25519.PrivateKey(privBytes), []byte(payloadPart))
	sigPart := base64.RawURLEncoding.EncodeToString(sig)
	return payloadPart + "." + sigPart, nil
}

// VerifyToken verifies an Ed25519-signed token formatted as base64url(json).base64url(signature).
func VerifyToken(token, pubB64 string) (*LicensePayload, error) {
	token = strings.TrimSpace(token)
	parts := strings.Split(token, ".")
	if len(parts) != 2 || parts[0] == "" || parts[1] == "" {
		return nil, errors.New("malformed license token")
	}

	pubBytes, err := base64.RawURLEncoding.DecodeString(strings.TrimSpace(pubB64))
	if err != nil || len(pubBytes) != ed25519.PublicKeySize {
		return nil, errors.New("invalid ed25519 public key")
	}

	sigBytes, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil || len(sigBytes) != ed25519.SignatureSize {
		return nil, errors.New("invalid signature encoding")
	}

	if !ed25519.Verify(ed25519.PublicKey(pubBytes), []byte(parts[0]), sigBytes) {
		return nil, errors.New("ed25519 signature verification failed")
	}

	rawJSON, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return nil, errors.New("invalid payload encoding")
	}

	var payload LicensePayload
	if err := json.Unmarshal(rawJSON, &payload); err != nil {
		return nil, errors.New("invalid payload json")
	}
	return &payload, nil
}

// ComputeStateIntegrity produces an HMAC-SHA256 digest binding the stored token and max_seen_unix
// so direct database tampering (e.g. rolling back max_seen_unix or swapping tokens) is detected immediately.
func ComputeStateIntegrity(token string, maxSeenUnix int64, pubB64, integritySecret string) string {
	keyMaterial := sha256.Sum256([]byte("daftar-fani-license-state:" + strings.TrimSpace(pubB64) + ":" + strings.TrimSpace(integritySecret)))
	mac := hmac.New(sha256.New, keyMaterial[:])
	mac.Write([]byte(fmt.Sprintf("%s|%d", strings.TrimSpace(token), maxSeenUnix)))
	return hex.EncodeToString(mac.Sum(nil))
}

// VerifyStateIntegrity checks the HMAC-SHA256 digest in constant time.
func VerifyStateIntegrity(token string, maxSeenUnix int64, pubB64, integritySecret, expectedHex string) bool {
	if expectedHex == "" {
		return false
	}
	actual := ComputeStateIntegrity(token, maxSeenUnix, pubB64, integritySecret)
	return hmac.Equal([]byte(actual), []byte(strings.TrimSpace(expectedHex)))
}
