package models

import (
	"log"

	"gorm.io/gorm"
)

// SeedDefaultTemplates is idempotent: it populates the 4 default system templates
// only when workflow_templates is empty, honoring workflow.templates from settings.
func SeedDefaultTemplates(db *gorm.DB) error {
	var count int64
	if err := db.Model(&WorkflowTemplate{}).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	activeSet := map[string]bool{
		"residential_5": true,
		"supervision":   true,
		"renovation":    true,
		"villa":         true,
	}

	var setting Setting
	if err := db.Where("key = ?", "workflow.templates").First(&setting).Error; err == nil {
		if rawList, ok := setting.Value["value"].([]any); ok && len(rawList) > 0 {
			activeSet = make(map[string]bool)
			for _, item := range rawList {
				if s, ok := item.(string); ok {
					activeSet[s] = true
				}
			}
		}
	}

	templates := []WorkflowTemplate{
		{
			Name:        "طراحی معماری و اخذ پروانه (۵ طبقه مسکونی)",
			Slug:        "residential_5",
			Description: "فرآیند کامل از دستور نقشه و نقشه‌برداری UTM تا صدور پروانه ساختمانی",
			IsSystem:    true,
			IsActive:    activeSet["residential_5"],
			Steps: []WorkflowTemplateStep{
				{Title: "دستور نقشه", OrderIndex: 1, WeightPercent: 6, EstimatedDays: 5, DefaultOwnerRole: OwnerOrg, RequiresFile: true},
				{Title: "نقشه‌برداری UTM", OrderIndex: 2, WeightPercent: 6, EstimatedDays: 4, DefaultOwnerRole: OwnerPartner, RequiresFile: true},
				{Title: "طراحی فاز ۱ معماری", OrderIndex: 3, WeightPercent: 12, EstimatedDays: 10, DefaultOwnerRole: OwnerOffice, RequiresFile: true},
				{Title: "تایید کارفرما", OrderIndex: 4, WeightPercent: 8, EstimatedDays: 5, DefaultOwnerRole: OwnerClient, RequiresClientApproval: true},
				{Title: "تاییدیه شهرداری", OrderIndex: 5, WeightPercent: 8, EstimatedDays: 10, DefaultOwnerRole: OwnerOrg},
				{Title: "تاییدیه نظام مهندسی", OrderIndex: 6, WeightPercent: 8, EstimatedDays: 10, DefaultOwnerRole: OwnerOrg},
				{Title: "طراحی رشته معماری", OrderIndex: 7, WeightPercent: 10, EstimatedDays: 12, DefaultOwnerRole: OwnerOffice, RequiresFile: true},
				{Title: "طراحی رشته سازه", OrderIndex: 8, WeightPercent: 10, EstimatedDays: 12, IsParallel: true, DefaultOwnerRole: OwnerPartner, RequiresFile: true},
				{Title: "طراحی رشته مکانیک", OrderIndex: 9, WeightPercent: 8, EstimatedDays: 10, IsParallel: true, DefaultOwnerRole: OwnerPartner, RequiresFile: true},
				{Title: "طراحی رشته برق", OrderIndex: 10, WeightPercent: 8, EstimatedDays: 10, IsParallel: true, DefaultOwnerRole: OwnerPartner, RequiresFile: true},
				{Title: "تاییدیه آتش‌نشانی", OrderIndex: 11, WeightPercent: 8, EstimatedDays: 7, DefaultOwnerRole: OwnerOrg},
				{Title: "صدور پروانه", OrderIndex: 12, WeightPercent: 8, EstimatedDays: 5, DefaultOwnerRole: OwnerOffice, RequiresFile: true},
			},
		},
		{
			Name:        "نظارت ساختمان",
			Slug:        "supervision",
			Description: "مراحل نظارت کارگاهی از بازدید اولیه تا صدور پایان‌کار",
			IsSystem:    true,
			IsActive:    activeSet["supervision"],
			Steps: []WorkflowTemplateStep{
				{Title: "بازدید اولیه", OrderIndex: 1, WeightPercent: 10, EstimatedDays: 2, DefaultOwnerRole: OwnerOffice},
				{Title: "پی‌کنی و فونداسیون", OrderIndex: 2, WeightPercent: 15, EstimatedDays: 14, DefaultOwnerRole: OwnerOffice, RequiresFile: true},
				{Title: "اسکلت و سقف‌ها", OrderIndex: 3, WeightPercent: 20, EstimatedDays: 30, DefaultOwnerRole: OwnerOffice, RequiresFile: true},
				{Title: "سفت‌کاری", OrderIndex: 4, WeightPercent: 15, EstimatedDays: 25, DefaultOwnerRole: OwnerOffice},
				{Title: "تاسیسات", OrderIndex: 5, WeightPercent: 15, EstimatedDays: 20, IsParallel: true, DefaultOwnerRole: OwnerPartner},
				{Title: "نازک‌کاری", OrderIndex: 6, WeightPercent: 15, EstimatedDays: 25, DefaultOwnerRole: OwnerOffice},
				{Title: "پایان‌کار", OrderIndex: 7, WeightPercent: 10, EstimatedDays: 10, DefaultOwnerRole: OwnerOrg, RequiresClientApproval: true, RequiresFile: true},
			},
		},
		{
			Name:        "بازسازی و طراحی داخلی",
			Slug:        "renovation",
			Description: "برداشت وضع موجود، طراحی سه‌بعدی، نقشه‌های اجرایی و نظارت بر بازسازی",
			IsSystem:    true,
			IsActive:    activeSet["renovation"],
			Steps: []WorkflowTemplateStep{
				{Title: "بازدید و برداشت وضع موجود", OrderIndex: 1, WeightPercent: 10, EstimatedDays: 3, DefaultOwnerRole: OwnerOffice, RequiresFile: true},
				{Title: "کانسپت و پلان پیشنهادی", OrderIndex: 2, WeightPercent: 15, EstimatedDays: 7, DefaultOwnerRole: OwnerOffice, RequiresFile: true},
				{Title: "طراحی سه‌بعدی (رندر)", OrderIndex: 3, WeightPercent: 20, EstimatedDays: 10, DefaultOwnerRole: OwnerOffice, RequiresFile: true},
				{Title: "تایید کارفرما", OrderIndex: 4, WeightPercent: 10, EstimatedDays: 4, DefaultOwnerRole: OwnerClient, RequiresClientApproval: true},
				{Title: "نقشه‌های اجرایی", OrderIndex: 5, WeightPercent: 20, EstimatedDays: 12, DefaultOwnerRole: OwnerOffice, RequiresFile: true},
				{Title: "نظارت بر اجرا", OrderIndex: 6, WeightPercent: 15, EstimatedDays: 20, DefaultOwnerRole: OwnerOffice},
				{Title: "تحویل", OrderIndex: 7, WeightPercent: 10, EstimatedDays: 3, DefaultOwnerRole: OwnerClient, RequiresClientApproval: true},
			},
		},
		{
			Name:        "طراحی ویلا",
			Slug:        "villa",
			Description: "تحلیل سایت، طراحی پلان و حجم، تایید کارفرما و نقشه‌های اجرایی ویلا",
			IsSystem:    true,
			IsActive:    activeSet["villa"],
			Steps: []WorkflowTemplateStep{
				{Title: "بازدید و تحلیل سایت", OrderIndex: 1, WeightPercent: 12, EstimatedDays: 3, DefaultOwnerRole: OwnerOffice, RequiresFile: true},
				{Title: "طراحی پلان و حجم", OrderIndex: 2, WeightPercent: 28, EstimatedDays: 12, DefaultOwnerRole: OwnerOffice, RequiresFile: true},
				{Title: "تایید کارفرما", OrderIndex: 3, WeightPercent: 15, EstimatedDays: 5, DefaultOwnerRole: OwnerClient, RequiresClientApproval: true},
				{Title: "نقشه‌های اجرایی و سازه", OrderIndex: 4, WeightPercent: 30, EstimatedDays: 18, DefaultOwnerRole: OwnerPartner, RequiresFile: true},
				{Title: "تحویل نهایی", OrderIndex: 5, WeightPercent: 15, EstimatedDays: 3, DefaultOwnerRole: OwnerOffice, RequiresClientApproval: true, RequiresFile: true},
			},
		},
	}

	if err := db.Create(&templates).Error; err != nil {
		return err
	}
	log.Printf("Seeded %d default workflow templates", len(templates))
	return nil
}

