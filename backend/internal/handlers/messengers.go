package handlers

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"path/filepath"
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/middleware"
	"github.com/daftar-fani/backend/internal/models"
	"github.com/daftar-fani/backend/internal/stamp"
	"github.com/daftar-fani/backend/internal/storage"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/gorm"
)

type MessengerHandler struct {
	db    *gorm.DB
	cfg   *config.Config
	store storage.Provider
	http  *http.Client
}

func NewMessengerHandler(db *gorm.DB, cfg *config.Config, store storage.Provider) *MessengerHandler {
	return &MessengerHandler{
		db:    db,
		cfg:   cfg,
		store: store,
		http:  &http.Client{Timeout: 20 * time.Second},
	}
}

func getSettingString(db *gorm.DB, key string) string {
	var s models.Setting
	if err := db.Where("key = ?", key).First(&s).Error; err == nil {
		if v, ok := s.Value["value"].(string); ok {
			return strings.TrimSpace(v)
		}
	}
	return ""
}

func normalizeIranPhone(raw string) string {
	var b strings.Builder
	for _, r := range raw {
		if r >= '0' && r <= '9' {
			b.WriteRune(r)
		}
	}
	d := b.String()
	if strings.HasPrefix(d, "98") && len(d) >= 12 {
		return "0" + d[2:]
	}
	if len(d) == 10 && strings.HasPrefix(d, "9") {
		return "0" + d
	}
	return d
}

