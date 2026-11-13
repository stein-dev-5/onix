// Package config loads server settings from the environment (and an optional .env file).
package config

import (
	"bufio"
	"errors"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

type Config struct {
	SMTPHost      string
	SMTPPort      int
	SMTPUser      string
	SMTPPassword  string
	SMTPFrom      string
	HTTPAddr      string
	PublicBaseURL string
	DatabaseURL   string
	JWTSecret     []byte
	TokenTTL      time.Duration

	// STUNURLs is a comma-separated list. TURNURL is optional; without it a call
	// works only when the two phones can reach each other directly.
	STUNURLs       string
	TURNPublicIP   string
	TURNURL        string
	TURNUsername   string
	TURNCredential string

	// Path to a Firebase service-account JSON (Firebase console → Project settings →
	// Service accounts → Generate new private key). Empty disables push.
	FirebaseCredentialsFile string

	UploadDir string

	// DevTopUp lets clients credit their balance without a payment provider.
	// Must be false in production.
	DevTopUp           bool
	PlatformFeePercent int64
	RingTimeout        time.Duration
	BillingInterval    time.Duration
	MinStartSeconds    int
	// Auto-offline: no app connection for OfflineGrace, or MissedCallsLimit
	// unanswered calls in a row. 0 disables the rule.
	OfflineGrace     time.Duration
	MissedCallsLimit int
	// Optional: serve the built admin panel (onix-admin/dist) at /admin.
	AdminDir string
	// Optional: public website (onix-site/dist) at / and the APK at /download/android.
	SiteDir     string
	APKPath     string
	SeedDemo    bool
	CORSOrigins []string
}

// Load reads .env (if present) and the process environment.
func Load() (*Config, error) {
	if err := loadDotEnv(".env"); err != nil {
		return nil, err
	}

	c := &Config{
		SMTPHost: env("SMTP_HOST", ""), SMTPPort: envInt("SMTP_PORT", 587), SMTPUser: env("SMTP_USER", ""), SMTPPassword: env("SMTP_PASSWORD", ""), SMTPFrom: env("SMTP_FROM", ""),
		HTTPAddr:                env("HTTP_ADDR", ":8080"),
		PublicBaseURL:           strings.TrimRight(env("PUBLIC_BASE_URL", "http://localhost:8080"), "/"),
		DatabaseURL:             env("DATABASE_URL", "postgres://onix:onix@localhost:5432/onix?sslmode=disable"),
		JWTSecret:               []byte(env("JWT_SECRET", "")),
		TokenTTL:                envDuration("TOKEN_TTL", 30*24*time.Hour),
		STUNURLs:                env("STUN_URLS", "stun:stun.l.google.com:19302"),
		TURNPublicIP:            env("TURN_PUBLIC_IP", ""),
		TURNURL:                 env("TURN_URL", ""),
		TURNUsername:            env("TURN_USERNAME", ""),
		TURNCredential:          env("TURN_CREDENTIAL", ""),
		FirebaseCredentialsFile: env("FIREBASE_CREDENTIALS_FILE", ""),
		UploadDir:               env("UPLOAD_DIR", "./uploads"),
		DevTopUp:                envBool("DEV_TOPUP", false),
		PlatformFeePercent:      int64(envInt("PLATFORM_FEE_PERCENT", 0)),
		RingTimeout:             envDuration("RING_TIMEOUT", 45*time.Second),
		BillingInterval:         envDuration("BILLING_INTERVAL", time.Second),
		MinStartSeconds:         envInt("MIN_START_SECONDS", 60),
		OfflineGrace:            envDuration("OFFLINE_GRACE", 3*time.Minute),
		MissedCallsLimit:        envInt("MISSED_CALLS_LIMIT", 2),
		AdminDir:                env("ADMIN_DIR", ""),
		SiteDir:                 env("SITE_DIR", ""),
		APKPath:                 env("APK_PATH", ""),
		SeedDemo:                envBool("SEED_DEMO", false),
		CORSOrigins:             strings.Split(env("CORS_ORIGINS", "*"), ","),
	}

	var errs []error
	if len(c.JWTSecret) < 32 {
		errs = append(errs, errors.New("JWT_SECRET must be at least 32 characters"))
	}
	if c.PlatformFeePercent < 0 || c.PlatformFeePercent > 100 {
		errs = append(errs, errors.New("PLATFORM_FEE_PERCENT must be 0..100"))
	}
	return c, errors.Join(errs...)
}

func env(key, def string) string {
	if v, ok := os.LookupEnv(key); ok && v != "" {
		return v
	}
	return def
}

func envInt(key string, def int) int {
	if v, err := strconv.Atoi(env(key, "")); err == nil {
		return v
	}
	return def
}

func envBool(key string, def bool) bool {
	if v, err := strconv.ParseBool(env(key, "")); err == nil {
		return v
	}
	return def
}

func envDuration(key string, def time.Duration) time.Duration {
	if v, err := time.ParseDuration(env(key, "")); err == nil {
		return v
	}
	return def
}

// loadDotEnv sets KEY=VALUE pairs from path without overriding real env vars.
func loadDotEnv(path string) error {
	f, err := os.Open(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	defer f.Close()

	sc := bufio.NewScanner(f)
	for n := 1; sc.Scan(); n++ {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		k, v, ok := strings.Cut(line, "=")
		if !ok {
			return fmt.Errorf("%s:%d: expected KEY=VALUE", path, n)
		}
		k = strings.TrimSpace(k)
		v = strings.Trim(strings.TrimSpace(v), `"'`)
		if _, exists := os.LookupEnv(k); !exists {
			os.Setenv(k, v)
		}
	}
	return sc.Err()
}
