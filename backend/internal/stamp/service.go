package stamp

import (
	"bytes"
	"fmt"
	"image"
	"image/color"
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
