package middleware

import (
	"net"
	"strings"

	"github.com/gofiber/fiber/v2"
)

const RealIPContextKey = "real_client_ip"

// ArvanRealIP extracts the real client IP behind ArvanCloud CDN / Reverse Proxy.
// Priority: AR-Real-IP -> X-Forwarded-For (left-most public IP) -> X-Real-IP -> c.IP()
func ArvanRealIP() fiber.Handler {
	return func(c *fiber.Ctx) error {
		ip := firstValidIP(
			c.Get("AR-Real-IP"),
			parseXForwardedFor(c.Get("X-Forwarded-For")),
			c.Get("X-Real-IP"),
			c.IP(),
		)
		c.Locals(RealIPContextKey, ip)
		return c.Next()
	}
}

func GetRealIP(c *fiber.Ctx) string {
	if v, ok := c.Locals(RealIPContextKey).(string); ok && v != "" {
		return v
	}
	return c.IP()
}

func parseXForwardedFor(header string) string {
	if header == "" {
		return ""
	}
	parts := strings.Split(header, ",")
	for _, p := range parts {
		candidate := strings.TrimSpace(p)
		if net.ParseIP(candidate) != nil {
			return candidate
		}
	}
	return ""
}

func firstValidIP(candidates ...string) string {
	for _, candidate := range candidates {
		trimmed := strings.TrimSpace(candidate)
		if trimmed != "" && net.ParseIP(trimmed) != nil {
			return trimmed
		}
	}
	return "0.0.0.0"
}
