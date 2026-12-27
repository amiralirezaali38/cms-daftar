-- SaaS Multi-Tenant Isolation via PostgreSQL Row-Level Security (RLS)
-- Apply this migration on SaaS deployments to guarantee database-level tenant isolation.

ALTER TABLE projects ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(64) NOT NULL DEFAULT 'default';
ALTER TABLE drawing_documents ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(64) NOT NULL DEFAULT 'default';
ALTER TABLE partner_engineers ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(64) NOT NULL DEFAULT 'default';
ALTER TABLE project_contracts ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(64) NOT NULL DEFAULT 'default';
ALTER TABLE project_payments ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(64) NOT NULL DEFAULT 'default';
ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(64) NOT NULL DEFAULT 'default';
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(64) NOT NULL DEFAULT 'default';

CREATE INDEX IF NOT EXISTS idx_projects_tenant ON projects(tenant_id);
CREATE INDEX IF NOT EXISTS idx_drawing_documents_tenant ON drawing_documents(tenant_id);
CREATE INDEX IF NOT EXISTS idx_partner_engineers_tenant ON partner_engineers(tenant_id);

ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE drawing_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_engineers ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE calendar_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_projects ON projects;
CREATE POLICY tenant_isolation_projects ON projects
  USING (tenant_id = COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), 'default'));

DROP POLICY IF EXISTS tenant_isolation_docs ON drawing_documents;
CREATE POLICY tenant_isolation_docs ON drawing_documents
  USING (tenant_id = COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), 'default'));

DROP POLICY IF EXISTS tenant_isolation_partners ON partner_engineers;
CREATE POLICY tenant_isolation_partners ON partner_engineers
  USING (tenant_id = COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), 'default'));

DROP POLICY IF EXISTS tenant_isolation_contracts ON project_contracts;
CREATE POLICY tenant_isolation_contracts ON project_contracts
  USING (tenant_id = COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), 'default'));

DROP POLICY IF EXISTS tenant_isolation_payments ON project_payments;
CREATE POLICY tenant_isolation_payments ON project_payments
  USING (tenant_id = COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), 'default'));

DROP POLICY IF EXISTS tenant_isolation_events ON calendar_events;
CREATE POLICY tenant_isolation_events ON calendar_events
  USING (tenant_id = COALESCE(NULLIF(current_setting('app.current_tenant_id', true), ''), 'default'));
