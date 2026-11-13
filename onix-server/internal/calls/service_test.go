package calls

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
func setup(t *testing.T) (*Service, *store.Store) {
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
	svc := NewService(st, realtime.NewHub(), ps, []model.ICEServer{{URLs: "stun:stun.l.google.com:19302"}},
		Options{RingTimeout: 300 * time.Millisecond, FeePercent: 20, BillingInterval: 200 * time.Millisecond, MinStartSeconds: 2})
	t.Cleanup(svc.Shutdown)
	return svc, st
}

func newPair(t *testing.T, st *store.Store, price, balance int64) (clientID, operatorID string) {
	t.Helper()
	ctx := context.Background()
	c, err := st.CreateUser(ctx, store.NewUser{Role: model.RoleClient, Email: uuid.NewString() + "@t.test", PasswordHash: "x", Name: "C"})
	if err != nil {
		t.Fatal(err)
	}
	o, err := st.CreateUser(ctx, store.NewUser{Role: model.RoleOperator, Email: uuid.NewString() + "@t.test", PasswordHash: "x", Name: "O"})
	if err != nil {
		t.Fatal(err)
	}
	pool, err := db.Open(ctx, os.Getenv("TEST_DATABASE_URL"))
	if err != nil {
		t.Fatal(err)
	}
	_, err = pool.Exec(ctx, `UPDATE operator_profiles SET verification_status='approved' WHERE user_id=$1`, o.ID)
	pool.Close()
	if err != nil {
		t.Fatal(err)
	}
	if err := st.SetOnline(ctx, o.ID, true); err != nil {
		t.Fatal(err)
	}
	if err := st.SetPrice(ctx, o.ID, price); err != nil {
		t.Fatal(err)
	}
	if balance > 0 {
		if _, err := st.TopUp(ctx, c.ID, balance, "test"); err != nil {
			t.Fatal(err)
		}
	}
	return c.ID, o.ID
}

func waitStatus(t *testing.T, st *store.Store, callID, want string, within time.Duration) *model.Call {
	t.Helper()
	deadline := time.Now().Add(within)
	for {
		c, err := st.CallByID(context.Background(), callID)
		if err != nil {
			t.Fatal(err)
		}
		if c.Status == want {
			return c
		}
		if time.Now().After(deadline) {
			t.Fatalf("call status = %s, want %s", c.Status, want)
		}
		time.Sleep(20 * time.Millisecond)
	}
}

func TestBillsPerSecondAndEndsWhenMoneyRunsOut(t *testing.T) {
	svc, st := setup(t)
	ctx := context.Background()
	// 60 ₽/min = 1 ₽/s; 3.5 ₽ on balance → exactly 3 paid seconds, 0.5 ₽ left.
	clientID, opID := newPair(t, st, 6000, 350)
	// TopUp enforces no minimum at store level, so 350 kop is fine here.

	started, err := svc.Create(ctx, clientID, opID, "audio")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := svc.Accept(ctx, opID, started.Call.ID); err != nil {
		t.Fatal(err)
	}

	call := waitStatus(t, st, started.Call.ID, model.CallEnded, 6*time.Second)
	if call.BilledSeconds != 3 || call.Total != 300 {
		t.Fatalf("billed %d s / %d kop, want 3 / 300", call.BilledSeconds, call.Total)
	}
	if call.EndReason == nil || *call.EndReason != "insufficient_funds" {
		t.Fatalf("end reason = %v", call.EndReason)
	}
	if call.OperatorShare != 240 { // 20 % platform fee
		t.Fatalf("operator share = %d, want 240", call.OperatorShare)
	}
	client, _ := st.UserByID(ctx, clientID)
	if *client.Balance != 50 {
		t.Fatalf("client balance = %d, want 50", *client.Balance)
	}
	txs, _ := st.Transactions(ctx, clientID, 10)
	if len(txs) != 2 || txs[0].Amount != -300 {
		t.Fatalf("transactions = %+v", txs)
	}
}

func TestHangupChargesExactSecondsAndStopsBilling(t *testing.T) {
	svc, st := setup(t)
	ctx := context.Background()
	clientID, opID := newPair(t, st, 6000, 100000)

	started, _ := svc.Create(ctx, clientID, opID, "video")
	if _, err := svc.Accept(ctx, opID, started.Call.ID); err != nil {
		t.Fatal(err)
	}
	time.Sleep(2100 * time.Millisecond)
	ended, err := svc.End(ctx, opID, started.Call.ID)
	if err != nil {
		t.Fatal(err)
	}
	if ended.BilledSeconds != 2 || ended.Total != 200 {
		t.Fatalf("billed %d s / %d kop, want 2 / 200", ended.BilledSeconds, ended.Total)
	}
	time.Sleep(1200 * time.Millisecond) // would bill more if the loop were still running
	call, _ := st.CallByID(ctx, started.Call.ID)
	if call.BilledSeconds != 2 {
		t.Fatalf("billed after hangup: %d s", call.BilledSeconds)
	}
}

func TestCostRoundingNeverDrifts(t *testing.T) {
	// 50 ₽/min: charging second by second must equal charging a whole minute at once.
	var sum int64
	for s := 1; s <= 60; s++ {
		sum += model.CostFor(5000, s) - model.CostFor(5000, s-1)
	}
	if sum != 5000 {
		t.Fatalf("sum of per-second charges = %d, want 5000", sum)
	}
	if got := model.AffordableSeconds(5000, 0, 250); got != 3 { // 83.3 kop/s
		t.Fatalf("affordable = %d, want 3", got)
	}
}

func TestUnansweredCallIsMissed(t *testing.T) {
	svc, st := setup(t)
	ctx := context.Background()
	clientID, opID := newPair(t, st, 1000, 100000)

	started, _ := svc.Create(ctx, clientID, opID, "audio")
	call := waitStatus(t, st, started.Call.ID, model.CallMissed, time.Second)
	if call.Total != 0 {
		t.Fatalf("missed call charged %d", call.Total)
	}
	// Operator is free again.
	if _, err := svc.Create(ctx, clientID, opID, "audio"); err != nil {
		t.Fatalf("second call after missed: %v", err)
	}
}
