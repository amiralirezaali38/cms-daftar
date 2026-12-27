package main

import (
	"flag"
	"fmt"
	"log"

	"github.com/daftar-fani/backend/internal/config"
	"github.com/daftar-fani/backend/internal/models"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

// Emergency offline CLI tool for On-Premise server admins to reset a forgotten manager password.
// Usage: go run ./cmd/reset-admin-password -username admin -password NewStrongPassword
func main() {
	username := flag.String("username", "admin", "Username of the manager/user to reset")
	password := flag.String("password", "", "New password (min 6 characters)")
	flag.Parse()

	if len(*password) < 6 {
		log.Fatal("password must be at least 6 characters (-password ...)")
	}

	cfg := config.Load()
	db, err := gorm.Open(postgres.Open(cfg.DatabaseURL), &gorm.Config{})
	if err != nil {
		log.Fatalf("failed to connect to PostgreSQL: %v", err)
	}

	var user models.User
	if err := db.Where("username = ?", *username).First(&user).Error; err != nil {
		log.Fatalf("user %q not found: %v", *username, err)
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(*password), bcrypt.DefaultCost)
	if err != nil {
		log.Fatalf("bcrypt error: %v", err)
	}

	if err := db.Model(&models.User{}).Where("id = ?", user.ID).Update("password_hash", string(hash)).Error; err != nil {
		log.Fatalf("failed to update password: %v", err)
	}

	_ = db.Create(&models.AuditLog{
		UserID:     &user.ID,
		IP:         "127.0.0.1",
		Action:     "PASSWORD_RESET_CLI",
		EntityType: "user",
		EntityID:   user.ID.String(),
		MetaJSON:   models.JSONB{"username": user.Username},
	}).Error

	fmt.Printf("Password for user %q (%s) updated successfully.\n", user.Username, user.Role)
}
