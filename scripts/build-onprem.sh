#!/usr/bin/env bash
set -euo pipefail

# Static hardened On-Premise build script for Daftar-Fani Go backend
# Usage:
#   LICENSE_PUBLIC_KEY="<base64url-ed25519-pub>" ./scripts/build-onprem.sh
#   USE_GARBLE=1 LICENSE_PUBLIC_KEY="<base64url-ed25519-pub>" ./scripts/build-onprem.sh

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
OUT_DIR="${ROOT_DIR}/dist"
mkdir -p "${OUT_DIR}"

PUB_KEY="${LICENSE_PUBLIC_KEY:-}"
LDFLAGS="-s -w"
if [ -n "${PUB_KEY}" ]; then
  LDFLAGS="${LDFLAGS} -X github.com/daftar-fani/backend/internal/license.EmbeddedPublicKey=${PUB_KEY}"
fi

cd "${ROOT_DIR}/backend"

if [ "${USE_GARBLE:-0}" = "1" ]; then
  echo "[build] Building obfuscated static binary with garble..."
  CGO_ENABLED=0 GOOS=linux GOARCH=amd64 garble -literals -tiny build -trimpath -ldflags="${LDFLAGS}" -o "${OUT_DIR}/daftar-fani-server-linux-amd64" ./cmd/server
else
  echo "[build] Building stripped static binary with go build (-trimpath -ldflags=\"-s -w\")..."
  CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="${LDFLAGS}" -o "${OUT_DIR}/daftar-fani-server-linux-amd64" ./cmd/server
fi

echo "[build] Done: ${OUT_DIR}/daftar-fani-server-linux-amd64"
