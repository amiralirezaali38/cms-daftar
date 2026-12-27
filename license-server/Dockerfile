# syntax=docker/dockerfile:1
FROM golang:1.23-alpine AS builder
WORKDIR /app
COPY go.mod ./
COPY . .
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /license-server ./cmd/server

FROM alpine:3.20 AS runner
WORKDIR /app
RUN apk add --no-cache ca-certificates tzdata && adduser -D -u 10001 licuser
COPY --from=builder /license-server /app/license-server
USER licuser
EXPOSE 9090
ENTRYPOINT ["/app/license-server"]
