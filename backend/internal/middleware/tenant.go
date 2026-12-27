package middleware

import (
	"strings"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

const TenantIDContextKey = "tenant_id"

// TenantContext resolves the current SaaS tenant identifier (from header/subdomain or default)
// and stores it in Fiber locals so GORM/PostgreSQL RLS policies can enforce strict tenant isolation.
func TenantContext() fiber.Handler {
	return func(c *fiber.Ctx) error {
		tid := strings.TrimSpace(c.Get("X-Tenant-ID"))
		if tid == "" {
			tid = "default"
		}
		c.Locals(TenantIDContextKey, tid)
		return c.Next()
	}
}

// WithTenantScope returns a GORM DB session bound to PostgreSQL RLS setting app.current_tenant_id.
func WithTenantScope(db *gorm.DB, tenantID string) *gorm.DB {
	if tenantID == "" {
		tenantID = "default"
	}
	return db.Session(&gorm.Session{}).Exec("SELECT set_config('app.current_tenant_id', ?, true)", tenantID)
}
