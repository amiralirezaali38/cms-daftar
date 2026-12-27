-- Least-Privilege Application Role for PostgreSQL (Non-Superuser)
-- Mounted into /docker-entrypoint-initdb.d/01-least-privilege.sql
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'daftar_app') THEN
    CREATE ROLE daftar_app WITH
      LOGIN
      NOSUPERUSER
      NOCREATEDB
      NOCREATEROLE
      NOINHERIT
      NOREPLICATION
      PASSWORD 'change_me_strong_app_db_password';
  END IF;
END
$$;

REVOKE ALL ON DATABASE daftar_fani FROM PUBLIC;
GRANT CONNECT ON DATABASE daftar_fani TO daftar_app;
GRANT USAGE ON SCHEMA public TO daftar_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO daftar_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO daftar_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO daftar_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO daftar_app;
