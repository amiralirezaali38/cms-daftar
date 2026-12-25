package handlers

import (
	"io"
	"path/filepath"
	"strings"

	"github.com/daftar-fani/backend/internal/storage"
	"github.com/gofiber/fiber/v2"
)

type StorageHandler struct {
	provider storage.Provider
}

func NewStorageHandler(provider storage.Provider) *StorageHandler {
	return &StorageHandler{provider: provider}
}

func (h *StorageHandler) Upload(c *fiber.Ctx) error {
	fileHeader, err := c.FormFile("file")
	if err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "فایلی ارسال نشده است (فیلد file)",
		})
	}

	if fileHeader.Size > 5*1024*1024 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "حجم فایل نباید بیشتر از ۵ مگابایت باشد",
		})
	}

	ext := strings.ToLower(filepath.Ext(fileHeader.Filename))
	switch ext {
	case ".png", ".jpg", ".jpeg", ".webp", ".svg":
	default:
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "فقط فرمت‌های تصویری (PNG, JPG, WEBP, SVG) مجاز هستند",
		})
	}

	folder := strings.TrimSpace(c.FormValue("folder", "branding"))
	if folder != "branding" && folder != "stamps" {
		folder = "branding"
	}

	file, err := fileHeader.Open()
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "خطا در خواندن فایل",
		})
	}
	defer file.Close()

	data, err := io.ReadAll(file)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "خطا در پردازش فایل",
		})
	}

	contentType := fileHeader.Header.Get("Content-Type")
	if contentType == "" {
		contentType = "application/octet-stream"
	}

	res, err := h.provider.Upload(c.Context(), folder, fileHeader.Filename, contentType, data)
	if err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "خطا در آپلود فایل به فضای ذخیره‌سازی",
		})
	}

	return c.Status(fiber.StatusCreated).JSON(res)
}
