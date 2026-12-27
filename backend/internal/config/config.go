package config

import (
	"log"
	"os"
	"strconv"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	AppEnv         string
	Port           string
	DatabaseURL    string
	JWTSecret      string
	JWTExpireHours int
	CookieName     string
	CookieSecure   bool
	CookieDomain   string
	CORSOrigins    []string

	// S3-Compatible (ArvanCloud Object Storage / MinIO / Local Fallback)
	StorageDriver  string // "s3" or "local"
	S3Endpoint     string
	S3Bucket       string
	S3AccessKey    string
	S3SecretKey    string
	S3Region       string
	S3PublicURL    string
	S3ForcePath    bool
	LocalUploadDir string

	// License Online/Offline (Ed25519 + Anti-Rollback)
	LicenseBypass          bool
	LicenseServerURL       string
	LicensePublicKey       string
	LicenseIntegritySecret string
	AllowedDomain          string
	TrustedProxy           bool
	TrustedProxyCIDRs      []string

	// SMS Pattern Provider (Phase 5)
	SMSProvider string // mock | kavenegar | melipayamak | custom
	SMSAPIKey   string
	SMSSender   string
}

func Load() *Config {
	_ = godotenv.Load()

	expireHours, err := strconv.Atoi(getEnv("JWT_EXPIRE_HOURS", "168"))
	if err != nil || expireHours <= 0 {
		expireHours = 168
	}

	cookieSecure := strings.EqualFold(getEnv("COOKIE_SECURE", "false"), "true")
	s3ForcePath := !strings.EqualFold(getEnv("S3_FORCE_PATH_STYLE", "true"), "false")
	licenseBypass := strings.EqualFold(getEnv("LICENSE_DEV_BYPASS", "true"), "true")

	originsRaw := getEnv("CORS_ORIGINS", "http://localhost:3000")
	origins := make([]string, 0)
	for _, o := range strings.Split(originsRaw, ",") {
		trimmed := strings.TrimSpace(o)
		if trimmed != "" {
			origins = append(origins, trimmed)
		}
	}

	s3Endpoint := strings.TrimSpace(os.Getenv("S3_ENDPOINT"))
	storageDriver := strings.ToLower(getEnv("STORAGE_DRIVER", ""))
	if storageDriver == "" {
		if s3Endpoint != "" {
			storageDriver = "s3"
		} else {
			storageDriver = "local"
		}
	}

	appEnv := getEnv("APP_ENV", "development")
	jwtSecret := getEnv("JWT_SECRET", "change-me-in-production-super-secret-jwt-key")
	if strings.ToLower(appEnv) == "production" && (jwtSecret == "" || jwtSecret == "change-me-in-production-super-secret-jwt-key") {
		log.Fatal("JWT_SECRET must be set to a strong secret in production")
	}

	return &Config{
		AppEnv:         appEnv,
		Port:           getEnv("PORT", "8080"),
		DatabaseURL:    getEnv("DATABASE_URL", "postgres://daftar:daftar_secret@localhost:5432/daftar_fani?sslmode=disable"),
		JWTSecret:      jwtSecret,
		JWTExpireHours: expireHours,
		CookieName:     getEnv("JWT_COOKIE_NAME", "daftar_session"),
		CookieSecure:   cookieSecure,
		CookieDomain:   os.Getenv("COOKIE_DOMAIN"),
		CORSOrigins:    origins,

		StorageDriver:  storageDriver,
		S3Endpoint:     s3Endpoint,
		S3Bucket:       getEnv("S3_BUCKET", "daftar-fani"),
		S3AccessKey:    os.Getenv("S3_ACCESS_KEY"),
		S3SecretKey:    os.Getenv("S3_SECRET_KEY"),
		S3Region:       getEnv("S3_REGION", "ir-thr-at1"),
		S3PublicURL:    strings.TrimRight(os.Getenv("S3_PUBLIC_URL"), "/"),
		S3ForcePath:    s3ForcePath,
		LocalUploadDir: getEnv("LOCAL_UPLOAD_DIR", "./uploads"),

		LicenseBypass:          licenseBypass,
		LicenseServerURL:       strings.TrimRight(os.Getenv("LICENSE_SERVER_URL"), "/"),
		LicensePublicKey:       getEnv("LICENSE_PUBLIC_KEY", strings.TrimSpace(os.Getenv("LICENSE_OFFLINE_SECRET"))),
		LicenseIntegritySecret: getEnv("LICENSE_INTEGRITY_SECRET", jwtSecret),
		AllowedDomain:          strings.ToLower(strings.TrimSpace(os.Getenv("ALLOWED_DOMAIN"))),
		TrustedProxy:           strings.EqualFold(getEnv("TRUSTED_PROXY", "false"), "true"),
		TrustedProxyCIDRs:      splitCSV(os.Getenv("TRUSTED_PROXY_CIDRS")),

		SMSProvider: strings.ToLower(getEnv("SMS_PROVIDER", "mock")),
		SMSAPIKey:   strings.TrimSpace(os.Getenv("SMS_API_KEY")),
		SMSSender:   strings.TrimSpace(os.Getenv("SMS_SENDER")),
	}
}

func getEnv(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func splitCSV(raw string) []string {
	out := make([]string, 0)
	for _, p := range strings.Split(raw, ",") {
		if t := strings.TrimSpace(p); t != "" {
			out = append(out, t)
		}
	}
	return out
}
