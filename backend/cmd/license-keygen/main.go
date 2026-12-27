package main

import (
	"fmt"
	"log"

	"github.com/daftar-fani/backend/internal/license"
)

func main() {
	pub, priv, err := license.GenerateKeyPair()
	if err != nil {
		log.Fatalf("failed to generate Ed25519 key pair: %v", err)
	}
	fmt.Println("# Keep LICENSE_PRIVATE_KEY ONLY on the central license server!")
	fmt.Printf("LICENSE_PRIVATE_KEY=%s\n", priv)
	fmt.Println("# Embed or place LICENSE_PUBLIC_KEY in the customer Go backend:")
	fmt.Printf("LICENSE_PUBLIC_KEY=%s\n", pub)
}