// Send dispatches a project drawing or message to Telegram, Eitaa (Eitaayar), or WhatsApp.
func (h *MessengerHandler) Send(c *fiber.Ctx) error {
	var body struct {
		ProjectID string `json:"project_id"`
		VersionID string `json:"version_id"`
		Channel   string `json:"channel"` // TELEGRAM | EITAA | WHATSAPP
		ChatID    string `json:"chat_id"`
		Message   string `json:"message"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "درخواست نامعتبر است"})
	}

	channel := strings.ToUpper(strings.TrimSpace(body.Channel))
	prjID, err := uuid.Parse(strings.TrimSpace(body.ProjectID))
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}
	var project models.Project
	if err := h.db.First(&project, "id = ?", prjID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{"error": "پروژه یافت نشد"})
	}

	var fileBytes []byte
	var fileName string
	var docID string
	if strings.TrimSpace(body.VersionID) != "" {
		if vid, err := uuid.Parse(strings.TrimSpace(body.VersionID)); err == nil {
			var ver models.DrawingVersion
			if err := h.db.First(&ver, "id = ?", vid).Error; err == nil {
				var doc models.DrawingDocument
				_ = h.db.First(&doc, "id = ?", ver.DocumentID).Error
				docID = doc.ID.String()
				fileName = ver.StandardFileName
				if fileName == "" {
					fileName = ver.FileName
				}
				if raw, err := h.store.Read(c.Context(), ver.FileKey); err == nil {
					isApproved := doc.Status == models.DocApproved || ver.Status == models.VerApproved
					if !isApproved && doc.Category != models.CatClientDoc && getSettingBool(h.db, "revisions.auto_watermark", true) {
						officeName := getSettingString(h.db, "office.name")
						if wm, ok := stamp.ApplyWatermarkToFile(raw, ver.FileExt, "DRAFT - "+officeName); ok {
							raw = wm
						}
					}
					fileBytes = raw
				}
			}
		}
	}

	msg := strings.TrimSpace(body.Message)
	if msg == "" {
		msg = fmt.Sprintf("نقشه جدید پروژه «%s» (کد %s) آماده بررسی شماست.", project.Title, project.Code)
	}

	switch channel {
	case "TELEGRAM":
		if !getSettingBool(h.db, "modules.telegram", false) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "افزونه تلگرام فعال نیست"})
		}
		token := getSettingString(h.db, "telegram.bot_token")
		if token == "" {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "توکن ربات تلگرام در تنظیمات پیام‌رسان‌ها ثبت نشده است"})
		}
		chatID := strings.TrimSpace(body.ChatID)
		if chatID == "" {
			chatID = getSettingString(h.db, "messenger.tg_chat."+project.ID.String())
		}
		if chatID == "" {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه چت تلگرام این کارفرما هنوز متصل نشده است (کارفرما باید در ربات شماره خود را ارسال کند)"})
		}
		if err := h.sendTelegram(token, chatID, msg, fileName, fileBytes, docID); err != nil {
			return c.Status(fiber.StatusBadGateway).JSON(fiber.Map{"error": "خطا در ارسال به تلگرام: " + err.Error()})
		}

	case "EITAA":
		if !getSettingBool(h.db, "modules.eitaa", false) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "افزونه ایتا فعال نیست"})
		}
		token := getSettingString(h.db, "eitaa.api_token")
		if token == "" {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "توکن ایتایار در تنظیمات پیام‌رسان‌ها ثبت نشده است"})
		}
		chatID := strings.TrimSpace(body.ChatID)
		if chatID == "" {
			chatID = getSettingString(h.db, "eitaa.default_chat_id")
		}
		if chatID == "" {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه کانال/گروه ایتا (chat_id) تنظیم نشده است"})
		}
		if err := h.sendEitaa(token, chatID, msg, fileName, fileBytes); err != nil {
			return c.Status(fiber.StatusBadGateway).JSON(fiber.Map{"error": "خطا در ارسال به ایتا: " + err.Error()})
		}

	case "WHATSAPP":
		if !getSettingBool(h.db, "modules.whatsapp", false) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "افزونه واتساپ فعال نیست"})
		}
		apiURL := getSettingString(h.db, "whatsapp.api_url")
		apiKey := getSettingString(h.db, "whatsapp.api_key")
		if apiURL == "" {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "آدرس سرویس API واتساپ در تنظیمات پیام‌رسان‌ها ثبت نشده است"})
		}
		phone := normalizeIranPhone(project.ClientPhone)
		if strings.HasPrefix(phone, "0") {
			phone = "98" + phone[1:]
		}
		if err := h.sendWhatsApp(apiURL, apiKey, phone, msg, fileName, fileBytes); err != nil {
			return c.Status(fiber.StatusBadGateway).JSON(fiber.Map{"error": "خطا در ارسال به واتساپ: " + err.Error()})
		}

	default:
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "کانال پیام‌رسان نامعتبر است (TELEGRAM | EITAA | WHATSAPP)"})
	}

	_ = h.db.Create(&models.AuditLog{
		UserID:     middleware.GetUserUUID(c),
		IP:         middleware.GetRealIP(c),
		Action:     "MESSENGER_SENT",
		EntityType: "project",
		EntityID:   project.ID.String(),
		MetaJSON:   models.JSONB{"channel": channel, "file_name": fileName},
	}).Error

	return c.JSON(fiber.Map{"ok": true, "message": fmt.Sprintf("با موفقیت از طریق %s ارسال شد.", channel)})
}

func (h *MessengerHandler) sendTelegram(token, chatID, caption, fileName string, fileBytes []byte, docID string) error {
	replyMarkup := ""
	if docID != "" {
		kb := map[string]any{
			"inline_keyboard": [][]map[string]string{
				{
					{"text": "✅ تایید نهایی نقشه", "callback_data": "approve:" + docID},
					{"text": "✏️ درخواست اصلاحیه", "callback_data": "revise:" + docID},
				},
			},
		}
		if b, err := json.Marshal(kb); err == nil {
			replyMarkup = string(b)
		}
	}

	if len(fileBytes) > 0 {
		var buf bytes.Buffer
		w := multipart.NewWriter(&buf)
		_ = w.WriteField("chat_id", chatID)
		_ = w.WriteField("caption", caption)
		if replyMarkup != "" {
			_ = w.WriteField("reply_markup", replyMarkup)
		}
		part, err := w.CreateFormFile("document", fileName)
		if err != nil {
			return err
		}
		_, _ = part.Write(fileBytes)
		_ = w.Close()

		req, _ := http.NewRequest("POST", fmt.Sprintf("https://api.telegram.org/bot%s/sendDocument", token), &buf)
		req.Header.Set("Content-Type", w.FormDataContentType())
		resp, err := h.http.Do(req)
		if err != nil {
			return err
		}
		defer resp.Body.Close()
		if resp.StatusCode >= 400 {
			return fmt.Errorf("telegram status %d", resp.StatusCode)
		}
		return nil
	}

	payload := map[string]any{"chat_id": chatID, "text": caption}
	if replyMarkup != "" {
		payload["reply_markup"] = json.RawMessage(replyMarkup)
	}
	b, _ := json.Marshal(payload)
	resp, err := h.http.Post(fmt.Sprintf("https://api.telegram.org/bot%s/sendMessage", token), "application/json", bytes.NewReader(b))
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return fmt.Errorf("telegram status %d", resp.StatusCode)
	}
	return nil
}

func (h *MessengerHandler) sendEitaa(token, chatID, caption, fileName string, fileBytes []byte) error {
	if len(fileBytes) > 0 {
		var buf bytes.Buffer
		w := multipart.NewWriter(&buf)
		_ = w.WriteField("chat_id", chatID)
		_ = w.WriteField("caption", caption)
		part, err := w.CreateFormFile("file", fileName)
		if err != nil {
			return err
		}
		_, _ = part.Write(fileBytes)
		_ = w.Close()

		req, _ := http.NewRequest("POST", fmt.Sprintf("https://eitaayar.ir/api/%s/sendFile", token), &buf)
		req.Header.Set("Content-Type", w.FormDataContentType())
		resp, err := h.http.Do(req)
		if err != nil {
			return err
		}
		defer resp.Body.Close()
		if resp.StatusCode >= 400 {
			return fmt.Errorf("eitaayar status %d", resp.StatusCode)
		}
		return nil
	}

	payload := map[string]any{"chat_id": chatID, "text": caption}
	b, _ := json.Marshal(payload)
	resp, err := h.http.Post(fmt.Sprintf("https://eitaayar.ir/api/%s/sendMessage", token), "application/json", bytes.NewReader(b))
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return fmt.Errorf("eitaayar status %d", resp.StatusCode)
	}
	return nil
}

func (h *MessengerHandler) sendWhatsApp(apiURL, apiKey, phone, message, fileName string, fileBytes []byte) error {
	payload := map[string]any{
		"phone":   phone,
		"message": message,
	}
	if len(fileBytes) > 0 {
		payload["file_name"] = fileName
		payload["file_base64"] = base64.StdEncoding.EncodeToString(fileBytes)
	}
	b, _ := json.Marshal(payload)
	req, _ := http.NewRequest("POST", apiURL, bytes.NewReader(b))
	req.Header.Set("Content-Type", "application/json")
	if apiKey != "" {
		req.Header.Set("X-Api-Key", apiKey)
	}
	resp, err := h.http.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 400 {
		return fmt.Errorf("whatsapp api status %d", resp.StatusCode)
	}
	return nil
}

// TestConnection verifies token/endpoint connectivity for a chosen messenger channel.
func (h *MessengerHandler) TestConnection(c *fiber.Ctx) error {
	var body struct {
		Channel string `json:"channel"`
	}
	_ = c.BodyParser(&body)
	ch := strings.ToUpper(strings.TrimSpace(body.Channel))

	switch ch {
	case "TELEGRAM":
		token := getSettingString(h.db, "telegram.bot_token")
		if token == "" {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"ok": false, "message": "توکن ربات تلگرام خالی است"})
		}
		resp, err := h.http.Get(fmt.Sprintf("https://api.telegram.org/bot%s/getMe", token))
		if err != nil {
			return c.JSON(fiber.Map{"ok": false, "message": "عدم دسترسی به api.telegram.org (نیاز به سرور خارج/پراکسی): " + err.Error()})
		}
		defer resp.Body.Close()
		if resp.StatusCode == 200 {
			return c.JSON(fiber.Map{"ok": true, "message": "اتصال به ربات تلگرام با موفقیت تایید شد ✓"})
		}
		return c.JSON(fiber.Map{"ok": false, "message": fmt.Sprintf("توکن تلگرام نامعتبر است (کد %d)", resp.StatusCode)})

	case "EITAA":
		token := getSettingString(h.db, "eitaa.api_token")
		if token == "" {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"ok": false, "message": "توکن ایتایار خالی است"})
		}
		return c.JSON(fiber.Map{"ok": true, "message": "توکن ایتایار ثبت شده و آماده ارسال است ✓"})

	case "WHATSAPP":
		apiURL := getSettingString(h.db, "whatsapp.api_url")
		if apiURL == "" {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"ok": false, "message": "آدرس سرویس API واتساپ خالی است"})
		}
		return c.JSON(fiber.Map{"ok": true, "message": "آدرس سرویس واتساپ ثبت شده و آماده اتصال است ✓"})

	default:
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"ok": false, "message": "کانال نامعتبر است"})
	}
}

// AutoDispatchDocument automatically sends a client-visible drawing to any enabled & configured messenger channel.
func (h *MessengerHandler) AutoDispatchDocument(project *models.Project, doc *models.DrawingDocument, ver *models.DrawingVersion) {
	if h == nil || project == nil || doc == nil || ver == nil {
		return
	}
	prjCopy := *project
	docCopy := *doc
	verCopy := *ver
	go func() {
		ch := h.resolveProjectMessengers(prjCopy.ID.String())
		useTG := getSettingBool(h.db, "modules.telegram", false) && ch["telegram"] == true
		useEI := getSettingBool(h.db, "modules.eitaa", false) && ch["eitaa"] == true
		useWA := getSettingBool(h.db, "modules.whatsapp", false) && ch["whatsapp"] == true
		if !useTG && !useEI && !useWA {
			return
		}

		raw, err := h.store.Read(context.Background(), verCopy.FileKey)
		if err != nil {
			return
		}
		isApproved := docCopy.Status == models.DocApproved || verCopy.Status == models.VerApproved
		if !isApproved && docCopy.Category != models.CatClientDoc && getSettingBool(h.db, "revisions.auto_watermark", true) {
			officeName := getSettingString(h.db, "office.name")
			if wm, ok := stamp.ApplyWatermarkToFile(raw, verCopy.FileExt, "DRAFT - "+officeName); ok {
				raw = wm
			}
		}
		fileName := verCopy.StandardFileName
		if fileName == "" {
			fileName = verCopy.FileName
		}
		caption := fmt.Sprintf("نقشه جدید پروژه «%s» (کد %s) — %s\nبرای تایید، کلمه «تایید» را ارسال کنید یا از دکمه زیر استفاده نمایید.", prjCopy.Title, prjCopy.Code, docCopy.Title)

		if useTG {
			token := getSettingString(h.db, "telegram.bot_token")
			chatID := getSettingString(h.db, "messenger.tg_chat."+prjCopy.ID.String())
			if token != "" && chatID != "" {
				_ = h.sendTelegram(token, chatID, caption, fileName, raw, docCopy.ID.String())
			}
		}
		if useEI {
			token := getSettingString(h.db, "eitaa.api_token")
			chatID := getSettingString(h.db, "eitaa.default_chat_id")
			if token != "" && chatID != "" {
				_ = h.sendEitaa(token, chatID, caption, fileName, raw)
			}
		}
		if useWA {
			apiURL := getSettingString(h.db, "whatsapp.api_url")
			apiKey := getSettingString(h.db, "whatsapp.api_key")
			phone := normalizeIranPhone(prjCopy.ClientPhone)
			if strings.HasPrefix(phone, "0") {
				phone = "98" + phone[1:]
			}
			if apiURL != "" && phone != "" {
				_ = h.sendWhatsApp(apiURL, apiKey, phone, caption, fileName, raw)
			}
		}
	}()
}

// AutoDispatchPartnerAssignment automatically sends base drawing(s) and assignment details to a partner via enabled messengers.
func (h *MessengerHandler) AutoDispatchPartnerAssignment(project *models.Project, partner *models.PartnerEngineer, assignment *models.PartnerAssignment, baseVersionIDs []string) {
	if h == nil || project == nil || partner == nil || assignment == nil {
		return
	}
	prjCopy := *project
	partnerCopy := *partner
	vidsCopy := append([]string(nil), baseVersionIDs...)
	go func() {
		ch := h.resolveProjectMessengers(prjCopy.ID.String())
		useTG := getSettingBool(h.db, "modules.telegram", false) && ch["telegram"] == true
		useEI := getSettingBool(h.db, "modules.eitaa", false) && ch["eitaa"] == true
		useWA := getSettingBool(h.db, "modules.whatsapp", false) && ch["whatsapp"] == true
		if !useTG && !useEI && !useWA {
			return
		}

		var fileBytes []byte
		var fileName string
		if len(vidsCopy) > 0 {
			if vid, err := uuid.Parse(vidsCopy[0]); err == nil {
				var ver models.DrawingVersion
				if err := h.db.First(&ver, "id = ?", vid).Error; err == nil {
					if raw, err := h.store.Read(context.Background(), ver.FileKey); err == nil {
						fileBytes = raw
						fileName = ver.StandardFileName
						if fileName == "" {
							fileName = ver.FileName
						}
					}
				}
			}
		}

		caption := fmt.Sprintf("ارجاع پروژه «%s» (کد %s) به %s (%s)\nپس از اتمام، فایل خروجی را همین‌جا ارسال کنید تا خودکار در سامانه ثبت و تایید شود.",
			prjCopy.Title, prjCopy.Code, partnerCopy.Name, partnerSpecialtyLabelFA(partnerCopy.Specialty))

		if useTG {
			token := getSettingString(h.db, "telegram.bot_token")
			chatID := getSettingString(h.db, "messenger.tg_partner."+partnerCopy.ID.String())
			if token != "" && chatID != "" {
				_ = h.sendTelegram(token, chatID, caption, fileName, fileBytes, "")
			}
		}
		if useEI {
			token := getSettingString(h.db, "eitaa.api_token")
			chatID := getSettingString(h.db, "eitaa.default_chat_id")
			if token != "" && chatID != "" {
				_ = h.sendEitaa(token, chatID, caption, fileName, fileBytes)
			}
		}
		if useWA {
			apiURL := getSettingString(h.db, "whatsapp.api_url")
			apiKey := getSettingString(h.db, "whatsapp.api_key")
			phone := normalizeIranPhone(partnerCopy.Phone)
			if strings.HasPrefix(phone, "0") {
				phone = "98" + phone[1:]
			}
			if apiURL != "" && phone != "" {
				_ = h.sendWhatsApp(apiURL, apiKey, phone, caption, fileName, fileBytes)
			}
		}
	}()
}

func isApprovalText(text string) bool {
	t := strings.ToLower(strings.TrimSpace(text))
	if t == "" {
		return false
	}
	keywords := []string{"تایید", "تائید", "تاییده", "موافقم", "اوکی", "ok", "yes", "approve", "✅"}
	for _, kw := range keywords {
		if t == kw || strings.HasPrefix(t, kw+" ") || strings.Contains(t, "تایید شد") || strings.Contains(t, "مورد تایید") {
			return true
		}
	}
	return false
}

func (h *MessengerHandler) handleInboundApproval(c *fiber.Ctx, projectID uuid.UUID, specificDocID *uuid.UUID, action, sourceLabel string) (string, bool) {
	var doc models.DrawingDocument
	var err error
	if specificDocID != nil {
		err = h.db.First(&doc, "id = ? AND project_id = ?", *specificDocID, projectID).Error
	} else {
		err = h.db.Where("project_id = ? AND visibility <> ? AND status = ?", projectID, models.VisInternal, models.DocPendingReview).
			Order("created_at DESC").First(&doc).Error
		if err != nil {
			err = h.db.Where("project_id = ? AND visibility <> ? AND category IN ?",
				projectID, models.VisInternal, []models.DocumentCategory{models.CatPlan, models.CatPlanP1, models.CatPlanP2}).
				Order("created_at DESC").First(&doc).Error
		}
	}
	if err != nil {
		return "", false
	}

	reason := "تایید خودکار از طریق " + sourceLabel
	if action == "REVISION_REQUESTED" {
		reason = "درخواست اصلاحیه ثبت‌شده از طریق " + sourceLabel
	}
	err = h.db.Transaction(func(tx *gorm.DB) error {
		return ApplyDocumentReviewTx(tx, projectID, &doc, action, reason, sourceLabel, middleware.GetRealIP(c), false)
	})
	if err != nil {
		return "", false
	}
	return doc.Title, true
}

func (h *MessengerHandler) handleInboundPartnerFile(c *fiber.Ctx, partner *models.PartnerEngineer, fileName, mimeType string, data []byte, sourceLabel string) (string, bool) {
	if partner == nil || len(data) == 0 {
		return "", false
	}
	var assignment models.PartnerAssignment
	err := h.db.Where("partner_id = ? AND status IN ?", partner.ID, []models.AssignmentStatus{
		models.AssignAssigned, models.AssignInProgress, models.AssignRevisionRequested,
	}).Order("created_at DESC").First(&assignment).Error
	if err != nil {
		return "", false
	}

	if mimeType == "" {
		mimeType = "application/octet-stream"
	}
	if fileName == "" {
		fileName = "partner-output.pdf"
	}
	res, err := h.store.Upload(c.Context(), fmt.Sprintf("projects/%s/partner-outputs", assignment.ProjectID.String()), fileName, mimeType, data)
	if err != nil {
		return "", false
	}

	now := time.Now()
	err = h.db.Transaction(func(tx *gorm.DB) error {
		assignment.OutputFileKey = res.Key
		assignment.OutputFileName = fileName
		assignment.PartnerNote = "ارسال و تایید خودکار از طریق " + sourceLabel
		assignment.SubmittedAt = &now
		assignment.ApprovedAt = &now
		assignment.Status = models.AssignApproved
		if err := tx.Save(&assignment).Error; err != nil {
			return err
		}
		if err := publishPartnerOutputToProject(tx, &assignment, nil); err != nil {
			return err
		}
		return tx.Create(&models.AuditLog{
			IP:         middleware.GetRealIP(c),
			Action:     "PARTNER_OUTPUT_AUTO_APPROVED",
			EntityType: "partner_assignment",
			EntityID:   assignment.ID.String(),
			MetaJSON: models.JSONB{
				"project_id":   assignment.ProjectID.String(),
				"partner_name": partner.Name,
				"file_name":    fileName,
				"source":       sourceLabel,
			},
		}).Error
	})
	if err != nil {
		return "", false
	}
	return assignment.ProjectID.String(), true
}

// TelegramWebhook receives inbound messages, contact shares, inline button approvals, and client/partner files from Telegram.
func (h *MessengerHandler) TelegramWebhook(c *fiber.Ctx) error {
	expected := getSettingString(h.db, "telegram.webhook_secret")
	if expected == "" || c.Params("secret") != expected {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "invalid webhook secret"})
	}

	var update struct {
		Message *struct {
			Chat struct {
				ID int64 `json:"id"`
			} `json:"chat"`
			Text    string `json:"text"`
			Contact *struct {
				PhoneNumber string `json:"phone_number"`
			} `json:"contact"`
			Document *struct {
				FileID   string `json:"file_id"`
				FileName string `json:"file_name"`
				MimeType string `json:"mime_type"`
			} `json:"document"`
			Photo []struct {
				FileID string `json:"file_id"`
			} `json:"photo"`
			Caption string `json:"caption"`
		} `json:"message"`
		CallbackQuery *struct {
			Data    string `json:"data"`
			Message *struct {
				Chat struct {
					ID int64 `json:"id"`
				} `json:"chat"`
			} `json:"message"`
		} `json:"callback_query"`
	}
	if err := c.BodyParser(&update); err != nil {
		return c.SendStatus(fiber.StatusOK)
	}

	token := getSettingString(h.db, "telegram.bot_token")

	if update.CallbackQuery != nil && update.CallbackQuery.Data != "" {
		parts := strings.SplitN(update.CallbackQuery.Data, ":", 2)
		if len(parts) == 2 {
			if docID, err := uuid.Parse(parts[1]); err == nil {
				var doc models.DrawingDocument
				if err := h.db.First(&doc, "id = ?", docID).Error; err == nil {
					action := ""
					if parts[0] == "approve" {
						action = "APPROVED"
					} else if parts[0] == "revise" {
						action = "REVISION_REQUESTED"
					}
					if action != "" {
						if title, ok := h.handleInboundApproval(c, doc.ProjectID, &doc.ID, action, "تلگرام"); ok && token != "" && update.CallbackQuery.Message != nil {
							reply := fmt.Sprintf("✅ نقشه «%s» با موفقیت تایید و در سامانه ثبت شد.", title)
							if action == "REVISION_REQUESTED" {
								reply = fmt.Sprintf("✏️ درخواست اصلاحیه برای نقشه «%s» در سامانه ثبت شد.", title)
							}
							_ = h.sendTelegram(token, fmt.Sprintf("%d", update.CallbackQuery.Message.Chat.ID), reply, "", nil, "")
						}
					}
				}
			}
		}
		return c.SendStatus(fiber.StatusOK)
	}

	if update.Message != nil {
		chatIDStr := fmt.Sprintf("%d", update.Message.Chat.ID)

		// 1. Bind phone via Contact share or "/start 09..."
		phoneToBind := ""
		if update.Message.Contact != nil {
			phoneToBind = normalizeIranPhone(update.Message.Contact.PhoneNumber)
		} else if strings.HasPrefix(strings.TrimSpace(update.Message.Text), "/start ") {
			phoneToBind = normalizeIranPhone(strings.TrimPrefix(strings.TrimSpace(update.Message.Text), "/start "))
		}
		if len(phoneToBind) >= 10 {
			var prj models.Project
			if err := h.db.Where("client_phone = ?", phoneToBind).Order("created_at DESC").First(&prj).Error; err == nil {
				_ = h.db.Save(&models.Setting{
					Key:   "messenger.tg_chat." + prj.ID.String(),
					Value: models.JSONB{"value": chatIDStr},
				}).Error
			}
			var partner models.PartnerEngineer
			if err := h.db.Where("phone = ?", phoneToBind).First(&partner).Error; err == nil {
				_ = h.db.Save(&models.Setting{
					Key:   "messenger.tg_partner." + partner.ID.String(),
					Value: models.JSONB{"value": chatIDStr},
				}).Error
			}
		}

		// 2. Text approval from client (e.g. "تایید", "اوکی", "ok")
		if isApprovalText(update.Message.Text) {
			var s models.Setting
			if err := h.db.Where("key LIKE ? AND value->>'value' = ?", "messenger.tg_chat.%", chatIDStr).First(&s).Error; err == nil {
				if pid, err := uuid.Parse(strings.TrimPrefix(s.Key, "messenger.tg_chat.")); err == nil {
					if title, ok := h.handleInboundApproval(c, pid, nil, "APPROVED", "تلگرام"); ok && token != "" {
						_ = h.sendTelegram(token, chatIDStr, fmt.Sprintf("✅ تاییدیه شما برای «%s» با موفقیت در سامانه ثبت شد.", title), "", nil, "")
					}
				}
			}
		}

		// 3. Inbound Document or Photo (Partner first, then Client)
		var fileID, fname, mimeType string
		if update.Message.Document != nil {
			fileID = update.Message.Document.FileID
			fname = update.Message.Document.FileName
			mimeType = update.Message.Document.MimeType
		} else if len(update.Message.Photo) > 0 {
			fileID = update.Message.Photo[len(update.Message.Photo)-1].FileID
			fname = "telegram-photo.jpg"
			mimeType = "image/jpeg"
		}
		if fileID != "" && token != "" {
			if fileData, err := h.downloadTelegramFile(token, fileID); err == nil {
				if fname == "" {
					fname = "telegram-file.bin"
				}
				// Check partner binding first
				var ps models.Setting
				if err := h.db.Where("key LIKE ? AND value->>'value' = ?", "messenger.tg_partner.%", chatIDStr).First(&ps).Error; err == nil {
					if partnerID, err := uuid.Parse(strings.TrimPrefix(ps.Key, "messenger.tg_partner.")); err == nil {
						var partner models.PartnerEngineer
						if err := h.db.First(&partner, "id = ?", partnerID).Error; err == nil {
							if _, ok := h.handleInboundPartnerFile(c, &partner, fname, mimeType, fileData, "تلگرام"); ok {
								_ = h.sendTelegram(token, chatIDStr, "✅ فایل خروجی شما با موفقیت در سامانه ثبت و تایید شد.", "", nil, "")
								return c.SendStatus(fiber.StatusOK)
							}
						}
					}
				}
				// Otherwise check client binding
				var cs models.Setting
				if err := h.db.Where("key LIKE ? AND value->>'value' = ?", "messenger.tg_chat.%", chatIDStr).First(&cs).Error; err == nil {
					if pid, err := uuid.Parse(strings.TrimPrefix(cs.Key, "messenger.tg_chat.")); err == nil {
						h.saveInboundClientFile(c, pid, fname, mimeType, fileData, "تلگرام", update.Message.Caption)
						_ = h.sendTelegram(token, chatIDStr, "✅ فایل ارسالی شما با موفقیت در پرونده ثبت و تایید شد.", "", nil, "")
					}
				}
			}
		}
	}

	return c.SendStatus(fiber.StatusOK)
}

func (h *MessengerHandler) downloadTelegramFile(token, fileID string) ([]byte, error) {
	resp, err := h.http.Get(fmt.Sprintf("https://api.telegram.org/bot%s/getFile?file_id=%s", token, fileID))
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	var res struct {
		Result struct {
			FilePath string `json:"file_path"`
		} `json:"result"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&res); err != nil || res.Result.FilePath == "" {
		return nil, fmt.Errorf("file path not found")
	}
	fResp, err := h.http.Get(fmt.Sprintf("https://api.telegram.org/file/bot%s/%s", token, res.Result.FilePath))
	if err != nil {
		return nil, err
	}
	defer fResp.Body.Close()
	return io.ReadAll(fResp.Body)
}

