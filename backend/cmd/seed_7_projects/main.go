package main

import (
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"log"
	"time"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func randToken() string {
	b := make([]byte, 24)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func ptrTime(t time.Time) *time.Time { return &t }

func main() {
	cfg := config.Load()
	db, err := gorm.Open(postgres.Open(cfg.DatabaseURL), &gorm.Config{})
	if err != nil {
		log.Fatalf("db connect error: %v", err)
	}

	// 1. Clean all project-related tables (keep settings, OWNER user, templates, sms_templates, license)
	tables := []string{
		"drawing_pins",
		"stamp_application_logs",
		"drawing_versions",
		"drawing_documents",
		"guest_share_links",
		"client_otp_sessions",
		"field_inspection_photos",
		"field_inspections",
		"draft_approval_items",
		"partner_assignments",
		"voice_notes",
		"sms_logs",
		"project_payments",
		"project_contracts",
		"calendar_events",
		"portfolio_projects",
		"project_steps",
		"projects",
	}
	for _, tbl := range tables {
		if err := db.Exec("DELETE FROM " + tbl).Error; err != nil {
			log.Printf("warn delete %s: %v", tbl, err)
		}
	}

	// 2. Ensure 1 TECH_PARTNER + 1 INTERN exist with password 123456
	passHash, _ := bcrypt.GenerateFromPassword([]byte("123456"), bcrypt.DefaultCost)
	upsertStaff := func(username, name, phone, licenseNo string, role models.UserRole) {
		var u models.User
		if err := db.Where("username = ?", username).First(&u).Error; err == nil {
			u.Name = name
			u.Phone = phone
			u.Role = role
			u.LicenseNo = licenseNo
			u.PasswordHash = string(passHash)
			_ = db.Save(&u).Error
		} else {
			_ = db.Create(&models.User{
				Name:         name,
				Username:     username,
				Phone:        phone,
				PasswordHash: string(passHash),
				Role:         role,
				LicenseNo:    licenseNo,
			}).Error
		}
	}
	// Remove old e2e_intern if present so staff list stays clean
	_ = db.Where("username = ?", "e2e_intern").Delete(&models.User{}).Error
	upsertStaff("sahar", "مهندس سحر احمدی", "09932388680", "10-42-88412", models.RoleTechPartner)
	upsertStaff("intern1", "امیرحسین مرادی (کارآموز)", "09129990009", "", models.RoleIntern)

	var owner models.User
	_ = db.Where("role = ?", models.RoleOwner).First(&owner).Error

	// 3. Load primary 12-step residential template (fallback to first template)
	var tpl models.WorkflowTemplate
	if err := db.Preload("Steps", func(tx *gorm.DB) *gorm.DB {
		return tx.Order("order_index ASC")
	}).Where("is_active = ?", true).Order("created_at ASC").First(&tpl).Error; err != nil {
		log.Fatalf("no active template found: %v", err)
	}

	now := time.Now()
	today := time.Date(now.Year(), now.Month(), now.Day(), 10, 0, 0, 0, now.Location())

	type paymentSeed struct {
		Title   string
		Amount  int64
		Status  string // PAID | PENDING
		DueDays int    // offset from today
		Note    string
	}
	type projectSeed struct {
		Code           string
		Title          string
		ClientName     string
		ClientNID      string
		ClientPhone    string
		Address        string
		AreaSqm        float64
		Floors         int
		UsageType      string
		Priority       models.ProjectPriority
		CompletedCount int // how many steps completed (out of len(tpl.Steps))
		ActiveStatus   models.StepStatus
		ActiveBall     models.OwnerRole
		ProjectStatus  models.ProjectStatus
		ContractAmount int64
		ContractNote   string
		Payments       []paymentSeed
	}

	seeds := []projectSeed{
		{
			Code:           "PRJ-1405-001",
			Title:          "طراحی و اجرای ویلای مدرن دوطبقه لواسان",
			ClientName:     "مهرداد فرهادی",
			ClientNID:      "0071234501",
			ClientPhone:    "09121110001",
			Address:        "لواسان، بلوار امام خمینی، کوچه نسترن پلاک ۱۲",
			AreaSqm:        420,
			Floors:         2,
			UsageType:      "ویلایی",
			Priority:       models.PriorityVIP,
			CompletedCount: len(tpl.Steps), // 100% completed!
			ActiveStatus:   models.StepStatusCompleted,
			ActiveBall:     models.OwnerOffice,
			ProjectStatus:  models.ProjectStatusCompleted,
			ContractAmount: 114058140,
			ContractNote:   "تسویه نقدی کامل هنگام عقد قرارداد (تعرفه ۱۴۰۵/۰۵/۲۴ گروه الف)",
			Payments: []paymentSeed{
				{Title: "پرداخت نقدی کامل قرارداد", Amount: 114058140, Status: "PAID", DueDays: -25, Note: "واریز نقدی یکجا — شماره پیگیری ۸۸۴۹۲۱"},
			},
		},
		{
			Code:           "PRJ-1405-002",
			Title:          "ساختمان مسکونی ۵ طبقه خیابان سعادت‌آباد",
			ClientName:     "رضا کاظمی",
			ClientNID:      "0071234502",
			ClientPhone:    "09121110002",
			Address:        "تهران، سعادت‌آباد، میدان کاج، خیابان ششم پلاک ۲۴",
			AreaSqm:        1250,
			Floors:         5,
			UsageType:      "مسکونی",
			Priority:       models.PriorityVIP,
			CompletedCount: 3, // Step 4 (تایید کارفرما) in progress
			ActiveStatus:   models.StepStatusWaitingClient,
			ActiveBall:     models.OwnerClient,
			ProjectStatus:  models.ProjectStatusWaitingClient,
			ContractAmount: 432037625,
			ContractNote:   "قرارداد ۵ قسطه (تعرفه طراحی ۱۴۰۵/۰۵/۲۴ گروه ب)",
			Payments: []paymentSeed{
				{Title: "قسط اول (پیش‌پرداخت عقد قرارداد)", Amount: 86407525, Status: "PAID", DueDays: -30, Note: "واریز کارت‌به‌کارت"},
				{Title: "قسط دوم (تحویل فاز ۱ معماری)", Amount: 86407525, Status: "PAID", DueDays: -10, Note: "چک صیادی وصول‌شده"},
				{Title: "قسط سوم (پس از تایید کارفرما)", Amount: 86407525, Status: "PENDING", DueDays: 5, Note: "سررسید ۵ روز آینده"},
				{Title: "قسط چهارم (تحویل نقشه‌های ۴ رشته)", Amount: 86407525, Status: "PENDING", DueDays: 20, Note: "سررسید ۲۰ روز آینده"},
				{Title: "قسط پنجم (تسویه و صدور پروانه)", Amount: 86407525, Status: "PENDING", DueDays: 45, Note: "سررسید ۴۵ روز آینده"},
			},
		},
		{
			Code:           "PRJ-1405-003",
			Title:          "مجتمع تجاری-مسکونی بلوار میرداماد",
			ClientName:     "حسین رضایی",
			ClientNID:      "0071234503",
			ClientPhone:    "09121110003",
			Address:        "اصفهان، بلوار میرداماد، نبش کوچه ۱۴",
			AreaSqm:        2400,
			Floors:         7,
			UsageType:      "تجاری-مسکونی",
			Priority:       models.PriorityNormal,
			CompletedCount: 7, // Step 8 (طراحی رشته سازه) waiting partner
			ActiveStatus:   models.StepStatusWaitingPartner,
			ActiveBall:     models.OwnerPartner,
			ProjectStatus:  models.ProjectStatusWaitingPartner,
			ContractAmount: 936164640,
			ContractNote:   "قرارداد ۳ قسطه (تعرفه طراحی ۱۴۰۵/۰۵/۲۴ گروه ج)",
			Payments: []paymentSeed{
				{Title: "قسط اول (پیش‌پرداخت)", Amount: 312054880, Status: "PAID", DueDays: -20, Note: "واریز پایا"},
				{Title: "قسط دوم (شروع محاسبات سازه)", Amount: 312054880, Status: "PENDING", DueDays: 7, Note: "سررسید ۷ روز آینده"},
				{Title: "قسط سوم (تحویل نهایی)", Amount: 312054880, Status: "PENDING", DueDays: 35, Note: "هنگام تحویل پروانه"},
			},
		},
		{
			Code:           "PRJ-1405-004",
			Title:          "ساختمان اداری-مسکونی چهارباغ بالا",
			ClientName:     "مریم شریفی",
			ClientNID:      "0071234504",
			ClientPhone:    "09121110004",
			Address:        "اصفهان، چهارباغ بالا، روبروی مجتمع پارک پلاک ۸۸",
			AreaSqm:        980,
			Floors:         4,
			UsageType:      "اداری",
			Priority:       models.PriorityNormal,
			CompletedCount: 4, // Step 5 (تاییدیه شهرداری) waiting org
			ActiveStatus:   models.StepStatusWaitingOrg,
			ActiveBall:     models.OwnerOrg,
			ProjectStatus:  models.ProjectStatusWaitingOrg,
			ContractAmount: 338717498,
			ContractNote:   "قرارداد ۳ قسطه (تعرفه ۱۴۰۵/۰۵/۲۴ گروه ب)",
			Payments: []paymentSeed{
				{Title: "قسط اول (پیش‌پرداخت)", Amount: 112905832, Status: "PAID", DueDays: -18, Note: "تسویه شد"},
				{Title: "قسط دوم (تاییدیه شهرداری)", Amount: 112905833, Status: "PENDING", DueDays: 10, Note: "سررسید ۱۰ روز آینده"},
				{Title: "قسط سوم (تسویه نهایی)", Amount: 112905833, Status: "PENDING", DueDays: 40, Note: "پس از صدور پروانه"},
			},
		},
		{
			Code:           "PRJ-1405-005",
			Title:          "ساختمان مسکونی ۳ طبقه خیابان نظر شرقی",
			ClientName:     "علی‌اکبر حسینی",
			ClientNID:      "0071234505",
			ClientPhone:    "09121110005",
			Address:        "اصفهان، خیابان نظر شرقی، کوچه کلیسا پلاک ۹",
			AreaSqm:        540,
			Floors:         3,
			UsageType:      "مسکونی",
			Priority:       models.PriorityNormal,
			CompletedCount: 1, // Step 2 (نقشه‌برداری UTM) waiting client
			ActiveStatus:   models.StepStatusWaitingClient,
			ActiveBall:     models.OwnerClient,
			ProjectStatus:  models.ProjectStatusWaitingClient,
			ContractAmount: 186640254,
			ContractNote:   "قرارداد ۲ قسطه (تعرفه ۱۴۰۵/۰۵/۲۴ گروه ب)",
			Payments: []paymentSeed{
				{Title: "قسط اول (شروع پرونده)", Amount: 93320127, Status: "PAID", DueDays: -6, Note: "پرداخت شد"},
				{Title: "قسط دوم (تحویل نقشه‌ها)", Amount: 93320127, Status: "PENDING", DueDays: 12, Note: "سررسید ۱۲ روز آینده"},
			},
		},
		{
			Code:           "PRJ-1405-006",
			Title:          "سوله صنعتی و انبار شهرک صنعتی جی",
			ClientName:     "شرکت فولاد سپهر",
			ClientNID:      "1026045678",
			ClientPhone:    "09121110006",
			Address:        "اصفهان، شهرک صنعتی جی، خیابان پنجم پلاک ۴۴",
			AreaSqm:        1800,
			Floors:         1,
			UsageType:      "سوله",
			Priority:       models.PriorityNormal,
			CompletedCount: 2, // Step 3 (طراحی فاز ۱ معماری) active in office
			ActiveStatus:   models.StepStatusInProgress,
			ActiveBall:     models.OwnerOffice,
			ProjectStatus:  models.ProjectStatusActive,
			ContractAmount: 622134180,
			ContractNote:   "قرارداد ۳ قسطه شرکت حقوقی (تعرفه ۱۴۰۵/۰۵/۲۴ گروه ب)",
			Payments: []paymentSeed{
				{Title: "قسط اول (پیش‌پرداخت)", Amount: 207378060, Status: "PAID", DueDays: -12, Note: "واریز حساب شرکتی"},
				{Title: "قسط دوم (تایید پلان سوله)", Amount: 207378060, Status: "PENDING", DueDays: 4, Note: "سررسید ۴ روز آینده"},
				{Title: "قسط سوم (تحویل سازه و پروانه)", Amount: 207378060, Status: "PENDING", DueDays: 28, Note: "سررسید ۲۸ روز آینده"},
			},
		},
		{
			Code:           "PRJ-1405-007",
			Title:          "بازسازی و طراحی داخلی پنت‌هاوس الهیه",
			ClientName:     "نسترن جلالی",
			ClientNID:      "0071234507",
			ClientPhone:    "09121110007",
			Address:        "تهران، الهیه، خیابان فرشته، برج رز طبقه ۱۲",
			AreaSqm:        310,
			Floors:         1,
			UsageType:      "بازسازی",
			Priority:       models.PriorityVIP,
			CompletedCount: len(tpl.Steps) - 1, // Last step (صدور پروانه / تحویل نهایی)
			ActiveStatus:   models.StepStatusInProgress,
			ActiveBall:     models.OwnerOffice,
			ProjectStatus:  models.ProjectStatusActive,
			ContractAmount: 84185770,
			ContractNote:   "قرارداد ۲ قسطه (تعرفه ۱۴۰۵/۰۵/۲۴ گروه الف)",
			Payments: []paymentSeed{
				{Title: "قسط اول (شروع طراحی)", Amount: 42092885, Status: "PAID", DueDays: -22, Note: "واریز شد"},
				{Title: "قسط دوم (تسویه تحویل نهایی)", Amount: 42092885, Status: "PENDING", DueDays: 3, Note: "سررسید ۳ روز آینده"},
			},
		},
	}

	createdIDs := make([]uuid.UUID, 0, len(seeds))

	for idx, s := range seeds {
		due := today.AddDate(0, 0, 20+idx*10)
		p := models.Project{
			Code:             s.Code,
			Title:            s.Title,
			ClientName:       s.ClientName,
			ClientNationalID: s.ClientNID,
			ClientPhone:      s.ClientPhone,
			Address:          s.Address,
			AreaSqm:          s.AreaSqm,
			Floors:           s.Floors,
			UsageType:        s.UsageType,
			TemplateID:       &tpl.ID,
			Status:           s.ProjectStatus,
			Priority:         s.Priority,
			ManualOrder:      idx + 1,
			BallInCourt:      s.ActiveBall,
			DueDate:          &due,
			AccessToken:      randToken(),
		}
		if err := db.Create(&p).Error; err != nil {
			log.Fatalf("create project %s failed: %v", s.Code, err)
		}
		createdIDs = append(createdIDs, p.ID)

		// Copy template steps & compute exact progress %
		totalW, doneW := 0, 0
		for i, ts := range tpl.Steps {
			totalW += ts.WeightPercent
			st := models.StepStatusPending
			var compAt *time.Time
			ball := ts.DefaultOwnerRole
			if i < s.CompletedCount {
				st = models.StepStatusCompleted
				compAt = ptrTime(today.AddDate(0, 0, -(s.CompletedCount - i)))
				doneW += ts.WeightPercent
			} else if i == s.CompletedCount {
				st = s.ActiveStatus
				ball = s.ActiveBall
			}
			stepDue := today.AddDate(0, 0, (i+1)*5)
			_ = db.Create(&models.ProjectStep{
				ProjectID:              p.ID,
				Title:                  ts.Title,
				Description:            ts.Description,
				OrderIndex:             ts.OrderIndex,
				WeightPercent:          ts.WeightPercent,
				EstimatedDays:          ts.EstimatedDays,
				IsParallel:             ts.IsParallel,
				Status:                 st,
				BallInCourt:            ball,
				RequiresClientApproval: ts.RequiresClientApproval,
				RequiresFile:           ts.RequiresFile,
				DueDate:                &stepDue,
				CompletedAt:            compAt,
			}).Error
		}
		pct := 0
		if totalW > 0 {
			pct = (doneW * 100) / totalW
		}
		_ = db.Model(&models.Project{}).Where("id = ?", p.ID).Update("progress_percent", pct).Error

		// Create Contract & Payments
		_ = db.Create(&models.ProjectContract{
			ProjectID:   p.ID,
			TotalAmount: s.ContractAmount,
			Currency:    "تومان",
			Notes:       s.ContractNote,
		}).Error

		for _, pm := range s.Payments {
			d := today.AddDate(0, 0, pm.DueDays)
			var paidAt *time.Time
			if pm.Status == "PAID" {
				paidAt = &d
			}
			_ = db.Create(&models.ProjectPayment{
				ProjectID:   p.ID,
				Title:       pm.Title,
				Amount:      pm.Amount,
				DueDate:     &d,
				PaidAt:      paidAt,
				Status:      pm.Status,
				ReceiptNote: pm.Note,
			}).Error
		}
	}

	// 4. Create 10 upcoming CalendarEvent reminders across the next 10 days (Today .. +10d)
	reminders := []struct {
		ProjIdx   int
		Title     string
		Type      models.CalendarEventType
		DayOffset int
		Start     string
		End       string
		Notes     string
	}{
		{1, "پیگیری تایید پلان فاز ۱ — ساختمان سعادت‌آباد", models.EventMeeting, 0, "10:30", "11:30", "تماس با آقای کاظمی برای تایید نهایی پلان در لابی"},
		{6, "بازدید نهایی تحویل پنت‌هاوس الهیه", models.EventVisit, 1, "11:00", "12:30", "کنترل جزئیات اجرایی و تسویه نهایی"},
		{5, "جلسه بررسی پلان سوله شهرک صنعتی جی", models.EventMeeting, 2, "09:30", "10:30", "هماهنگی دهانه سازه با نماینده شرکت فولاد سپهر"},
		{6, "سررسید قسط تسویه پنت‌هاوس الهیه", models.EventDeadline, 3, "10:00", "10:30", "یادآوری واریز ۴۲,۰۹۲,۸۸۵ تومان"},
		{5, "سررسید قسط دوم سوله شهرک صنعتی جی", models.EventDeadline, 4, "10:00", "10:30", "یادآوری واریز قسط دوم (۲۰۷,۳۷۸,۰۶۰ تومان)"},
		{1, "سررسید قسط سوم (۵ قسطه) — سعادت‌آباد", models.EventDeadline, 5, "10:00", "10:30", "یادآوری قسط سوم آقای کاظمی (۸۶,۴۰۷,۵۲۵ تومان)"},
		{4, "پیگیری آپلود نقشه UTM — خیابان نظر شرقی", models.EventVisit, 6, "14:00", "15:00", "بازدید زمین و کنترل نقشه برداری"},
		{2, "تحویل دفترچه محاسبات سازه — میرداماد + سررسید قسط دوم", models.EventDeadline, 7, "12:00", "13:00", "دریافت خروجی همکار سازه و پیگیری قسط دوم"},
		{3, "مراجعه به شهرداری جهت تاییدیه — چهارباغ بالا", models.EventOrgReview, 8, "08:30", "10:30", "پیگیری پرونده خانم شریفی در منطقه"},
		{3, "سررسید قسط دوم — ساختمان چهارباغ بالا", models.EventDeadline, 10, "10:00", "10:30", "یادآوری واریز قسط دوم (۱۱۲,۹۰۵,۸۳۳ تومان)"},
	}

	for _, r := range reminders {
		pid := createdIDs[r.ProjIdx]
		_ = db.Create(&models.CalendarEvent{
			ProjectID: &pid,
			Title:     r.Title,
			EventType: r.Type,
			EventDate: today.AddDate(0, 0, r.DayOffset).Format("2006-01-02"),
			StartTime: r.Start,
			EndTime:   r.End,
			Notes:     r.Notes,
			CreatedBy: &owner.ID,
		}).Error
	}

	fmt.Printf("Seed complete: %d projects, 2 staff (sahar + intern1), %d upcoming reminders (0..+10 days).\n", len(createdIDs), len(reminders))
}
