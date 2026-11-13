package presence

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/google/uuid"

	"onix/server/internal/db"
	"onix/server/internal/model"
	"onix/server/internal/push"
	"onix/server/internal/realtime"
	"onix/server/internal/store"
)

// Integration tests; run with TEST_DATABASE_URL pointing at a disposable database.
func setup(t *testing.T, grace time.Duration, missedLimit int) (*Watcher, *store.Store) {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := db.Open(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := db.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	st := store.New(pool)
	ps, _ := push.New(ctx, "", st)
	w := New(st, realtime.NewHub(), ps, grace, missedLimit)
	t.Cleanup(w.Stop)
	return w, st
}

func onlineOperator(t *testing.T, st *store.Store) string {
	t.Helper()
	ctx := context.Background()
	u, err := st.CreateUser(ctx, store.NewUser{Role: model.RoleOperator, Email: uuid.NewString() + "@t.test", PasswordHash: "x", Name: "O"})
	if err != nil {
		t.Fatal(err)
	}
	pool, err := db.Open(ctx, os.Getenv("TEST_DATABASE_URL"))
	if err != nil {
		t.Fatal(err)
	}
	_, err = pool.Exec(ctx, `UPDATE operator_profiles SET verification_status='approved' WHERE user_id=$1`, u.ID)
	pool.Close()
	if err != nil {
		t.Fatal(err)
	}
	if err := st.SetOnline(ctx, u.ID, true); err != nil {
		t.Fatal(err)
	}
	return u.ID
}

func isOnline(t *testing.T, st *store.Store, id string) bool {
	t.Helper()
	u, err := st.UserByID(context.Background(), id)
	if err != nil {
		t.Fatal(err)
	}
	return u.Online
}

func TestOfflineAfterGraceWithoutConnection(t *testing.T) {
	w, st := setup(t, 200*time.Millisecond, 0)
	id := onlineOperator(t, st)

	w.Watch(id)
	time.Sleep(400 * time.Millisecond)
	if isOnline(t, st, id) {
		t.Fatal("operator still online after grace with no connection")
	}
	log, _ := st.AuditLog(context.Background(), id, 5)
	if len(log) == 0 || log[0].Action != "operator.auto_offline" || log[0].Details["reason"] != ReasonDisconnected {
		t.Fatalf("audit = %+v", log)
	}
}

func TestReconnectWithinGraceKeepsOnline(t *testing.T) {
	w, st := setup(t, 300*time.Millisecond, 0)
	id := onlineOperator(t, st)

	w.onPresence(id, false) // app dropped
	time.Sleep(100 * time.Millisecond)
	w.onPresence(id, true) // came back in time
	time.Sleep(400 * time.Millisecond)
	if !isOnline(t, st, id) {
		t.Fatal("operator taken offline despite reconnecting within grace")
	}
}

func TestOfflineAfterMissedCallsInRow(t *testing.T) {
	w, st := setup(t, 0, 2)
	ctx := context.Background()
	id := onlineOperator(t, st)

	w.MissedCall(ctx, id)
	if !isOnline(t, st, id) {
		t.Fatal("offline after a single missed call")
	}
	w.MissedCall(ctx, id)
	if isOnline(t, st, id) {
		t.Fatal("still online after 2 missed calls in a row")
	}
}

type sleepingNativeDevice struct{}

func (sleepingNativeDevice) Notify(context.Context, string, string, string, map[string]string, time.Duration) int {
	return 0
}
func (sleepingNativeDevice) CanWakeNative(context.Context, string) (bool, error) { return true, nil }
func TestNativePushDeviceStaysOnlineWithoutSocket(t *testing.T) {
	w, st := setup(t, 100*time.Millisecond, 2)
	w.push = sleepingNativeDevice{}
	id := onlineOperator(t, st)
	w.Watch(id)
	time.Sleep(300 * time.Millisecond)
	if !isOnline(t, st, id) {
		t.Fatal("sleeping native specialist was taken offline")
	}
	// Push reachability must never disable the missed-call safety rule.
	w.MissedCall(context.Background(), id)
	w.MissedCall(context.Background(), id)
	if isOnline(t, st, id) {
		t.Fatal("native specialist stayed online after missed-call limit")
	}
}