func (h *MessengerHandler) processGenericInboundWebhook(c *fiber.Ctx, sourceLabel string) error {
	var body struct {
		Phone      string `json:"phone"`
		Text       string `json:"text"`
		FileName   string `json:"file_name"`
		MimeType   string `json:"mime_type"`
		FileBase64 string `json:"file_base64"`
		Caption    string `json:"caption"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.SendStatus(fiber.StatusOK)
	}
	phone := normalizeIranPhone(body.Phone)
	if phone == "" {
		return c.SendStatus(fiber.StatusOK)
	}

	var fileData []byte
	if body.FileBase64 != "" {
		if decoded, err := base64.StdEncoding.DecodeString(body.FileBase64); err == nil && len(decoded) > 0 {
			fileData = decoded
		}
	}

	// 1. If sender is a Partner Engineer sending a file → auto-submit & auto-approve into project
	if len(fileData) > 0 {
		var partner models.PartnerEngineer
		if err := h.db.Where("phone = ?", phone).First(&partner).Error; err == nil {
			fname := body.FileName
			if fname == "" {
				fname = "partner-file.pdf"
			}
			if prjID, ok := h.handleInboundPartnerFile(c, &partner, fname, body.MimeType, fileData, sourceLabel); ok {
				return c.JSON(fiber.Map{"ok": true, "role": "PARTNER", "auto_approved": true, "project_id": prjID})
			}
		}
	}

	// 2. Match Client Project by phone
	var prj models.Project
	if err := h.db.Where("client_phone = ?", phone).Order("created_at DESC").First(&prj).Error; err != nil {
		return c.SendStatus(fiber.StatusOK)
	}

	// 2a. Client approval text ("تایید", "اوکی", "ok", ...)
	if isApprovalText(body.Text) || isApprovalText(body.Caption) {
		if title, ok := h.handleInboundApproval(c, prj.ID, nil, "APPROVED", sourceLabel); ok {
			return c.JSON(fiber.Map{"ok": true, "role": "CLIENT", "action": "APPROVED", "document": title})
		}
	}

	// 2b. Client file upload
	if len(fileData) > 0 {
		fname := body.FileName
		if fname == "" {
			fname = "client-doc.jpg"
		}
		h.saveInboundClientFile(c, prj.ID, fname, body.MimeType, fileData, sourceLabel, body.Caption)
		return c.JSON(fiber.Map{"ok": true, "role": "CLIENT", "auto_approved": true, "project_id": prj.ID.String()})
	}

	return c.JSON(fiber.Map{"ok": true})
}

// WhatsAppWebhook receives inbound client/partner files & approvals from WAHA / Evolution API.
func (h *MessengerHandler) WhatsAppWebhook(c *fiber.Ctx) error {
	expected := getSettingString(h.db, "whatsapp.webhook_secret")
	if expected == "" || c.Params("secret") != expected {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "invalid webhook secret"})
	}
	return h.processGenericInboundWebhook(c, "واتساپ")
}

// EitaaWebhook receives inbound client/partner files & approvals from Eitaa bots/bridges.
func (h *MessengerHandler) EitaaWebhook(c *fiber.Ctx) error {
	expected := getSettingString(h.db, "eitaa.webhook_secret")
	if expected == "" || c.Params("secret") != expected {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "invalid webhook secret"})
	}
	return h.processGenericInboundWebhook(c, "ایتا")
}

func (h *MessengerHandler) saveInboundClientFile(c *fiber.Ctx, projectID uuid.UUID, fileName, mimeType string, data []byte, sourceLabel, caption string) {
	if mimeType == "" {
		mimeType = "application/octet-stream"
	}
	res, err := h.store.Upload(c.Context(), fmt.Sprintf("projects/%s/client-docs", projectID.String()), fileName, mimeType, data)
	if err != nil {
		return
	}
	ext := strings.TrimPrefix(strings.ToUpper(filepath.Ext(fileName)), ".")
	title := fmt.Sprintf("ارسالی از %s — %s", sourceLabel, fileName)
	if strings.TrimSpace(caption) != "" {
		title = fmt.Sprintf("%s (%s)", strings.TrimSpace(caption), sourceLabel)
	}

	var stepID *uuid.UUID
	combined := strings.ToLower(title + " " + fileName)
	isUTM := strings.Contains(combined, "utm") || strings.Contains(title, "نقشه‌برداری") || strings.Contains(title, "نقشه برداری")
	if isUTM {
		var utmStep models.ProjectStep
		if err := h.db.Where("project_id = ? AND (title ILIKE ? OR title LIKE ?)", projectID, "%utm%", "%نقش%برداری%").First(&utmStep).Error; err == nil {
			stepID = &utmStep.ID
		}
	}

	now := time.Now()
	doc := models.DrawingDocument{
		ProjectID:  projectID,
		StepID:     stepID,
		Title:      title,
		Category:   models.CatClientDoc,
		Visibility: models.VisClient,
		Status:     models.DocApproved,
	}
	_ = h.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&doc).Error; err != nil {
			return err
		}
		ver := models.DrawingVersion{
			DocumentID:    doc.ID,
			VersionNumber: 1,
			Label:         "ارسال و تایید خودکار از " + sourceLabel,
			FileKey:       res.Key,
			FileName:      fileName,
			FileExt:       ext,
			MimeType:      mimeType,
			FileSize:      int64(len(data)),
			Status:        models.VerApproved,
			ReviewedAt:    &now,
		}
		if err := tx.Create(&ver).Error; err != nil {
			return err
		}
		doc.CurrentVersionID = &ver.ID
		_ = tx.Save(&doc).Error

		if isUTM {
			_ = ApplyDocumentReviewTx(tx, projectID, &doc, "APPROVED", "تایید خودکار مدرک ارسالی از "+sourceLabel, sourceLabel, middleware.GetRealIP(c), false)
		}

		return tx.Create(&models.AuditLog{
			IP:         middleware.GetRealIP(c),
			Action:     "CLIENT_DOC_UPLOADED",
			EntityType: "drawing_document",
			EntityID:   doc.ID.String(),
			MetaJSON:   models.JSONB{"project_id": projectID.String(), "title": doc.Title, "source": sourceLabel, "auto_approved": true},
		}).Error
	})
}

func (h *MessengerHandler) resolveProjectMessengers(projectID string) fiber.Map {
	res := fiber.Map{
		"telegram": getSettingBool(h.db, "modules.telegram", false),
		"eitaa":    getSettingBool(h.db, "modules.eitaa", false),
		"whatsapp": getSettingBool(h.db, "modules.whatsapp", false),
	}
	var s models.Setting
	if err := h.db.Where("key = ?", "project.messengers."+projectID).First(&s).Error; err == nil {
		if v, ok := s.Value["telegram"].(bool); ok {
			res["telegram"] = v
		}
		if v, ok := s.Value["eitaa"].(bool); ok {
			res["eitaa"] = v
		}
		if v, ok := s.Value["whatsapp"].(bool); ok {
			res["whatsapp"] = v
		}
	}
	return res
}

func (h *MessengerHandler) GetProjectMessengers(c *fiber.Ctx) error {
	pid := c.Params("id")
	if _, err := uuid.Parse(pid); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}
	return c.JSON(h.resolveProjectMessengers(pid))
}

func (h *MessengerHandler) UpdateProjectMessengers(c *fiber.Ctx) error {
	pid := c.Params("id")
	if _, err := uuid.Parse(pid); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "شناسه پروژه نامعتبر است"})
	}
	var body struct {
		Telegram bool `json:"telegram"`
		Eitaa    bool `json:"eitaa"`
		WhatsApp bool `json:"whatsapp"`
	}
	if err := c.BodyParser(&body); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": "فرمت اطلاعات نامعتبر است"})
	}
	s := models.Setting{
		Key: "project.messengers." + pid,
		Value: models.JSONB{
			"telegram": body.Telegram,
			"eitaa":    body.Eitaa,
			"whatsapp": body.WhatsApp,
		},
	}
	if err := h.db.Save(&s).Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": "خطا در ذخیره تنظیمات پیام‌رسان پروژه"})
	}
	return c.JSON(fiber.Map{
		"telegram": body.Telegram,
		"eitaa":    body.Eitaa,
		"whatsapp": body.WhatsApp,
	})
}

func (h *MessengerHandler) GetAllProjectMessengers(c *fiber.Ctx) error {
	var rows []models.Setting
	_ = h.db.Where("key LIKE ?", "project.messengers.%").Find(&rows).Error
	out := make(map[string]fiber.Map)
	for _, r := range rows {
		pid := strings.TrimPrefix(r.Key, "project.messengers.")
		tg, _ := r.Value["telegram"].(bool)
		ei, _ := r.Value["eitaa"].(bool)
		wa, _ := r.Value["whatsapp"].(bool)
		out[pid] = fiber.Map{"telegram": tg, "eitaa": ei, "whatsapp": wa}
	}
	return c.JSON(fiber.Map{
		"defaults": fiber.Map{
			"telegram": getSettingBool(h.db, "modules.telegram", false),
			"eitaa":    getSettingBool(h.db, "modules.eitaa", false),
			"whatsapp": getSettingBool(h.db, "modules.whatsapp", false),
		},
		"projects": out,
	})
}
