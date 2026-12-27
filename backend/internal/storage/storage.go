package storage

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/daftar-fani/backend/internal/config"
	"github.com/google/uuid"
)

type UploadResult struct {
	Key    string `json:"key"`
	URL    string `json:"url"`
	Driver string `json:"driver"`
}

type Provider interface {
	Upload(ctx context.Context, folder, filename, contentType string, data []byte) (*UploadResult, error)
	Read(ctx context.Context, key string) ([]byte, error)
	PresignGet(ctx context.Context, key string, ttl time.Duration) (string, error)
	PresignPut(ctx context.Context, key, contentType string, ttl time.Duration) (string, error)
}

type S3Provider struct {
	client    *s3.Client
	presigner *s3.PresignClient
	bucket    string
	endpoint  string
	publicURL string
	forcePath bool
}

type LocalProvider struct {
	baseDir string
}

func NewProvider(ctx context.Context, cfg *config.Config) (Provider, error) {
	if cfg.StorageDriver == "s3" && cfg.S3Endpoint != "" {
		awsCfg, err := awsconfig.LoadDefaultConfig(
			ctx,
			awsconfig.WithRegion(cfg.S3Region),
			awsconfig.WithCredentialsProvider(
				credentials.NewStaticCredentialsProvider(cfg.S3AccessKey, cfg.S3SecretKey, ""),
			),
		)
		if err != nil {
			return nil, fmt.Errorf("failed to load S3 config: %w", err)
		}

		client := s3.NewFromConfig(awsCfg, func(o *s3.Options) {
			o.BaseEndpoint = aws.String(cfg.S3Endpoint)
			o.UsePathStyle = cfg.S3ForcePath
		})

		return &S3Provider{
			client:    client,
			presigner: s3.NewPresignClient(client),
			bucket:    cfg.S3Bucket,
			endpoint:  strings.TrimRight(cfg.S3Endpoint, "/"),
			publicURL: cfg.S3PublicURL,
			forcePath: cfg.S3ForcePath,
		}, nil
	}

	if err := os.MkdirAll(cfg.LocalUploadDir, 0o755); err != nil {
		return nil, fmt.Errorf("failed to create local upload dir: %w", err)
	}
	return &LocalProvider{baseDir: cfg.LocalUploadDir}, nil
}

func (p *S3Provider) Upload(ctx context.Context, folder, filename, contentType string, data []byte) (*UploadResult, error) {
	ext := filepath.Ext(filename)
	key := fmt.Sprintf("%s/%s-%s%s", strings.Trim(folder, "/"), time.Now().Format("20060102"), uuid.NewString()[:8], ext)

	_, err := p.client.PutObject(ctx, &s3.PutObjectInput{
		Bucket:      aws.String(p.bucket),
		Key:         aws.String(key),
		Body:        bytes.NewReader(data),
		ContentType: aws.String(contentType),
	})
	if err != nil {
		return nil, fmt.Errorf("s3 put object failed: %w", err)
	}

	url := ""
	if p.publicURL != "" {
		url = fmt.Sprintf("%s/%s", p.publicURL, key)
	} else if p.forcePath {
		url = fmt.Sprintf("%s/%s/%s", p.endpoint, p.bucket, key)
	} else {
		url = fmt.Sprintf("%s/%s", p.endpoint, key)
	}

	return &UploadResult{
		Key:    key,
		URL:    url,
		Driver: "s3",
	}, nil
}

func (p *LocalProvider) Upload(_ context.Context, folder, filename, _ string, data []byte) (*UploadResult, error) {
	safeFolder := strings.ReplaceAll(strings.Trim(folder, "/"), "..", "")
	dir := filepath.Join(p.baseDir, safeFolder)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, err
	}

	ext := filepath.Ext(filename)
	name := fmt.Sprintf("%s-%s%s", time.Now().Format("20060102"), uuid.NewString()[:8], ext)
	fullPath := filepath.Join(dir, name)

	f, err := os.Create(fullPath)
	if err != nil {
		return nil, err
	}
	defer f.Close()

	if _, err := io.Copy(f, bytes.NewReader(data)); err != nil {
		return nil, err
	}

	key := fmt.Sprintf("%s/%s", safeFolder, name)
	return &UploadResult{
		Key:    key,
		URL:    fmt.Sprintf("/uploads/%s", key),
		Driver: "local",
	}, nil
}

func (p *S3Provider) Read(ctx context.Context, key string) ([]byte, error) {
	out, err := p.client.GetObject(ctx, &s3.GetObjectInput{
		Bucket: aws.String(p.bucket),
		Key:    aws.String(key),
	})
	if err != nil {
		return nil, err
	}
	defer out.Body.Close()
	return io.ReadAll(out.Body)
}

func (p *LocalProvider) Read(_ context.Context, key string) ([]byte, error) {
	clean := filepath.Clean(strings.TrimLeft(key, "/\\"))
	if strings.Contains(clean, "..") {
		return nil, fmt.Errorf("invalid file key")
	}
	return os.ReadFile(filepath.Join(p.baseDir, clean))
}

func clampPresignTTL(ttl time.Duration) time.Duration {
	if ttl < 5*time.Minute {
		return 5 * time.Minute
	}
	if ttl > 15*time.Minute {
		return 15 * time.Minute
	}
	return ttl
}

// PresignGet returns a short-lived (5–15 min) signed download URL for private S3 objects.
func (p *S3Provider) PresignGet(ctx context.Context, key string, ttl time.Duration) (string, error) {
	req, err := p.presigner.PresignGetObject(ctx, &s3.GetObjectInput{
		Bucket: aws.String(p.bucket),
		Key:    aws.String(key),
	}, s3.WithPresignExpires(clampPresignTTL(ttl)))
	if err != nil {
		return "", err
	}
	return req.URL, nil
}

// PresignPut returns a short-lived (5–15 min) signed upload URL for private S3 objects.
func (p *S3Provider) PresignPut(ctx context.Context, key, contentType string, ttl time.Duration) (string, error) {
	req, err := p.presigner.PresignPutObject(ctx, &s3.PutObjectInput{
		Bucket:      aws.String(p.bucket),
		Key:         aws.String(key),
		ContentType: aws.String(contentType),
	}, s3.WithPresignExpires(clampPresignTTL(ttl)))
	if err != nil {
		return "", err
	}
	return req.URL, nil
}

func (p *LocalProvider) PresignGet(_ context.Context, key string, _ time.Duration) (string, error) {
	return "/uploads/" + strings.TrimLeft(strings.ReplaceAll(key, "\\", "/"), "/"), nil
}

func (p *LocalProvider) PresignPut(_ context.Context, key, _ string, _ time.Duration) (string, error) {
	return "/api/v1/storage/upload?key=" + strings.TrimLeft(strings.ReplaceAll(key, "\\", "/"), "/"), nil
}