func SeedSmsTemplates(db *gorm.DB) error {
	var count int64
	if err := db.Model(&SmsTemplate{}).Count(&count).Error; err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	templates := []SmsTemplate{
		{EventKey: "PROJECT_CREATED", PatternCode: "df-project-created", BodyTemplate: "پرونده شما با کد {code} ثبت شد. لینک لابی: {link}", IsActive: true},
		{EventKey: "STEP_COMPLETED", PatternCode: "df-step-done", BodyTemplate: "مرحله {step} پرونده {code} تکمیل شد.", IsActive: true},
		{EventKey: "BALL_TO_CLIENT", PatternCode: "df-ball-client", BodyTemplate: "پرونده {code} منتظر بررسی و تایید شما در لابی کارفرما است.", IsActive: true},
		{EventKey: "PARTNER_ASSIGNED", PatternCode: "df-partner-assign", BodyTemplate: "پروژه {code} به شما ارجاع شد. لینک تحویل: {link}", IsActive: true},
		{EventKey: "PARTNER_SUBMITTED", PatternCode: "df-partner-submit", BodyTemplate: "خروجی همکار برای پروژه {code} بارگذاری و منتظر تایید شما است.", IsActive: true},
		{EventKey: "INSPECTION_REJECTED", PatternCode: "df-inspect-reject", BodyTemplate: "هشدار فوری: بازدید کارگاه پروژه {code} نیازمند اصلاح است.", IsActive: true},
		{EventKey: "AUTO_NUDGE", PatternCode: "df-auto-nudge", BodyTemplate: "یادآور: پرونده {code} بیش از {days} روز منتظر اقدام شما است.", IsActive: true},
		{EventKey: "PROJECT_COMPLETED", PatternCode: "df-project-done", BodyTemplate: "پروژه {code} با موفقیت به پایان رسید. از اعتماد و همراهی شما سپاسگزاریم. نقشه‌های تاییدشده در لابی شما قابل دانلود است.", IsActive: true},
	}

	if err := db.Create(&templates).Error; err != nil {
		return err
	}
	log.Printf("Seeded %d default SMS templates", len(templates))
	return nil
}
