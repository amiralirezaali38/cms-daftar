package middleware

import (
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/gofiber/fiber/v2"
	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

const (
	UserIDContextKey   = "user_id"
	UsernameContextKey = "username"
	UserRoleContextKey = "user_role"
)

type Claims struct {
	UserID   string          `json:"user_id"`
	Username string          `json:"username"`
	Role     models.UserRole `json:"role"`
	jwt.RegisteredClaims
}

func GenerateJWT(cfg *config.Config, user *models.User) (string, time.Time, error) {
	expiresAt := time.Now().Add(time.Duration(cfg.JWTExpireHours) * time.Hour)
	claims := Claims{
		UserID:   user.ID.String(),
		Username: user.Username,
		Role:     user.Role,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   user.ID.String(),
			ExpiresAt: jwt.NewNumericDate(expiresAt),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
		},
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := token.SignedString([]byte(cfg.JWTSecret))
	return signed, expiresAt, err
}

func AuthRequired(cfg *config.Config) fiber.Handler {
	return func(c *fiber.Ctx) error {
		tokenString := c.Cookies(cfg.CookieName)
		if tokenString == "" {
			authHeader := c.Get("Authorization")
			if strings.HasPrefix(strings.ToLower(authHeader), "bearer ") {
				tokenString = strings.TrimSpace(authHeader[7:])
			}
		}

		if tokenString == "" {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "احراز هویت انجام نشده است",
			})
		}

		claims := &Claims{}
		token, err := jwt.ParseWithClaims(tokenString, claims, func(t *jwt.Token) (any, error) {
			if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
				return nil, fiber.ErrUnauthorized
			}
			return []byte(cfg.JWTSecret), nil
		})
		if err != nil || !token.Valid {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "نشست کاربری نامعتبر یا منقضی شده است",
			})
		}

		c.Locals(UserIDContextKey, claims.UserID)
		c.Locals(UsernameContextKey, claims.Username)
		c.Locals(UserRoleContextKey, claims.Role)
		return c.Next()
	}
}

func RequireRole(roles ...models.UserRole) fiber.Handler {
	allowed := make(map[models.UserRole]bool, len(roles))
	for _, r := range roles {
		allowed[r] = true
	}
	return func(c *fiber.Ctx) error {
		role, ok := c.Locals(UserRoleContextKey).(models.UserRole)
		if !ok || !allowed[role] {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error": "دسترسی غیرمجاز برای نقش کاربری شما",
			})
		}
		return c.Next()
	}
}

func GetUserUUID(c *fiber.Ctx) *uuid.UUID {
	raw, ok := c.Locals(UserIDContextKey).(string)
	if !ok || raw == "" {
		return nil
	}
	parsed, err := uuid.Parse(raw)
	if err != nil {
		return nil
	}
	return &parsed
}

// ==================== LOBBY CLIENT SESSION JWT ====================

const (
	LobbyProjectIDKey = "lobby_project_id"
	LobbyClientNameKey = "lobby_client_name"
	LobbyCookieName    = "daftar_lobby_session"
)

type LobbyClaims struct {
	ProjectID  string `json:"project_id"`
	ClientName string `json:"client_name"`
	TokenType  string `json:"token_type"`
	jwt.RegisteredClaims
}

func GenerateLobbyJWT(cfg *config.Config, project *models.Project) (string, time.Time, error) {
	expiresAt := time.Now().Add(72 * time.Hour)
	claims := LobbyClaims{
		ProjectID:  project.ID.String(),
		ClientName: project.ClientName,
		TokenType:  "LOBBY",
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   project.ID.String(),
			ExpiresAt: jwt.NewNumericDate(expiresAt),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := token.SignedString([]byte(cfg.JWTSecret))
	return signed, expiresAt, err
}

func LobbyAuthRequired(cfg *config.Config) fiber.Handler {
	return func(c *fiber.Ctx) error {
		tokenString := c.Cookies(LobbyCookieName)
		if tokenString == "" {
			authHeader := c.Get("Authorization")
			if strings.HasPrefix(strings.ToLower(authHeader), "bearer ") {
				tokenString = strings.TrimSpace(authHeader[7:])
			}
		}
		if tokenString == "" {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "لطفاً ابتدا وارد لابی کارفرما شوید",
			})
		}

		claims := &LobbyClaims{}
		token, err := jwt.ParseWithClaims(tokenString, claims, func(t *jwt.Token) (any, error) {
			if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
				return nil, fiber.ErrUnauthorized
			}
			return []byte(cfg.JWTSecret), nil
		})
		if err != nil || !token.Valid || claims.TokenType != "LOBBY" {
			return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
				"error": "نشست لابی نامعتبر یا منقضی شده است",
			})
		}

		c.Locals(LobbyProjectIDKey, claims.ProjectID)
		c.Locals(LobbyClientNameKey, claims.ClientName)
		return c.Next()
	}
}

func GetLobbyProjectUUID(c *fiber.Ctx) *uuid.UUID {
	raw, ok := c.Locals(LobbyProjectIDKey).(string)
	if !ok || raw == "" {
		return nil
	}
	parsed, err := uuid.Parse(raw)
	if err != nil {
		return nil
	}
	return &parsed
}

func GetLobbyClientName(c *fiber.Ctx) string {
	if v, ok := c.Locals(LobbyClientNameKey).(string); ok && v != "" {
		return v
	}
	return "کارفرما"
}

const PartnerCookieName = "daftar_partner_session"

type PartnerClaims struct {
	AssignmentID string `json:"assignment_id"`
	ProjectID    string `json:"project_id"`
	AccessToken  string `json:"access_token"`
	TokenType    string `json:"token_type"`
	jwt.RegisteredClaims
}

func GeneratePartnerJWT(cfg *config.Config, assignment *models.PartnerAssignment) (string, time.Time, error) {
	expiresAt := time.Now().Add(48 * time.Hour)
	claims := PartnerClaims{
		AssignmentID: assignment.ID.String(),
		ProjectID:    assignment.ProjectID.String(),
		AccessToken:  assignment.AccessToken,
		TokenType:    "PARTNER_OTP",
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   assignment.ID.String(),
			ExpiresAt: jwt.NewNumericDate(expiresAt),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	signed, err := token.SignedString([]byte(cfg.JWTSecret))
	return signed, expiresAt, err
}

func ValidatePartnerCookie(c *fiber.Ctx, cfg *config.Config, expectedToken string) (*PartnerClaims, bool) {
	raw := c.Cookies(PartnerCookieName)
	if raw == "" {
		return nil, false
	}
	claims := &PartnerClaims{}
	tok, err := jwt.ParseWithClaims(raw, claims, func(t *jwt.Token) (any, error) {
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fiber.ErrUnauthorized
		}
		return []byte(cfg.JWTSecret), nil
	})
	if err != nil || !tok.Valid || claims.TokenType != "PARTNER_OTP" {
		return nil, false
	}
	if expectedToken != "" && claims.AccessToken != expectedToken {
		return nil, false
	}
	return claims, true
}
