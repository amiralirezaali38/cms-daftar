package handlers

import (
	"time"

	"github.com/daftar-fani/backend/internal/models"
	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type DashboardHandler struct {
	db *gorm.DB
}

func NewDashboardHandler(db *gorm.DB) *DashboardHandler {
	return &DashboardHandler{db: db}
}

func (h *DashboardHandler) Stats(c *fiber.Ctx) error {
	var all []models.Project
	if err := h.db.Find(&all).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در دریافت آمار داشبورد"})
	}

	activeCount := 0
	waitingClientCount := 0
	waitingOrgCount := 0
	waitingPartnerCount := 0
	vipCount := 0

	for _, p := range all {
		if p.Priority == models.PriorityVIP && p.Status != models.ProjectStatusCompleted && p.Status != models.ProjectStatusArchived {
			vipCount++
		}
		switch p.Status {
		case models.ProjectStatusActive:
			activeCount++
		case models.ProjectStatusWaitingClient:
			waitingClientCount++
		case models.ProjectStatusWaitingOrg:
			waitingOrgCount++
		case models.ProjectStatusWaitingPartner:
			waitingPartnerCount++
		}
	}

	queueMode := "FIFO"
	var s models.Setting
	if err := h.db.Where("key = ?", "workflow.queue_mode").First(&s).Error; err == nil {
		if v, ok := s.Value["value"].(string); ok && v != "" {
			queueMode = v
		}
	}

	sortProjectsByQueueMode(all, queueMode)

	topQueue := make([]models.Project, 0, 5)
	for _, p := range all {
		if p.Status != models.ProjectStatusCompleted && p.Status != models.ProjectStatusArchived {
			topQueue = append(topQueue, p)
			if len(topQueue) == 5 {
				break
			}
		}
	}

	// Today's events (for Dashboard "کارهای امروز")
	todayStr := time.Now().Format("2006-01-02")
	var todayEvents []models.CalendarEvent
	_ = h.db.Where("event_date = ?", todayStr).Preload("Project").Order("start_time ASC").Find(&todayEvents).Error

	return c.JSON(fiber.Map{
		"total_projects":  len(all),
		"active":          activeCount,
		"waiting_client":  waitingClientCount,
		"waiting_org":     waitingOrgCount,
		"waiting_partner": waitingPartnerCount,
		"vip":             vipCount,
		"queue_mode":      queueMode,
		"top_queue":       topQueue,
		"today_events":    todayEvents,
	})
}

type NotificationItem struct {
	ID           string `json:"id"`
	Type         string `json:"type"` // PARTNER_SUBMITTED | CLIENT_APPROVED | CLIENT_REVISION | CLIENT_DOC_UPLOADED | DRAFT_PENDING
	Title        string `json:"title"`
	Message      string `json:"message"`
	ProjectID    string `json:"project_id"`
	ProjectCode  string `json:"project_code"`
	ProjectTitle string `json:"project_title"`
	Href         string `json:"href"`
	CreatedAt    string `json:"created_at"`
}

func (h *DashboardHandler) getReadNotifMap() map[string]bool {
	res := make(map[string]bool)
	var s models.Setting
	if err := h.db.Where("key = ?", "notifications.read_ids").First(&s).Error; err == nil {
		if raw, ok := s.Value["value"].([]any); ok {
			for _, item := range raw {
				if id, ok := item.(string); ok && id != "" {
					res[id] = true
				}
			}
		}
	}
	return res
}

func (h *DashboardHandler) MarkNotificationRead(c *fiber.Ctx) error {
	id := c.Params("id")
	if id == "" {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه اعلان نامعتبر است"})
	}
	readMap := h.getReadNotifMap()
	readMap[id] = true
	ids := make([]string, 0, len(readMap))
	for k := range readMap {
		ids = append(ids, k)
	}
	_ = h.db.Save(&models.Setting{
		Key:   "notifications.read_ids",
		Value: models.JSONB{"value": ids},
	}).Error
	return c.JSON(fiber.Map{"ok": true})
}

