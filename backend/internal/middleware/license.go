package middleware

import (
	"net"
	"strings"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/license"
	"github.com/gofiber/fiber/v2"
)

// IsTrustedProxyIP checks whether the direct peer IP is inside TRUSTED_PROXY_CIDRS (or loopback when TRUSTED_PROXY=true).
func IsTrustedProxyIP(peerIP string, cfg *config.Config) bool {
	if cfg == nil || !cfg.TrustedProxy {
		return false
	}
	ip := net.ParseIP(strings.TrimSpace(peerIP))
	if ip == nil {
		return false
	}
	if len(cfg.TrustedProxyCIDRs) == 0 {
		return ip.IsLoopback() || ip.IsPrivate()
	}
	for _, cidr := range cfg.TrustedProxyCIDRs {
		if _, network, err := net.ParseCIDR(cidr); err == nil && network.Contains(ip) {
			return true
		}
		if net.ParseIP(cidr) != nil && cidr == ip.String() {
			return true
		}
	}
	return false
}

// ExtractVerifiedHost returns (reqHost, forwardedHost, fromTrustedProxy) safely so clients cannot spoof X-Forwarded-Host.
func ExtractVerifiedHost(c *fiber.Ctx, cfg *config.Config) (string, string, bool) {
	fromTrusted := IsTrustedProxyIP(c.IP(), cfg)
	return c.Hostname(), c.Get("X-Forwarded-Host"), fromTrusted
}

// LicenseGuard enforces Ed25519 license validity globally on protected API routes, returning HTTP 403 on failure.
func LicenseGuard(v *license.Validator, cfg *config.Config) fiber.Handler {
	return func(c *fiber.Ctx) error {
		if v == nil {
			return c.Next()
		}
		reqHost, fwdHost, trusted := ExtractVerifiedHost(c, cfg)
		if _, err := v.Validate(reqHost, fwdHost, trusted); err != nil {
			return c.Status(fiber.StatusForbidden).JSON(fiber.Map{
				"error":        err.Error(),
				"license_fail": true,
			})
		}
		return c.Next()
	}
}
