package main

import (
	"context"
	"log"
	"path/filepath"
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/handlers"
	"github.com/daftar-fani/backend/internal/license"
	"github.com/daftar-fani/backend/internal/middleware"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/daftar-fani/backend/internal/sms"
	"github.com/daftar-fani/backend/internal/storage"
	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/cors"
	"github.com/gofiber/fiber/v2/middleware/limiter"
	"github.com/gofiber/fiber/v2/middleware/logger"
	"github.com/gofiber/fiber/v2/middleware/recover"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func main() {
	cfg := config.Load()

	db, err := gorm.Open(postgres.Open(cfg.DatabaseURL), &gorm.Config{})
	if err != nil {
		log.Fatalf("failed to connect to PostgreSQL: %v", err)
	}

	if err := models.AutoMigrate(db); err != nil {
		log.Fatalf("failed to run AutoMigrate: %v", err)
	}

	if err := models.SeedDefaultTemplates(db); err != nil {
		log.Printf("warning: failed to seed default templates: %v", err)
	}
	if err := models.SeedSmsTemplates(db); err != nil {
		log.Printf("warning: failed to seed SMS templates: %v", err)
	}

	store, err := storage.NewProvider(context.Background(), cfg)
	if err != nil {
		log.Fatalf("failed to init storage provider: %v", err)
	}
	smsSvc := sms.NewService(db, cfg)

	app := fiber.New(fiber.Config{
		AppName:      "Daftar-Fani Smart Portal API",
		BodyLimit:    30 * 1024 * 1024,
		ReadTimeout:  30 * time.Second,
		WriteTimeout: 30 * time.Second,
	})

	app.Use(recover.New())
	app.Use(middleware.ArvanRealIP())
	app.Use(logger.New(logger.Config{
		Format: "[${time}] ${locals:real_client_ip} ${status} - ${latency} ${method} ${path}\n",
	}))
	app.Use(cors.New(cors.Config{
		AllowOrigins:     strings.Join(cfg.CORSOrigins, ","),
		AllowCredentials: true,
		AllowHeaders:     "Origin, Content-Type, Accept, Authorization",
		AllowMethods:     "GET, POST, PUT, PATCH, DELETE, OPTIONS",
	}))

	if cfg.StorageDriver == "local" {
		// SECURITY: Only serve public branding assets statically; never expose /uploads/projects publicly!
		app.Static("/uploads/branding", filepath.Join(cfg.LocalUploadDir, "branding"))
	}

	licenseValidator := license.NewValidator(license.NewGormStateStore(db), cfg)
	licenseValidator.StartHeartbeatScheduler(context.Background())

	app.Use(middleware.TenantContext())

	healthHandler := handlers.NewHealthHandler(db)
	setupHandler := handlers.NewSetupHandler(db, cfg)
	authHandler := handlers.NewAuthHandler(db, cfg, licenseValidator, smsSvc)
	settingsHandler := handlers.NewSettingsHandler(db, store, cfg, licenseValidator)
	storageHandler := handlers.NewStorageHandler(store)
	templateHandler := handlers.NewTemplateHandler(db)
	projectHandler := handlers.NewProjectHandler(db, smsSvc)
	dashboardHandler := handlers.NewDashboardHandler(db)
	calendarHandler := handlers.NewCalendarHandler(db)
	docHandler := handlers.NewDocumentHandler(db, cfg, store, smsSvc)
	docHandler.SetLicenseValidator(licenseValidator)
	lobbyHandler := handlers.NewLobbyHandler(db, cfg, store)
	guestHandler := handlers.NewGuestHandler(db)
	stampHandler := handlers.NewStampHandler(db, store)
	inspectionHandler := handlers.NewInspectionHandler(db, store)
	reportHandler := handlers.NewReportHandler(db, cfg)
	teamHandler := handlers.NewTeamHandler(db, smsSvc)
	partnerHandler := handlers.NewPartnerHandler(db, cfg, store, smsSvc)
	voiceHandler := handlers.NewVoiceHandler(db, store)
	smsHandler := handlers.NewSmsHandler(db, smsSvc)
	portfolioHandler := handlers.NewPortfolioHandler(db, store)
	licenseHandler := handlers.NewLicenseHandler(db, cfg, licenseValidator)
	financeHandler := handlers.NewFinanceHandler(db)
	messengerHandler := handlers.NewMessengerHandler(db, cfg, store)

	app.Get("/healthz", healthHandler.Check)

	api := app.Group("/api/v1")

	limiterMax := 40
	if cfg.AppEnv != "production" {
		limiterMax = 400
	}
	authLimiter := limiter.New(limiter.Config{
		Max:        limiterMax,
		Expiration: 1 * time.Minute,
		KeyGenerator: func(c *fiber.Ctx) string {
			return middleware.GetRealIP(c)
		},
	})

	// Phase 1 routes
	api.Get("/setup/status", setupHandler.Status)
	api.Post("/setup/initialize", authLimiter, setupHandler.Initialize)

	api.Post("/auth/login", authLimiter, authHandler.Login)
	api.Post("/auth/forgot-password", authLimiter, authHandler.ForgotPassword)
	api.Post("/auth/reset-password", authLimiter, authHandler.ResetPassword)
	api.Post("/auth/logout", authHandler.Logout)
	api.Get("/auth/me", middleware.AuthRequired(cfg), authHandler.Me)

	api.Get("/settings", middleware.AuthRequired(cfg), settingsHandler.GetAll)
	api.Put("/settings", middleware.AuthRequired(cfg), middleware.RequireRole(models.RoleOwner), settingsHandler.Update)

	api.Post("/storage/upload", authLimiter, middleware.AuthRequired(cfg), middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), storageHandler.Upload)

	// Secure file stream (checks staff cookie, lobby cookie, or ?guest_token=)
	api.Get("/versions/:versionId/file", docHandler.ServeFile)

	// Phase 3: Public Guest Share Link & Phase 5 Public Partner Lobby (with OTP)
	api.Get("/guest/:token", guestHandler.GetByToken)
	api.Get("/partner-lobby/:token", partnerHandler.GetPartnerLobby)
	api.Post("/partner-lobby/:token/otp/request", authLimiter, partnerHandler.RequestPartnerOTP)
	api.Post("/partner-lobby/:token/otp/verify", authLimiter, partnerHandler.VerifyPartnerOTP)
	api.Post("/partner-lobby/:token/upload", authLimiter, partnerHandler.UploadPartnerOutput)

	// Phase 6: Public Portfolio Showcase & Consultation Leads
	api.Get("/public/portfolio", portfolioHandler.PublicPortfolio)
	api.Post("/public/consultation", authLimiter, portfolioHandler.CreateConsultation)

	// Inbound Messenger Webhooks (Telegram, WhatsApp & Eitaa)
	docHandler.SetMessengerHandler(messengerHandler)
	partnerHandler.SetMessengerHandler(messengerHandler)
	api.Post("/webhooks/telegram/:secret", messengerHandler.TelegramWebhook)
	api.Post("/webhooks/whatsapp/:secret", messengerHandler.WhatsAppWebhook)
	api.Post("/webhooks/eitaa/:secret", messengerHandler.EitaaWebhook)

	// Phase 3: Client Lobby
	api.Post("/lobby/auth", authLimiter, lobbyHandler.Auth)
	lobby := api.Group("/lobby", middleware.LobbyAuthRequired(cfg))
	lobby.Post("/otp/request", authLimiter, lobbyHandler.RequestOTP)
	lobby.Post("/otp/verify", authLimiter, lobbyHandler.VerifyOTP)
	lobby.Get("/project", lobbyHandler.GetProject)
	lobby.Post("/documents/:docId/review", lobbyHandler.ReviewDocument)
	lobby.Post("/versions/:versionId/pins", lobbyHandler.CreatePin)
	lobby.Post("/upload-client-doc", lobbyHandler.UploadClientDoc)

	// Phase 2 & 3 Protected Admin routes (with global Ed25519 LicenseGuard)
	api.Get("/license/status", middleware.AuthRequired(cfg), middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), licenseHandler.Status)
	api.Post("/license/activate", authLimiter, middleware.AuthRequired(cfg), middleware.RequireRole(models.RoleOwner), licenseHandler.Activate)

	protected := api.Group("", middleware.AuthRequired(cfg), middleware.LicenseGuard(licenseValidator, cfg))

	// Templates (read for all staff, write/delete restricted to OWNER & TECH_PARTNER)
	protected.Get("/templates", templateHandler.List)
	protected.Get("/templates/:id", templateHandler.Get)
	protected.Post("/templates", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), templateHandler.Create)
	protected.Put("/templates/:id", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), templateHandler.Update)
	protected.Delete("/templates/:id", middleware.RequireRole(models.RoleOwner), templateHandler.Delete)

	// Projects & Smart Queue (SECRETARY & INTERN submissions route to DraftApprovalQueue without sending SMS)
	protected.Get("/projects", projectHandler.List)
	protected.Post("/projects", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner, models.RoleSecretary, models.RoleIntern), projectHandler.Create)
	protected.Patch("/projects/reorder", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), projectHandler.Reorder)
	protected.Get("/projects/:id", projectHandler.Get)
	protected.Put("/projects/:id", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner, models.RoleSecretary), projectHandler.Update)
	protected.Patch("/projects/:id/priority", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), projectHandler.UpdatePriority)
	protected.Post("/projects/:id/steps", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), projectHandler.AddStep)
	protected.Patch("/projects/:id/steps/:stepId", projectHandler.UpdateStep)
	protected.Post("/projects/:id/unlock-steps", middleware.RequireRole(models.RoleOwner), projectHandler.UnlockSteps)
	protected.Post("/projects/:id/save-as-template", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), templateHandler.SaveProjectAsTemplate)

	// Documents, Versions, Pins, Share Links, QR
	protected.Get("/projects/:id/documents", docHandler.ListByProject)
	protected.Post("/projects/:id/documents", docHandler.CreateDocument)
	protected.Post("/documents/:docId/versions", docHandler.UploadVersion)
	protected.Post("/documents/:docId/review-kyc", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), docHandler.ReviewClientKYC)
	protected.Get("/versions/:versionId/pins", docHandler.ListPins)
	protected.Post("/versions/:versionId/pins", docHandler.CreatePin)
	protected.Patch("/pins/:pinId/resolve", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), docHandler.ResolvePin)
	protected.Get("/projects/:id/share-links", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner, models.RoleSecretary), docHandler.ListShareLinks)
	protected.Post("/projects/:id/share-links", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner, models.RoleSecretary), docHandler.CreateShareLink)
	protected.Patch("/share-links/:linkId/revoke", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), docHandler.RevokeShareLink)
	protected.Get("/projects/:id/qrcode", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner, models.RoleSecretary), docHandler.GetQRCodeData)

	// Dashboard & Calendar
	protected.Get("/dashboard/stats", dashboardHandler.Stats)
	protected.Get("/notifications", dashboardHandler.Notifications)
	protected.Post("/notifications/:id/read", dashboardHandler.MarkNotificationRead)
	protected.Get("/calendar/events", calendarHandler.List)
	protected.Post("/calendar/events", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner, models.RoleSecretary), calendarHandler.Create)
	protected.Delete("/calendar/events/:id", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), calendarHandler.Delete)

	// Phase 4: Digital Stamps (OWNER only), Field Inspections & Legal PDF Report
	protected.Get("/stamps", middleware.RequireRole(models.RoleOwner), stampHandler.List)
	protected.Post("/stamps", middleware.RequireRole(models.RoleOwner), stampHandler.Create)
	protected.Post("/versions/:versionId/stamp", middleware.RequireRole(models.RoleOwner), stampHandler.ApplyToVersion)

	protected.Get("/projects/:id/inspections", inspectionHandler.ListByProject)
	protected.Post("/projects/:id/inspections", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), inspectionHandler.Create)
	protected.Post("/inspections/:inspectionId/fix-photo", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), inspectionHandler.UploadFixPhoto)

	protected.Get("/projects/:id/report.pdf", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner, models.RoleSecretary), reportHandler.ProjectReportPDF)

	// Phase 5: Internal Team (OWNER only), Draft Queue, Partners, Voice Notes & SMS
	protected.Get("/team/users", middleware.RequireRole(models.RoleOwner), teamHandler.ListUsers)
	protected.Post("/team/users", middleware.RequireRole(models.RoleOwner), teamHandler.CreateUser)
	protected.Put("/team/users/:id", middleware.RequireRole(models.RoleOwner), teamHandler.UpdateUser)
	protected.Patch("/team/users/:id/role", middleware.RequireRole(models.RoleOwner), teamHandler.UpdateRole)
	protected.Delete("/team/users/:id", middleware.RequireRole(models.RoleOwner), teamHandler.DeleteUser)

	protected.Get("/drafts", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner, models.RoleSecretary, models.RoleIntern), teamHandler.ListDrafts)
	protected.Post("/drafts/:id/approve", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), teamHandler.ApproveDraft)
	protected.Post("/drafts/:id/reject", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), teamHandler.RejectDraft)

	protected.Get("/partners", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner, models.RoleSecretary), partnerHandler.List)
	protected.Post("/partners", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), partnerHandler.Create)
	protected.Put("/partners/:id", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), partnerHandler.Update)
	protected.Delete("/partners/:id", middleware.RequireRole(models.RoleOwner), partnerHandler.Delete)
	protected.Get("/projects/:id/assignments", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner, models.RoleSecretary), partnerHandler.ListAssignments)
	protected.Post("/projects/:id/assignments", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), partnerHandler.CreateAssignment)
	protected.Post("/assignments/:id/review", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), partnerHandler.ReviewAssignment)
	protected.Post("/assignments/:id/reopen", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), partnerHandler.ReopenAssignment)
	protected.Get("/assignments/:id/output", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), partnerHandler.ServePartnerOutput)

	// Finance (Contracts & Installments — strictly OWNER & TECH_PARTNER only; blocked for SECRETARY & INTERN)
	protected.Get("/projects/:id/finance", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), financeHandler.GetByProject)
	protected.Put("/projects/:id/finance/contract", middleware.RequireRole(models.RoleOwner), financeHandler.UpsertContract)
	protected.Post("/projects/:id/finance/payments", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), financeHandler.CreatePayment)
	protected.Patch("/finance/payments/:paymentId", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), financeHandler.UpdatePayment)
	protected.Delete("/finance/payments/:paymentId", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), financeHandler.DeletePayment)

	protected.Get("/projects/:id/voice-notes", voiceHandler.ListByProject)
	protected.Post("/projects/:id/voice-notes", voiceHandler.Create)

	protected.Get("/sms/templates", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), smsHandler.ListTemplates)
	protected.Put("/sms/templates/:id", middleware.RequireRole(models.RoleOwner), smsHandler.UpdateTemplate)
	protected.Get("/sms/logs", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), smsHandler.ListLogs)
	protected.Post("/sms/nudge/run", middleware.RequireRole(models.RoleOwner), smsHandler.RunAutoNudge)

	// Phase 6: Portfolio Admin, Leads, License & Interactive Tour Onboarding
	protected.Get("/admin/portfolio", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner, models.RoleSecretary), portfolioHandler.AdminList)
	protected.Post("/admin/portfolio", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), portfolioHandler.AdminCreate)
	protected.Post("/admin/portfolio/upload", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), portfolioHandler.AdminUploadAsset)
	protected.Put("/admin/portfolio/:id", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner), portfolioHandler.AdminUpdate)
	protected.Delete("/admin/portfolio/:id", middleware.RequireRole(models.RoleOwner), portfolioHandler.AdminDelete)
	protected.Get("/admin/leads", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner, models.RoleSecretary), portfolioHandler.AdminListLeads)
	protected.Patch("/admin/leads/:id/status", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner, models.RoleSecretary), portfolioHandler.AdminUpdateLeadStatus)

	protected.Get("/versions/:versionId/presigned-url", docHandler.GetPresignedURL)
	protected.Patch("/onboarding/tour", licenseHandler.SaveTourStatus)

	// Independent Messenger Add-ons (Telegram, Eitaa, WhatsApp)
	protected.Post("/messengers/send", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner, models.RoleSecretary), messengerHandler.Send)
	protected.Post("/messengers/test", middleware.RequireRole(models.RoleOwner), messengerHandler.TestConnection)
	protected.Get("/projects/messengers/all", messengerHandler.GetAllProjectMessengers)
	protected.Get("/projects/:id/messengers", messengerHandler.GetProjectMessengers)
	protected.Put("/projects/:id/messengers", middleware.RequireRole(models.RoleOwner, models.RoleTechPartner, models.RoleSecretary), messengerHandler.UpdateProjectMessengers)

	// One-click Backup Export (OWNER only: JSON & Full ZIP with DB + All Files)
	protected.Get("/admin/backup/export", middleware.RequireRole(models.RoleOwner), settingsHandler.ExportBackup)
	protected.Get("/admin/backup/full.zip", middleware.RequireRole(models.RoleOwner), settingsHandler.ExportFullBackupZip)

	log.Printf("Daftar-Fani API listening on :%s (env=%s, storage=%s)", cfg.Port, cfg.AppEnv, cfg.StorageDriver)
	if err := app.Listen(":" + cfg.Port); err != nil {
		log.Fatalf("server stopped: %v", err)
	}
}
