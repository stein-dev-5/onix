package api

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"onix/server/internal/auth"
	"onix/server/internal/config"
	"onix/server/internal/db"
	"onix/server/internal/store"
)

func registerRequest(role, name, email, password string) *http.Request {
	payload, _ := json.Marshal(map[string]string{"role": role, "name": name, "email": email, "password": password})
	r := httptest.NewRequest(http.MethodPost, "/v1/auth/register", bytes.NewReader(payload))
	r.Header.Set("Content-Type", "application/json")
	return r
}

func TestRegistrationValidation(t *testing.T) {
	for _, c := range []struct{ role, name, email, password string }{
		{"admin", "Имя", "a@test.com", "123456"},
		{"", "Имя", "a@test.com", "123456"},
		{"operator", " А ", "a@test.com", "123456"},
		{"operator", strings.Repeat("я", 81), "a@test.com", "123456"},
		{"client", "Имя", "a@test", "123456"},
		{"client", "Имя", "a@test.com", "ёлка"},
		{"client", "Имя", "a@test.com", strings.Repeat("ю", 37)},
	} {
		w := httptest.NewRecorder()
		new(Server).register(w, registerRequest(c.role, c.name, c.email, c.password))
		if w.Code != 400 {
			t.Fatalf("expected 400, got %d", w.Code)
		}
	}
}

func TestRegistrationRoles(t *testing.T) {
	address := os.Getenv("TEST_DATABASE_URL")
	if address == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	pool, err := db.Open(context.Background(), address)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err = db.Migrate(context.Background(), pool); err != nil {
		t.Fatal(err)
	}
	router := New(&config.Config{}, store.New(pool), auth.NewIssuer([]byte("registration-integration-test-only"), time.Hour), nil, nil, nil).Routes()
	for _, role := range []string{"client", "operator"} {
		email := uuid.NewString() + "@registration.test"
		w := httptest.NewRecorder()
		router.ServeHTTP(w, registerRequest(role, "  Анна  ", strings.ToUpper(email), "пример"))
		var response authResponse
		if w.Code != 201 || json.Unmarshal(w.Body.Bytes(), &response) != nil || response.User == nil || response.User.Role != role || response.User.Name != "Анна" || response.User.Email != email || response.Token == "" {
			t.Fatalf("registration failed for %s, status %d", role, w.Code)
		}
		if role == "operator" && response.User.VerificationStatus != "draft" {
			t.Fatal("expected draft")
		}
		w = httptest.NewRecorder()
		router.ServeHTTP(w, registerRequest(role, "Анна", email, "пример"))
		if w.Code != 409 {
			t.Fatalf("duplicate registration returned %d", w.Code)
		}
	}
}
