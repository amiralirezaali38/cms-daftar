package stamp

import (
	"bytes"
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/jpeg"
	_ "image/jpeg"
	"image/png"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"github.com/daftar-fani/backend/internal/models"
)

// RemoveWhiteBackground converts near-white pixels in a PNG/JPEG stamp image to transparent.
func RemoveWhiteBackground(data []byte) ([]byte, error) {
	img, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return data, nil // return original bytes untouched if decoding fails
	}

	bounds := img.Bounds()
	dst := image.NewNRGBA(bounds)
	for y := bounds.Min.Y; y < bounds.Max.Y; y++ {
		for x := bounds.Min.X; x < bounds.Max.X; x++ {
			r, g, b, a := img.At(x, y).RGBA()
			r8, g8, b8, a8 := uint8(r>>8), uint8(g>>8), uint8(b>>8), uint8(a>>8)
			if r8 > 235 && g8 > 235 && b8 > 235 {
				dst.SetNRGBA(x, y, color.NRGBA{R: r8, G: g8, B: b8, A: 0})
			} else {
				dst.SetNRGBA(x, y, color.NRGBA{R: r8, G: g8, B: b8, A: a8})
			}
		}
	}

	var buf bytes.Buffer
	if err := png.Encode(&buf, dst); err != nil {
		return data, err
	}
	return buf.Bytes(), nil
}

// ApplyStampToPDF attempts to overlay a PNG stamp on a PDF using pdfcpu CLI when available.
// If pdfcpu is not present on the host, it returns the original bytes alongside a flag.
func ApplyStampToPDF(pdfBytes, stampPNG []byte, position string, pages string, flatten bool, stampText string) ([]byte, bool, error) {
	pdfcpuPath, err := exec.LookPath("pdfcpu")
	if err != nil || len(pdfBytes) == 0 || len(stampPNG) == 0 {
		// Graceful fallback when running without pdfcpu binary
		return pdfBytes, false, nil
	}

	tmpDir, err := os.MkdirTemp("", "daftar-stamp-*")
	if err != nil {
		return pdfBytes, false, err
	}
	defer os.RemoveAll(tmpDir)

	inPDF := filepath.Join(tmpDir, "in.pdf")
	stampPath := filepath.Join(tmpDir, "stamp.png")
	outPDF := filepath.Join(tmpDir, "out.pdf")

	if err := os.WriteFile(inPDF, pdfBytes, 0o600); err != nil {
		return pdfBytes, false, err
	}
	if err := os.WriteFile(stampPath, stampPNG, 0o600); err != nil {
		return pdfBytes, false, err
	}

	pos := "br"
	switch strings.ToUpper(position) {
	case "BOTTOM_LEFT":
		pos = "bl"
	case "BOTTOM_CENTER":
		pos = "bc"
	default:
		pos = "br"
	}

	desc := fmt.Sprintf("position:%s, scale:0.2 rel, opacity:0.9, rot:0", pos)
	if flatten {
		desc += ", ontop:true"
	}

	args := []string{"stamp", "add", "-mode", "image"}
	if strings.TrimSpace(pages) != "" && strings.ToLower(pages) != "all" {
		args = append(args, "-pages", pages)
	}
	args = append(args, stampPath, desc, inPDF, outPDF)

	cmd := exec.Command(pdfcpuPath, args...)
	if out, err := cmd.CombinedOutput(); err != nil {
		return pdfBytes, false, fmt.Errorf("pdfcpu failed: %s (%w)", string(out), err)
	}

	// Optional date/code text stamp below the image
	if strings.TrimSpace(stampText) != "" {
		textOut := filepath.Join(tmpDir, "out_text.pdf")
		tDesc := fmt.Sprintf("position:%s, offset:0 -18, scale:0.12 rel, color:0.1 0.1 0.1", pos)
		tArgs := []string{"stamp", "add", "-mode", "text", stampText, tDesc, outPDF, textOut}
		if err := exec.Command(pdfcpuPath, tArgs...).Run(); err == nil {
			outPDF = textOut
		}
	}

	result, err := os.ReadFile(outPDF)
	if err != nil {
		return pdfBytes, false, err
	}
	return result, true, nil
}

