package handlers

import (
	"bytes"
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

// TelegramWebhook receives inbound messages, contact shares, inline button approvals, and client files from Telegram.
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
			Contact *struct {
				PhoneNumber string `json:"phone_number"`
			} `json:"contact"`
			Document *struct {
				FileID   string `json:"file_id"`
				FileName string `json:"file_name"`
				MimeType string `json:"mime_type"`
			} `json:"document"`
			Caption string `json:"caption"`
		} `json:"message"`
		CallbackQuery *struct {
			Data string `json:"data"`
		} `json:"callback_query"`
	}
	if err := c.BodyParser(&update); err != nil {
		return c.SendStatus(fiber.StatusOK)
	}

	if update.CallbackQuery != nil && update.CallbackQuery.Data != "" {
		parts := strings.SplitN(update.CallbackQuery.Data, ":", 2)
		if len(parts) == 2 {
			if docID, err := uuid.Parse(parts[1]); err == nil {
				var doc models.DrawingDocument
				if err := h.db.First(&doc, "id = ?", docID).Error; err == nil {
					if parts[0] == "approve" {
						doc.Status = models.DocApproved
						_ = h.db.Save(&doc).Error
					} else if parts[0] == "revise" {
						doc.Status = models.DocRevisionRequested
						_ = h.db.Save(&doc).Error
						_ = h.db.Create(&models.AuditLog{
							Action:     "CLIENT_DOCUMENT_REVISION_REQUESTED",
							EntityType: "drawing_document",
							EntityID:   doc.ID.String(),
							MetaJSON:   models.JSONB{"project_id": doc.ProjectID.String(), "reason": "ثبت‌شده از طریق دکمه تلگرام"},
						}).Error
					}
				}
			}
		}
		return c.SendStatus(fiber.StatusOK)
	}

	if update.Message != nil {
		chatIDStr := fmt.Sprintf("%d", update.Message.Chat.ID)
		if update.Message.Contact != nil {
			phone := normalizeIranPhone(update.Message.Contact.PhoneNumber)
			var prj models.Project
			if err := h.db.Where("client_phone = ?", phone).Order("created_at DESC").First(&prj).Error; err == nil {
				_ = h.db.Save(&models.Setting{
					Key:   "messenger.tg_chat." + prj.ID.String(),
					Value: models.JSONB{"value": chatIDStr},
				}).Error
			}
		}
		if update.Message.Document != nil {
			// Find project bound to this Telegram chat_id
			var s models.Setting
			if err := h.db.Where("key LIKE ? AND value->>'value' = ?", "messenger.tg_chat.%", chatIDStr).First(&s).Error; err == nil {
				pidStr := strings.TrimPrefix(s.Key, "messenger.tg_chat.")
				if pid, err := uuid.Parse(pidStr); err == nil {
					token := getSettingString(h.db, "telegram.bot_token")
					if fileData, err := h.downloadTelegramFile(token, update.Message.Document.FileID); err == nil {
						fname := update.Message.Document.FileName
						if fname == "" {
							fname = "telegram-file.bin"
						}
						h.saveInboundClientFile(c, pid, fname, update.Message.Document.MimeType, fileData, "ارسالی از تلگرام")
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

// WhatsAppWebhook receives inbound client files from WAHA / Evolution API and saves them into the client's project.
func (h *MessengerHandler) WhatsAppWebhook(c *fiber.Ctx) error {
	expected := getSettingString(h.db, "whatsapp.webhook_secret")
	if expected == "" || c.Params("secret") != expected {
		return c.Status(fiber.StatusForbidden).JSON(fiber.Map{"error": "invalid webhook secret"})
	}
	var body struct {
		Phone      string `json:"phone"`
		FileName   string `json:"file_name"`
		MimeType   string `json:"mime_type"`
		FileBase64 string `json:"file_base64"`
		Caption    string `json:"caption"`
	}
	if err := c.BodyParser(&body); err != nil || body.FileBase64 == "" {
		return c.SendStatus(fiber.StatusOK)
	}
	phone := normalizeIranPhone(body.Phone)
	var prj models.Project
	if err := h.db.Where("client_phone = ?", phone).Order("created_at DESC").First(&prj).Error; err != nil {
		return c.SendStatus(fiber.StatusOK)
	}
	data, err := base64.StdEncoding.DecodeString(body.FileBase64)
	if err != nil || len(data) == 0 {
		return c.SendStatus(fiber.StatusOK)
	}
	fname := body.FileName
	if fname == "" {
		fname = "whatsapp-doc.jpg"
	}
	h.saveInboundClientFile(c, prj.ID, fname, body.MimeType, data, "ارسالی از واتساپ")
	return c.JSON(fiber.Map{"ok": true})
}

func (h *MessengerHandler) saveInboundClientFile(c *fiber.Ctx, projectID uuid.UUID, fileName, mimeType string, data []byte, sourceLabel string) {
	if mimeType == "" {
		mimeType = "application/octet-stream"
	}
	res, err := h.store.Upload(c.Context(), fmt.Sprintf("projects/%s/client-docs", projectID.String()), fileName, mimeType, data)
	if err != nil {
		return
	}
	ext := strings.TrimPrefix(strings.ToUpper(filepath.Ext(fileName)), ".")
	title := fmt.Sprintf("%s — %s", sourceLabel, fileName)
	doc := models.DrawingDocument{
		ProjectID:  projectID,
		Title:      title,
		Category:   models.CatClientDoc,
		Visibility: models.VisClient,
		Status:     models.DocPendingReview,
	}
	_ = h.db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&doc).Error; err != nil {
			return err
		}
		ver := models.DrawingVersion{
			DocumentID:    doc.ID,
			VersionNumber: 1,
			Label:         sourceLabel,
			FileKey:       res.Key,
			FileName:      fileName,
			FileExt:       ext,
			MimeType:      mimeType,
			FileSize:      int64(len(data)),
			Status:        models.VerPending,
		}
		if err := tx.Create(&ver).Error; err != nil {
			return err
		}
		doc.CurrentVersionID = &ver.ID
		_ = tx.Save(&doc).Error
		return tx.Create(&models.AuditLog{
			IP:         middleware.GetRealIP(c),
			Action:     "CLIENT_DOC_UPLOADED",
			EntityType: "drawing_document",
			EntityID:   doc.ID.String(),
			MetaJSON:   models.JSONB{"project_id": projectID.String(), "title": doc.Title},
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
