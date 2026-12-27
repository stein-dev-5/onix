package api

import (
	"context"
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

func TestAnalyticsRejectsJoinedCategories(t *testing.T) {
	request := httptest.NewRequest("GET", "/?from=2026-01-01&until=2026-01-02&category=psychology%7Ccoaching", nil)
	if _, err := parseAnalyticsFilter(request); err == nil {
		t.Fatal("joined categories must not be accepted as one entry")
	}
}

func TestAnalyticsDatesAndCSVFormulas(t *testing.T) {
	request := httptest.NewRequest("GET", "/?from=2026-01-02&until=2026-01-01", nil)
	if _, err := parseAnalyticsFilter(request); err == nil {
		t.Fatal("an inverted period was accepted")
	}
	if csvValue(" =HYPERLINK(1)") != "' =HYPERLINK(1)" || csvValue(int64(-50)) != "-50" {
		t.Fatal("spreadsheet protection must escape textual formulas and preserve numeric signs")
	}
}

func TestAnalyticsRolesAndUTF8Export(t *testing.T) {
	address := os.Getenv("TEST_DATABASE_URL")
	if address == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	pool, err := db.Open(context.Background(), address)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := db.Migrate(context.Background(), pool); err != nil {
		t.Fatal(err)
	}
	storage := store.New(pool)
	issuer := auth.NewIssuer([]byte("isolated-test-key-with-thirty-two-characters"), time.Hour)
	router := New(&config.Config{}, storage, issuer, nil, nil, nil).Routes()
	for _, role := range []string{"client", "operator", "admin"} {
		verifyAnalyticsRole(t, router, storage, issuer, role)
	}
}

func verifyAnalyticsRole(t *testing.T, router http.Handler, storage *store.Store, issuer *auth.Issuer, role string) {
	t.Helper()
	user, err := storage.CreateUser(context.Background(), store.NewUser{Role: role, Email: uuid.NewString() + "@analytics.test", Name: "Тестовый пользователь", PasswordHash: "!disabled!"})
	if err != nil {
		t.Fatal(err)
	}
	token, err := issuer.Issue(user.ID, role)
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest("GET", "/v1/admin/analytics/support?from=2026-01-01&until=2027-01-01&format=csv", nil)
	request.Header.Set("Authorization", "Bearer "+token)
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)
	expected := http.StatusForbidden
	if role == "admin" {
		expected = http.StatusOK
		verifyAnalyticsCSV(t, response)
	}
	if response.Code != expected {
		t.Fatalf("role %s: got %d, expected %d", role, response.Code, expected)
	}
}

func verifyAnalyticsCSV(t *testing.T, response *httptest.ResponseRecorder) {
	t.Helper()
	if !strings.Contains(response.Body.String(), "Обращения в поддержку") || !strings.Contains(response.Header().Get("Content-Type"), "charset=utf-8") {
		t.Fatalf("invalid CSV: %s", response.Body.String())
	}
}