// BuildSimplePDF creates a valid standalone PDF document containing structured lines.
func BuildSimplePDF(title string, lines []string) []byte {
	escapePDF := func(s string) string {
		s = strings.ReplaceAll(s, "\\", "\\\\")
		s = strings.ReplaceAll(s, "(", "\\(")
		s = strings.ReplaceAll(s, ")", "\\)")
		return s
	}

	var stream strings.Builder
	stream.WriteString("BT\n/F1 14 Tf\n50 780 Td\n")
	stream.WriteString(fmt.Sprintf("(%s) Tj\n", escapePDF(title)))
	stream.WriteString("/F1 10 Tf\n0 -24 Td\n")

	for _, line := range lines {
		stream.WriteString(fmt.Sprintf("(%s) Tj\n0 -15 Td\n", escapePDF(line)))
	}
	stream.WriteString("ET\n")

	content := stream.String()
	objects := []string{
		"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
		"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
		"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
		fmt.Sprintf("4 0 obj\n<< /Length %d >>\nstream\n%sendstream\nendobj\n", len(content), content),
		"5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
	}

	var pdf bytes.Buffer
	pdf.WriteString("%PDF-1.4\n")
	offsets := make([]int, len(objects)+1)
	for i, obj := range objects {
		offsets[i+1] = pdf.Len()
		pdf.WriteString(obj)
	}
	xrefOffset := pdf.Len()
	pdf.WriteString(fmt.Sprintf("xref\n0 %d\n", len(objects)+1))
	pdf.WriteString("0000000000 65535 f \n")
	for i := 1; i <= len(objects); i++ {
		pdf.WriteString(fmt.Sprintf("%010d 00000 n \n", offsets[i]))
	}
	pdf.WriteString(fmt.Sprintf("trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n", len(objects)+1, xrefOffset))
	return pdf.Bytes()
}

// GenerateProjectReportPDF builds the legal certificate PDF summary for a project.
func GenerateProjectReportPDF(
	project *models.Project,
	docs []models.DrawingDocument,
	stampLogs []models.StampApplicationLog,
	lobbyURL string,
) []byte {
	lines := []string{
		"----------------------------------------------------------------",
		fmt.Sprintf("Project Code: %s", project.Code),
		fmt.Sprintf("Status: %s | Priority: %s | Progress: %d%%", project.Status, project.Priority, project.ProgressPercent),
		fmt.Sprintf("Area: %.1f sqm | Floors: %d", project.AreaSqm, project.Floors),
		fmt.Sprintf("Ball in Court: %s", project.BallInCourt),
		fmt.Sprintf("Generated At: %s", time.Now().Format("2006-01-02 15:04")),
		fmt.Sprintf("Lobby / QR Verification URL: %s", lobbyURL),
		"----------------------------------------------------------------",
		fmt.Sprintf("Workflow Steps (%d):", len(project.Steps)),
	}

	for i, st := range project.Steps {
		if i >= 12 {
			lines = append(lines, fmt.Sprintf("  ... and %d more steps", len(project.Steps)-12))
			break
		}
		lines = append(lines, fmt.Sprintf("  %d. [%s] Weight: %d%% | Owner: %s", i+1, st.Status, st.WeightPercent, st.BallInCourt))
	}

	lines = append(lines, "----------------------------------------------------------------")
	lines = append(lines, fmt.Sprintf("Documents (%d) | Digital Stamp Logs (%d):", len(docs), len(stampLogs)))
	for i, d := range docs {
		if i >= 8 {
			break
		}
		lines = append(lines, fmt.Sprintf("  - %s | Status: %s | Revisions: %d", d.Category, d.Status, d.RevisionCount))
	}

	return BuildSimplePDF(fmt.Sprintf("Project Certificate - %s", project.Code), lines)
}