func (h *DashboardHandler) Notifications(c *fiber.Ctx) error {
	readMap := h.getReadNotifMap()
	items := make([]NotificationItem, 0)

	// Build lookup map of projects (for folder titles and closed-project suppression)
	closedProjects := make(map[string]bool)
	projectMeta := make(map[string]struct{ Code, Title string })
	var allProjects []models.Project
	_ = h.db.Select("id, code, title, status").Find(&allProjects).Error
	for _, p := range allProjects {
		pid := p.ID.String()
		projectMeta[pid] = struct{ Code, Title string }{Code: p.Code, Title: p.Title}
		if p.Status == models.ProjectStatusCompleted || p.Status == models.ProjectStatusArchived {
			closedProjects[pid] = true
		}
	}

	// 1. Partner assignments submitted and awaiting architect review
	var submitted []models.PartnerAssignment
	_ = h.db.
		Where("status = ?", models.AssignSubmitted).
		Preload("Partner").
		Preload("Project").
		Order("submitted_at DESC, created_at DESC").
		Limit(10).
		Find(&submitted).Error
	for _, a := range submitted {
		pName := "مهندس همکار"
		pSpec := "مهندسی"
		if a.Partner != nil {
			if a.Partner.Name != "" {
				pName = a.Partner.Name
			}
			pSpec = partnerSpecialtyLabelFA(a.Partner.Specialty)
		}
		prjTitle := ""
		if a.Project != nil {
			prjTitle = a.Project.Code + " — " + a.Project.Title
		}
		items = append(items, NotificationItem{
			ID:        "pa-" + a.ID.String(),
			Type:      "PARTNER_SUBMITTED",
			Title:     "تحویل نقشه " + pSpec + " توسط " + pName,
			Message:   pName + " فایل «" + a.OutputFileName + "» را برای پروژه " + prjTitle + " تحویل داده است. برای بررسی و تایید کلیک کنید.",
			ProjectID: a.ProjectID.String(),
			Href:      "/admin/projects/" + a.ProjectID.String() + "?tab=partners",
			CreatedAt: a.CreatedAt.Format("2006-01-02 15:04"),
		})
	}

	// 2. Recent client revision requests & client doc/UTM uploads (green CLIENT_APPROVED notifications are hidden)
	var logs []models.AuditLog
	_ = h.db.
		Where("action IN ?", []string{"CLIENT_DOCUMENT_REVISION_REQUESTED", "CLIENT_DOC_UPLOADED"}).
		Order("created_at DESC").
		Limit(12).
		Find(&logs).Error
	for _, l := range logs {
		prjID, _ := l.MetaJSON["project_id"].(string)
		if l.Action == "CLIENT_DOC_UPLOADED" {
			docTitle, _ := l.MetaJSON["title"].(string)
			items = append(items, NotificationItem{
				ID:        "log-" + l.ID.String(),
				Type:      "CLIENT_DOC_UPLOADED",
				Title:     "مدرک / نقشه جدید ارسالی کارفرما",
				Message:   "کارفرما مدرک «" + docTitle + "» را بارگذاری کرد. برای بررسی و تایید کلیک کنید.",
				ProjectID: prjID,
				Href:      "/admin/projects/" + prjID + "?tab=documents",
				CreatedAt: l.CreatedAt.Format("2006-01-02 15:04"),
			})
			continue
		}
		reason, _ := l.MetaJSON["reason"].(string)
		msg := "کارفرما درخواست اصلاحیه نقشه ثبت کرد."
		if reason != "" {
			msg += " دلیل: " + reason
		}
		items = append(items, NotificationItem{
			ID:        "log-" + l.ID.String(),
			Type:      "CLIENT_REVISION",
			Title:     "درخواست اصلاحیه کارفرما",
			Message:   msg,
			ProjectID: prjID,
			Href:      "/admin/projects/" + prjID + "?tab=documents",
			CreatedAt: l.CreatedAt.Format("2006-01-02 15:04"),
		})
	}

	unread := make([]NotificationItem, 0, len(items))
	for _, it := range items {
		if !readMap[it.ID] && !closedProjects[it.ProjectID] {
			if pm, ok := projectMeta[it.ProjectID]; ok {
				it.ProjectCode = pm.Code
				it.ProjectTitle = pm.Title
			}
			unread = append(unread, it)
		}
	}
	return c.JSON(fiber.Map{"notifications": unread})
}
