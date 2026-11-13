package store

import (
	"context"
	"github.com/google/uuid"
	"onix/server/internal/db"
	"os"
	"testing"
)

func TestNativeDeviceCapabilityAndExpiry(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := db.Open(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err = db.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	st := New(pool)
	u, err := st.CreateUser(ctx, NewUser{Role: "operator", Email: uuid.NewString() + "@native.test", PasswordHash: "x", Name: "Test"})
	if err != nil {
		t.Fatal(err)
	}
	token := uuid.NewString()
	if err = st.SaveDevice(ctx, u.ID, token, "android", true); err != nil {
		t.Fatal(err)
	}
	tokens, err := st.NativeCallDeviceTokens(ctx, u.ID)
	if err != nil || len(tokens) != 1 {
		t.Fatalf("native registration: %v %v", tokens, err)
	}
	if err = st.SaveDevice(ctx, u.ID, token, "android", false); err != nil {
		t.Fatal(err)
	}
	tokens, err = st.NativeCallDeviceTokens(ctx, u.ID)
	if err != nil || len(tokens) != 0 {
		t.Fatalf("legacy capability: %v %v", tokens, err)
	}
	if err = st.SaveDevice(ctx, u.ID, token, "android", true); err != nil {
		t.Fatal(err)
	}
	_, err = pool.Exec(ctx, "UPDATE devices SET updated_at=now()-interval '31 days' WHERE token=$1", token)
	if err != nil {
		t.Fatal(err)
	}
	tokens, err = st.NativeCallDeviceTokens(ctx, u.ID)
	if err != nil || len(tokens) != 0 {
		t.Fatalf("stale push device: %v %v", tokens, err)
	}
}