// ApplyWatermarkToFile stamps a translucent diagonal draft watermark onto PNG/JPEG images
// (and PDFs when pdfcpu is available). Returns watermarked bytes and true if applied.
func ApplyWatermarkToFile(data []byte, ext string, label string) ([]byte, bool) {
	if len(data) == 0 {
		return data, false
	}
	uExt := strings.ToUpper(strings.TrimPrefix(ext, "."))
	wmText := strings.TrimSpace(label)
	if wmText == "" {
		wmText = "DRAFT - NOT FINAL"
	}

	switch uExt {
	case "PNG", "JPG", "JPEG":
		img, _, err := image.Decode(bytes.NewReader(data))
		if err != nil {
			return data, false
		}
		b := img.Bounds()
		dst := image.NewNRGBA(b)
		draw.Draw(dst, b, img, b.Min, draw.Src)

		// Draw crisp translucent diagonal watermark stripes + subtle repeated band
		bandColor := color.NRGBA{R: 220, G: 38, B: 38, A: 36}
		lineColor := color.NRGBA{R: 185, G: 28, B: 28, A: 58}
		w, h := b.Dx(), b.Dy()
		step := 180
		if w > 1600 || h > 1600 {
			step = 260
		}
		for y := 0; y < h; y++ {
			for x := 0; x < w; x++ {
				diag := (x + y) % step
				if diag >= 0 && diag < 26 {
					dstPixel := dst.NRGBAAt(b.Min.X+x, b.Min.Y+y)
					dst.SetNRGBA(b.Min.X+x, b.Min.Y+y, blendNRGBA(dstPixel, bandColor))
				} else if diag == 26 || diag == 27 {
					dstPixel := dst.NRGBAAt(b.Min.X+x, b.Min.Y+y)
					dst.SetNRGBA(b.Min.X+x, b.Min.Y+y, blendNRGBA(dstPixel, lineColor))
				}
			}
		}

		// Stamp diagonal corner-to-corner border text label using 5x7 ASCII bitmap
		ascii := sanitizeWatermarkASCII(wmText)
		scale := 2
		if w >= 1000 {
			scale = 3
		}
		textW := len(ascii) * 6 * scale
		textH := 7 * scale
		drawYStep := step
		for cy := textH + 20; cy < h-textH; cy += drawYStep {
			offset := (cy / drawYStep) % 2 * 90
			for cx := 20 + offset; cx < w-textW-10; cx += textW + 140 {
				drawBitmapText(dst, b.Min.X+cx, b.Min.Y+cy, ascii, scale, color.NRGBA{R: 153, G: 27, B: 27, A: 110})
			}
		}

		var buf bytes.Buffer
		if uExt == "PNG" {
			if err := png.Encode(&buf, dst); err != nil {
				return data, false
			}
		} else {
			if err := jpeg.Encode(&buf, dst, &jpeg.Options{Quality: 88}); err != nil {
				return data, false
			}
		}
		return buf.Bytes(), true

	case "PDF":
		pdfcpuPath, err := exec.LookPath("pdfcpu")
		if err != nil {
			return data, false
		}
		tmpDir, err := os.MkdirTemp("", "daftar-wm-*")
		if err != nil {
			return data, false
		}
		defer os.RemoveAll(tmpDir)
		inPDF := filepath.Join(tmpDir, "in.pdf")
		outPDF := filepath.Join(tmpDir, "out.pdf")
		if err := os.WriteFile(inPDF, data, 0o600); err != nil {
			return data, false
		}
		desc := "scale:0.7 rel, op:0.22, rot:35, color:0.75 0.1 0.1"
		cmd := exec.Command(pdfcpuPath, "watermark", "add", "-mode", "text", "--", wmText, desc, inPDF, outPDF)
		if err := cmd.Run(); err != nil {
			return data, false
		}
		out, err := os.ReadFile(outPDF)
		if err != nil {
			return data, false
		}
		return out, true
	}
	return data, false
}

func blendNRGBA(dst, src color.NRGBA) color.NRGBA {
	a := float64(src.A) / 255.0
	inv := 1.0 - a
	return color.NRGBA{
		R: uint8(float64(src.R)*a + float64(dst.R)*inv),
		G: uint8(float64(src.G)*a + float64(dst.G)*inv),
		B: uint8(float64(src.B)*a + float64(dst.B)*inv),
		A: 255,
	}
}

