package main

import (
	"fmt"
	"image"
	"image/color"
	"image/png"
	"log"
	"os"
	"path/filepath"
	"time"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/google/uuid"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func makeDemoPNG(path string, bg color.RGBA, accent color.RGBA, seed int) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	w, h := 900, 620
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			c := bg
			// Architectural grid lines
			if x%45 == 0 || y%45 == 0 {
				c = color.RGBA{R: 226, G: 232, B: 240, A: 255}
			}
			// Outer border
			if x < 24 || x > w-24 || y < 24 || y > h-24 {
				c = color.RGBA{R: 15, G: 23, B: 42, A: 255}
			}
			// Simulated building rooms
			if (x >= 100 && x <= 420 && (y == 120 || y == 121 || y == 360 || y == 361)) ||
				(y >= 120 && y <= 360 && (x == 100 || x == 101 || x == 420 || x == 421)) {
				c = accent
			}
			if (x >= 420 && x <= 780 && (y == 160+seed*10 || y == 161+seed*10 || y == 460 || y == 461)) ||
				(y >= 160+seed*10 && y <= 460 && (x == 420 || x == 421 || x == 780 || x == 781)) {
				c = accent
			}
			img.Set(x, y, c)
		}
	}
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close()
	return png.Encode(f, img)
}