func sanitizeWatermarkASCII(s string) string {
	var b strings.Builder
	for _, r := range strings.ToUpper(s) {
		if (r >= 'A' && r <= 'Z') || (r >= '0' && r <= '9') || r == ' ' || r == '-' {
			b.WriteRune(r)
		}
	}
	out := strings.TrimSpace(b.String())
	if out == "" {
		return "DRAFT - PREVIEW"
	}
	return out
}

var font5x7 = map[rune][7]uint8{
	'A': {0x0E, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11},
	'B': {0x1E, 0x11, 0x11, 0x1E, 0x11, 0x11, 0x1E},
	'C': {0x0E, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0E},
	'D': {0x1C, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1C},
	'E': {0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x1F},
	'F': {0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x10},
	'G': {0x0E, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0F},
	'H': {0x11, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11},
	'I': {0x0E, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0E},
	'J': {0x07, 0x02, 0x02, 0x02, 0x12, 0x12, 0x0C},
	'K': {0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11},
	'L': {0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1F},
	'M': {0x11, 0x1B, 0x15, 0x15, 0x11, 0x11, 0x11},
	'N': {0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11},
	'O': {0x0E, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E},
	'P': {0x1E, 0x11, 0x11, 0x1E, 0x10, 0x10, 0x10},
	'Q': {0x0E, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0D},
	'R': {0x1E, 0x11, 0x11, 0x1E, 0x14, 0x12, 0x11},
	'S': {0x0F, 0x10, 0x10, 0x0E, 0x01, 0x01, 0x1E},
	'T': {0x1F, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04},
	'U': {0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E},
	'V': {0x11, 0x11, 0x11, 0x11, 0x11, 0x0A, 0x04},
	'W': {0x11, 0x11, 0x11, 0x15, 0x15, 0x1B, 0x11},
	'X': {0x11, 0x11, 0x0A, 0x04, 0x0A, 0x11, 0x11},
	'Y': {0x11, 0x11, 0x0A, 0x04, 0x04, 0x04, 0x04},
	'Z': {0x1F, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1F},
	'0': {0x0E, 0x13, 0x15, 0x19, 0x11, 0x11, 0x0E},
	'1': {0x04, 0x0C, 0x04, 0x04, 0x04, 0x04, 0x0E},
	'2': {0x0E, 0x11, 0x01, 0x06, 0x08, 0x10, 0x1F},
	'3': {0x1E, 0x01, 0x01, 0x0E, 0x01, 0x01, 0x1E},
	'4': {0x02, 0x06, 0x0A, 0x12, 0x1F, 0x02, 0x02},
	'5': {0x1F, 0x10, 0x1E, 0x01, 0x01, 0x11, 0x0E},
	'6': {0x0E, 0x10, 0x10, 0x1E, 0x11, 0x11, 0x0E},
	'7': {0x1F, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08},
	'8': {0x0E, 0x11, 0x11, 0x0E, 0x11, 0x11, 0x0E},
	'9': {0x0E, 0x11, 0x11, 0x0F, 0x01, 0x01, 0x0E},
	'-': {0x00, 0x00, 0x00, 0x1F, 0x00, 0x00, 0x00},
	' ': {0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00},
}

func drawBitmapText(dst *image.NRGBA, x0, y0 int, text string, scale int, col color.NRGBA) {
	b := dst.Bounds()
	cx := x0
	for _, r := range text {
		glyph, ok := font5x7[r]
		if !ok {
			glyph = font5x7[' ']
		}
		for row := 0; row < 7; row++ {
			bits := glyph[row]
			for colIdx := 0; colIdx < 5; colIdx++ {
				if (bits & (1 << uint(4-colIdx))) != 0 {
					for sy := 0; sy < scale; sy++ {
						for sx := 0; sx < scale; sx++ {
							px := cx + colIdx*scale + sx
							py := y0 + row*scale + sy
							if px >= b.Min.X && px < b.Max.X && py >= b.Min.Y && py < b.Max.Y {
								dst.SetNRGBA(px, py, blendNRGBA(dst.NRGBAAt(px, py), col))
							}
						}
					}
				}
			}
		}
		cx += 6 * scale
	}
}