func main() {
	cfg := config.Load()
	db, err := gorm.Open(postgres.Open(cfg.DatabaseURL), &gorm.Config{})
	if err != nil {
		log.Fatalf("connect db: %v", err)
	}
	if err := models.AutoMigrate(db); err != nil {
		log.Fatalf("automigrate: %v", err)
	}
	_ = models.SeedDefaultTemplates(db)
	_ = models.SeedSmsTemplates(db)

	log.Println("Wiping old demo/operational data (preserving OWNER & settings)...")
	tables := []string{
		"drawing_pins",
		"drawing_versions",
		"drawing_documents",
		"guest_share_links",
		"client_otp_sessions",
		"stamp_application_logs",
		"field_inspection_photos",
		"field_inspections",
		"partner_assignments",
		"partner_engineers",
		"draft_approval_items",
		"voice_notes",
		"sms_logs",
		"calendar_events",
		"project_steps",
		"projects",
		"portfolio_projects",
		"consultation_leads",
	}
	for _, t := range tables {
		_ = db.Exec("TRUNCATE TABLE " + t + " CASCADE").Error
	}
	_ = db.Where("role <> ?", models.RoleOwner).Delete(&models.User{}).Error

	// 1. Seed Team Members (password for all: 123456)
	pwHash, _ := bcrypt.GenerateFromPassword([]byte("123456"), bcrypt.DefaultCost)
	team := []models.User{
		{Name: "مهندس رضا مرادی", Username: "partner_eng", Phone: "09120001101", PasswordHash: string(pwHash), Role: models.RoleTechPartner, LicenseNo: "10-42-8812"},
		{Name: "خانم سارا احمدی", Username: "secretary", Phone: "09120001102", PasswordHash: string(pwHash), Role: models.RoleSecretary},
		{Name: "علی حسینی", Username: "intern", Phone: "09120001103", PasswordHash: string(pwHash), Role: models.RoleIntern},
	}
	for i := range team {
		_ = db.Create(&team[i]).Error
	}
	var owner models.User
	_ = db.Where("role = ?", models.RoleOwner).First(&owner).Error

	// 2. Seed Partner Engineers
	partners := []models.PartnerEngineer{
		{Name: "مهندس کامران جلالی", Phone: "09121111001", Specialty: models.SpecStructural, LicenseNo: "ST-4421", Notes: "سازه بتنی و فلزی"},
		{Name: "مهندس مریم نوری", Phone: "09121111002", Specialty: models.SpecMechanical, LicenseNo: "ME-2104", Notes: "تاسیسات حرارتی و برودتی"},
		{Name: "مهندس حمید کریمی", Phone: "09121111003", Specialty: models.SpecElectrical, LicenseNo: "EL-3902", Notes: "برق ساختمان و هوشمندسازی"},
		{Name: "مهندس سعید فرهادی", Phone: "09121111004", Specialty: models.SpecSurvey, LicenseNo: "SV-1029", Notes: "نقشه‌برداری UTM"},
		{Name: "مهندس بهرام صمدی", Phone: "09121111005", Specialty: models.SpecSoil, LicenseNo: "SL-5581", Notes: "آزمایشگاه مکانیک خاک"},
	}
	for i := range partners {
		_ = db.Create(&partners[i]).Error
	}

	// Fetch templates
	var tpls []models.WorkflowTemplate
	_ = db.Preload("Steps", func(db *gorm.DB) *gorm.DB { return db.Order("order_index ASC") }).Find(&tpls).Error
	tplBySlug := map[string]models.WorkflowTemplate{}
	for _, t := range tpls {
		tplBySlug[t.Slug] = t
	}

	// 3. Seed 10 realistic Projects stuck at different stages
	type prjSpec struct {
		code, title, client, nid, phone, addr, usage, slug string
		area                                                float64
		floors, stuckIdx                                    int
		status                                              models.ProjectStatus
		ball                                                models.OwnerRole
		prio                                                models.ProjectPriority
		daysAgo                                             int
	}
	specs := []prjSpec{
		{"PRJ-1405-001", "مسکونی ۵ طبقه خیابان ولیعصر", "محمدرضا قاسمی", "0012345601", "09123000001", "تهران، ولیعصر، کوچه نسترن", "مسکونی", "residential_5", 320, 5, 0, models.ProjectStatusWaitingOrg, models.OwnerOrg, models.PriorityVIP, 24},
		{"PRJ-1405-002", "آپارتمان ۶ طبقه سعادت‌آباد", "زهرا موسوی", "0012345602", "09123000002", "سعادت‌آباد، بلوار سرو", "مسکونی", "residential_5", 410, 6, 1, models.ProjectStatusWaitingPartner, models.OwnerPartner, models.PriorityNormal, 20},
		{"PRJ-1405-003", "مجتمع مسکونی نیاوران", "امیرحسین توکلی", "0012345603", "09123000003", "نیاوران، خیابان باهنر", "مسکونی", "residential_5", 560, 5, 2, models.ProjectStatusActive, models.OwnerOffice, models.PriorityVIP, 18},
		{"PRJ-1405-004", "ویلای مدرن لواسان", "فرهاد نادری", "0012345604", "09123000004", "لواسان، شهرک گلستان", "ویلایی", "villa", 480, 2, 2, models.ProjectStatusWaitingClient, models.OwnerClient, models.PriorityNormal, 16},
		{"PRJ-1405-005", "بازسازی واحد تجاری ونک", "الهام شریفی", "0012345605", "09123000005", "میدان ونک، خیابان گاندی", "تجاری", "renovation", 190, 1, 3, models.ProjectStatusWaitingClient, models.OwnerClient, models.PriorityNormal, 14},
		{"PRJ-1405-006", "نظارت پروژه اسکلت پونک", "مهدی اکبری", "0012345606", "09123000006", "پونک، بلوار عدل", "مسکونی", "supervision", 350, 4, 2, models.ProjectStatusOnHold, models.OwnerClient, models.PriorityVIP, 11},
		{"PRJ-1405-007", "طراحی فاز ۲ مسکونی جردن", "نیما رحیمی", "0012345607", "09123000007", "جردن، کوچه آرش", "مسکونی", "residential_5", 290, 5, 5, models.ProjectStatusActive, models.OwnerOffice, models.PriorityNormal, 9},
		{"PRJ-1405-008", "بازسازی کلینیک دندانپزشکی", "دکتر آرش ملکی", "0012345608", "09123000008", "شریعتی، قلهک", "تجاری", "renovation", 140, 1, 4, models.ProjectStatusActive, models.OwnerOffice, models.PriorityNormal, 7},
		{"PRJ-1405-009", "ویلای دوبلکس دماوند", "سمیرا صادقی", "0012345609", "09123000009", "دماوند، آبسرد", "ویلایی", "villa", 310, 2, 3, models.ProjectStatusWaitingPartner, models.OwnerPartner, models.PriorityNormal, 5},
		{"PRJ-1405-010", "پروژه تکمیل‌شده مرزداران", "حسین کاظمی", "0012345610", "09123000010", "مرزداران، بلوار ایثار", "مسکونی", "supervision", 260, 4, 99, models.ProjectStatusCompleted, models.OwnerOffice, models.PriorityNormal, 35},
	}

	now := time.Now()
	createdProjects := make([]models.Project, 0, len(specs))

	for i, sp := range specs {
		tpl := tplBySlug[sp.slug]
		due := now.AddDate(0, 0, 25-i*2)
		createdAt := now.AddDate(0, 0, -sp.daysAgo)
		var tplID *uuid.UUID
		if tpl.ID != uuid.Nil {
			idCopy := tpl.ID
			tplID = &idCopy
		}
		p := models.Project{
			Code:             sp.code,
			Title:            sp.title,
			ClientName:       sp.client,
			ClientNationalID: sp.nid,
			ClientPhone:      sp.phone,
			Address:          sp.addr,
			AreaSqm:          sp.area,
			Floors:           sp.floors,
			UsageType:        sp.usage,
			TemplateID:       tplID,
			Status:           sp.status,
			Priority:         sp.prio,
			ManualOrder:      i + 1,
			BallInCourt:      sp.ball,
			DueDate:          &due,
			AccessToken:      fmt.Sprintf("demo-lobby-token-%02d", i+1),
			CreatedAt:        createdAt,
			UpdatedAt:        now.AddDate(0, 0, -((i % 5) + 1)),
		}
		if err := db.Create(&p).Error; err != nil {
			log.Fatalf("create project %s: %v", sp.code, err)
		}

		totalW, doneW := 0, 0
		for si, ts := range tpl.Steps {
			totalW += ts.WeightPercent
			stStatus := models.StepStatusPending
			if sp.stuckIdx == 99 || si < sp.stuckIdx {
				stStatus = models.StepStatusCompleted
				doneW += ts.WeightPercent
			} else if si == sp.stuckIdx {
				switch sp.ball {
				case models.OwnerClient:
					stStatus = models.StepStatusWaitingClient
				case models.OwnerOrg:
					stStatus = models.StepStatusWaitingOrg
				case models.OwnerPartner:
					stStatus = models.StepStatusWaitingPartner
				default:
					stStatus = models.StepStatusInProgress
				}
			}
			ps := models.ProjectStep{
				ProjectID:              p.ID,
				Title:                  ts.Title,
				OrderIndex:             ts.OrderIndex,
				WeightPercent:          ts.WeightPercent,
				EstimatedDays:          ts.EstimatedDays,
				IsParallel:             ts.IsParallel,
				Status:                 stStatus,
				BallInCourt:            ts.DefaultOwnerRole,
				RequiresClientApproval: ts.RequiresClientApproval,
				RequiresFile:           ts.RequiresFile,
				Note:                   "یادداشت نمونه برای پیگیری مرحله",
				InternalNote:           "یادداشت محرمانه داخلی دفتر فنی",
			}
			_ = db.Create(&ps).Error
		}
		if totalW > 0 {
			p.ProgressPercent = (doneW * 100) / totalW
		}
		_ = db.Save(&p).Error

		// Create 2 sample PNG versions for inline DrawingViewer + Pins + Before/After slider
		v1Key := fmt.Sprintf("demo/prj-%02d-v1.png", i+1)
		v2Key := fmt.Sprintf("demo/prj-%02d-v2.png", i+1)
		_ = makeDemoPNG(filepath.Join(cfg.LocalUploadDir, v1Key), color.RGBA{255, 255, 255, 255}, color.RGBA{5, 150, 105, 255}, i)
		_ = makeDemoPNG(filepath.Join(cfg.LocalUploadDir, v2Key), color.RGBA{248, 250, 252, 255}, color.RGBA{37, 99, 235, 255}, i+2)

		doc := models.DrawingDocument{
			ProjectID:     p.ID,
			Title:         fmt.Sprintf("پلان معماری %s", sp.title),
			Category:      models.CatPlan,
			Visibility:    models.VisClient,
			RevisionCount: 1,
			Status:        models.DocPendingReview,
			CreatedBy:     &owner.ID,
		}
		if sp.status == models.ProjectStatusCompleted {
			doc.Status = models.DocApproved
		}
		_ = db.Create(&doc).Error

		v1 := models.DrawingVersion{
			DocumentID:    doc.ID,
			VersionNumber: 1,
			Label:         "نسخه ۱ - طرح اولیه",
			FileKey:       v1Key,
			FileName:      fmt.Sprintf("%s-plan-v1.png", sp.code),
			FileExt:       "PNG",
			MimeType:      "image/png",
			FileSize:      42500,
			Status:        models.VerRejected,
			ReviewNote:    "لطفاً عرض راهرو اصلاح شود",
		}
		v2 := models.DrawingVersion{
			DocumentID:    doc.ID,
			VersionNumber: 2,
			Label:         "نسخه ۲ - اصلاحیه کارفرما",
			FileKey:       v2Key,
			FileName:      fmt.Sprintf("%s-plan-v2.png", sp.code),
			FileExt:       "PNG",
			MimeType:      "image/png",
			FileSize:      45100,
			Status:        models.VerPending,
		}
		_ = db.Create(&v1).Error
		_ = db.Create(&v2).Error
		doc.CurrentVersionID = &v2.ID
		_ = db.Save(&doc).Error

		// Pins on v2
		_ = db.Create(&models.DrawingPin{
			VersionID:  v2.ID,
			PinNumber:  1,
			PageNumber: 1,
			XPercent:   28.5,
			YPercent:   34.0,
			Comment:    "ابعاد آشپزخانه ۳۰ سانت بزرگ‌تر شود",
			AuthorType: "CLIENT",
			AuthorName: sp.client,
		}).Error
		_ = db.Create(&models.DrawingPin{
			VersionID:  v2.ID,
			PinNumber:  2,
			PageNumber: 1,
			XPercent:   66.2,
			YPercent:   58.5,
			Comment:    "نورگیری اتاق شمالی بررسی و اصلاح شد",
			AuthorType: "STAFF",
			AuthorName: "دفتر فنی",
		}).Error

		// Share link for contractor
		exp := now.AddDate(0, 0, 7)
		_ = db.Create(&models.GuestShareLink{
			ProjectID: p.ID,
			Token:     fmt.Sprintf("demo-guest-token-%02d", i+1),
			Label:     "لینک مجری اسکلت و سفت‌کاری",
			ExpiresAt: &exp,
		}).Error

		// Partner Assignment for several projects
		if i < len(partners) {
			pa := models.PartnerAssignment{
				ProjectID:   p.ID,
				PartnerID:   partners[i].ID,
				AccessToken: fmt.Sprintf("demo-partner-token-%02d", i+1),
				Status:      models.AssignAssigned,
				DueDate:     &due,
				ManagerNote: fmt.Sprintf("لطفاً محاسبات %s پروژه %s را بارگذاری کنید.", partners[i].Specialty, sp.code),
			}
			if i == 1 || i == 4 {
				pa.Status = models.AssignSubmitted
				pa.OutputFileName = "output-structural.pdf"
				nowT := now
				pa.SubmittedAt = &nowT
			}
			_ = db.Create(&pa).Error
		}

		// Sample Draft Approval item
		if i < 3 {
			_ = db.Create(&models.DraftApprovalItem{
				ProjectID:         &p.ID,
				SubmittedByUserID: &team[2].ID,
				ItemType:          "DOCUMENT_VERSION",
				Status:            "PENDING",
				PayloadJSON:       models.JSONB{"note": "پیش‌نویس ارسالی کارآموز منتظر تایید مدیر"},
			}).Error
		}

		// Sample Field Inspection
		if i%2 == 0 {
			st := models.InspectionApprovedContinue
			if sp.status == models.ProjectStatusOnHold {
				st = models.InspectionRejectedFixRequired
			}
			_ = db.Create(&models.FieldInspection{
				ProjectID:       p.ID,
				InspectorUserID: owner.ID,
				Status:          st,
				Summary:         "بازدید کارگاهی انجام شد؛ وضعیت آرماتوربندی و فاصله خاموت‌ها بررسی گردید.",
			}).Error
		}

		createdProjects = append(createdProjects, p)
	}

	// 4. Calendar Events (including a conflict day with 3 visits!)
	today := now.Format("2006-01-02")
	tomorrow := now.AddDate(0, 0, 1).Format("2006-01-02")
	calEvents := []models.CalendarEvent{
		{ProjectID: &createdProjects[0].ID, Title: "بازدید فونداسیون ولیعصر", EventType: models.EventVisit, EventDate: today, StartTime: "09:30"},
		{ProjectID: &createdProjects[1].ID, Title: "ددلاین نقشه سازه سعادت‌آباد", EventType: models.EventDeadline, EventDate: today, StartTime: "13:00"},
		{ProjectID: &createdProjects[5].ID, Title: "بازدید رفع ایراد پونک", EventType: models.EventVisit, EventDate: today, StartTime: "16:00"},
		{ProjectID: &createdProjects[3].ID, Title: "جلسه نهایی پلان ویلا لواسان", EventType: models.EventMeeting, EventDate: tomorrow, StartTime: "11:00"},
	}
	for _, ev := range calEvents {
		_ = db.Create(&ev).Error
	}

	// 5. Portfolio Projects & Consultation Leads
	pfItems := []models.PortfolioProject{
		{Title: "ساختمان مسکونی مدرن فرشته", Category: "RESIDENTIAL", AreaSqm: 620, Floors: 6, CityDistrict: "تهران - فرشته", YearLabel: "1404", Summary: "طراحی معماری، سازه و نظارت کامل پروژه لوکس مسکونی.", IsFeatured: true, IsPublished: true},
		{Title: "ویلای سنگی دماوند", Category: "VILLA", AreaSqm: 410, Floors: 2, CityDistrict: "دماوند - جابان", YearLabel: "1403", Summary: "ویلای مدرن دوبلکس با استخر چهارفصل و محوطه‌سازی.", IsFeatured: true, IsPublished: true},
		{Title: "بازسازی دفتر مرکزی ونک", Category: "RENOVATION", AreaSqm: 240, Floors: 1, CityDistrict: "تهران - ونک", YearLabel: "1404", Summary: "بازسازی کامل اداری با پارتیشن‌بندی شیشه‌ای و نورپردازی خطی.", IsFeatured: false, IsPublished: true},
	}
	for _, pf := range pfItems {
		_ = db.Create(&pf).Error
	}

	leads := []models.ConsultationLead{
		{FullName: "مهسا فرزانه", Phone: "09128881122", UsageType: "مسکونی", AreaSqm: 280, CityDistrict: "پاسداران", Message: "نیاز به طراحی و اخذ پروانه ۴ طبقه دارم.", Status: "NEW"},
		{FullName: "پژمان رستمی", Phone: "09127773344", UsageType: "ویلایی", AreaSqm: 350, CityDistrict: "کردان", Message: "برآورد هزینه طراحی ویلا مدرن", Status: "CONTACTED"},
	}
	for _, l := range leads {
		_ = db.Create(&l).Error
	}

	// 6. Sample SMS Logs
	smsTime := now.Add(-2 * time.Hour)
	smsLogs := []models.SmsLog{
		{ProjectID: &createdProjects[0].ID, RecipientPhone: "09123000001", RecipientType: "CLIENT", EventKey: "PROJECT_CREATED", Status: "SENT", ProviderRef: "MOCK-SEED-1", SentAt: &smsTime},
		{ProjectID: &createdProjects[1].ID, RecipientPhone: "09121111001", RecipientType: "PARTNER", EventKey: "PARTNER_ASSIGNED", Status: "SENT", ProviderRef: "MOCK-SEED-2", SentAt: &smsTime},
	}
	for _, sl := range smsLogs {
		_ = db.Create(&sl).Error
	}

	log.Println("✅ Demo seed completed successfully!")
}
