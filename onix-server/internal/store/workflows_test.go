package store

import (
	"context"
	"errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"onix/server/internal/auth"
	"onix/server/internal/db"
	"onix/server/internal/model"
	"os"
	"strings"
	"sync"
	"testing"
)

func workflowFixture(t *testing.T) (*Store, *pgxpool.Pool, *model.User, *model.User, *model.User) {
	t.Helper()
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, e := db.Open(ctx, url)
	if e != nil {
		t.Fatal(e)
	}
	t.Cleanup(pool.Close)
	if e = db.Migrate(ctx, pool); e != nil {
		t.Fatal(e)
	}
	s := New(pool)
	makeUser := func(role string) *model.User {
		u, err := s.CreateUser(ctx, NewUser{Role: role, Email: uuid.NewString() + "@workflow.test", PasswordHash: "testhash", Name: role})
		if err != nil {
			t.Fatal(err)
		}
		return u
	}
	client, op, admin := makeUser("client"), makeUser("operator"), makeUser("admin")
	age, gender, about, education := 35, "female", "Описание практики", "Документ о квалификации"
	if _, e = s.UpdateProfile(ctx, op.ID, ProfilePatch{Age: &age, Gender: &gender, About: &about, Education: &education}); e != nil {
		t.Fatal(e)
	}
	avatar, voice := "photo.jpg", "voice.mp3"
	op, e = s.UpdateProfile(ctx, op.ID, ProfilePatch{AvatarURL: &avatar, VoiceURL: &voice})
	if e != nil {
		t.Fatal(e)
	}
	if e = s.RecordMaterialCheck(ctx, op, model.MaterialCheck{Photo: true, Voice: true, Description: true}); e != nil {
		t.Fatal(e)
	}
	if e = s.AddDocument(ctx, op.ID, "document.pdf", uuid.NewString()+".pdf", "application/pdf", 100); e != nil {
		t.Fatal(e)
	}
	if e = s.SubmitVerification(ctx, op.ID); e != nil {
		t.Fatal(e)
	}
	if e = s.ReviewVerification(ctx, admin.ID, op.ID, "approved", ""); e != nil {
		t.Fatal(e)
	}
	if e = s.SetOnline(ctx, op.ID, true); e != nil {
		t.Fatal(e)
	}
	if e = s.SetContactModes(ctx, op.ID, true, true, 1000, nil); e != nil {
		t.Fatal(e)
	}
	if e = s.SaveFeeSettings(ctx, admin.ID, 20, 20); e != nil {
		t.Fatal(e)
	}
	return s, pool, client, op, admin
}
func TestContactPrices(t *testing.T) {
	s, _, _, op, _ := workflowFixture(t)
	ctx := context.Background()
	minute := int64(7550)
	if err := s.SetContactModes(ctx, op.ID, true, true, 1500, &minute); err != nil {
		t.Fatal(err)
	}
	invalid := int64(99)
	if err := s.SetContactModes(ctx, op.ID, true, true, 300, &invalid); err == nil {
		t.Fatal("invalid minute rate accepted")
	}
	got, err := s.UserByID(ctx, op.ID)
	if err != nil || got.PricePerMinute != minute || got.PricePerMessage != 1500 {
		t.Fatalf("prices changed after invalid update: %v", err)
	}
	if err = s.SetContactModes(ctx, op.ID, false, true, 1200, nil); err != nil {
		t.Fatal(err)
	}
	got, err = s.UserByID(ctx, op.ID)
	if err != nil || got.PricePerMinute != minute || got.PricePerMessage != 1200 {
		t.Fatal("legacy update must preserve call rate")
	}
}
func TestChatVisibleCharactersAnd500Boundary(t *testing.T) {
	for _, test := range []struct {
		text         string
		chars, units int
	}{{strings.Repeat("я", 500), 500, 1}, {strings.Repeat("я", 501), 501, 2}, {strings.Repeat("x", 1001), 1001, 3}, {strings.Repeat("👨‍👩‍👧‍👦", 500), 500, 1}, {"  привет  ", 6, 1}} {
		_, chars, units, e := ChatText(test.text)
		if e != nil || chars != test.chars || units != test.units {
			t.Fatalf("count=%d units=%d err=%v", chars, units, e)
		}
	}
}
func TestChatBillingReplayRefundAndPrivacy(t *testing.T) {
	s, _, client, op, admin := workflowFixture(t)
	ctx := context.Background()
	s.TopUp(ctx, client.ID, 100000, "test")
	c, e := s.CreateChat(ctx, client.ID, op.ID, 20)
	if e != nil {
		t.Fatal(e)
	}
	key := uuid.NewString()
	m, _, e := s.SendChatMessage(ctx, c.ID, client.ID, key, strings.Repeat("я", 501))
	if e != nil || m.Cost != 2000 || m.Units != 2 {
		t.Fatalf("message=%+v err=%v", m, e)
	}
	replay, _, e := s.SendChatMessage(ctx, c.ID, client.ID, key, strings.Repeat("я", 501))
	if e != nil || replay.ID != m.ID || replay.Created {
		t.Fatal("retry was not idempotent")
	}
	u, _ := s.UserByID(ctx, client.ID)
	if *u.Balance != 98000 {
		t.Fatal("duplicate debit")
	}
	answer, _, e := s.SendChatMessage(ctx, c.ID, op.ID, uuid.NewString(), "Ответ специалиста")
	if e != nil || answer.Cost != 0 {
		t.Fatal("operator answer charged")
	}
	if _, e = s.Chat(ctx, c.ID, admin.ID); !errors.Is(e, ErrNotFound) {
		t.Fatal("third-party chat access")
	}
	if _, e = s.RefundChatMessage(ctx, admin.ID, m.ID, "Проверка возврата"); e != nil {
		t.Fatal(e)
	}
	s.RefundChatMessage(ctx, admin.ID, m.ID, "Повтор")
	u, _ = s.UserByID(ctx, client.ID)
	if *u.Balance != 100000 {
		t.Fatal("refund replay credited twice")
	}
	f, _ := s.Finance(ctx, op.ID)
	if f.Earned != 0 {
		t.Fatal("refund did not reverse earnings")
	}
}
func TestChatConcurrentSendsCannotOverdraw(t *testing.T) {
	s, _, client, op, _ := workflowFixture(t)
	ctx := context.Background()
	s.TopUp(ctx, client.ID, 5000, "test")
	c, e := s.CreateChat(ctx, client.ID, op.ID, 20)
	if e != nil {
		t.Fatal(e)
	}
	var wg sync.WaitGroup
	var mu sync.Mutex
	success := 0
	for i := 0; i < 10; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if _, _, err := s.SendChatMessage(ctx, c.ID, client.ID, uuid.NewString(), "Сообщение"); err == nil {
				mu.Lock()
				success++
				mu.Unlock()
			}
		}()
	}
	wg.Wait()
	if success != 5 {
		t.Fatalf("paid messages=%d", success)
	}
	u, _ := s.UserByID(ctx, client.ID)
	if *u.Balance != 0 {
		t.Fatal("wrong balance")
	}
	f, _ := s.Finance(ctx, op.ID)
	if f.Earned != 4000 {
		t.Fatalf("earnings=%d", f.Earned)
	}
}
func TestChatTariffAndCommissionAreFrozen(t *testing.T) {
	s, _, client, op, admin := workflowFixture(t)
	ctx := context.Background()
	s.TopUp(ctx, client.ID, 100000, "test")
	c, e := s.CreateChat(ctx, client.ID, op.ID, 20)
	if e != nil {
		t.Fatal(e)
	}
	s.SaveFeeSettings(ctx, admin.ID, 20, 30)
	s.SetContactModes(ctx, op.ID, true, true, 2000, nil)
	m, old, e := s.SendChatMessage(ctx, c.ID, client.ID, uuid.NewString(), "Первое")
	if e != nil || m.Cost != 1000 || old.OperatorShare != 800 {
		t.Fatal("active chat repriced")
	}
	s.CloseChat(ctx, c.ID, client.ID)
	next, e := s.CreateChat(ctx, client.ID, op.ID, 20)
	if e != nil || next.PricePerMessage != 2000 || next.FeePercent != 30 {
		t.Fatal("new chat ignored new settings")
	}
}
func TestPayoutReservationReplayAndResolution(t *testing.T) {
	s, pool, _, op, admin := workflowFixture(t)
	ctx := context.Background()
	pool.Exec(ctx, `UPDATE operator_profiles SET earned=30000 WHERE user_id=$1`, op.ID)
	key := uuid.NewString()
	p, e := s.RequestPayout(ctx, op.ID, key, 20000, "+79991234567", "Банк", "Тестовый получатель")
	if e != nil {
		t.Fatal(e)
	}
	replay, e := s.RequestPayout(ctx, op.ID, key, 20000, "+79991234567", "Банк", "Тестовый получатель")
	if e != nil || replay.ID != p.ID {
		t.Fatal("duplicate payout request")
	}
	if _, e = s.RequestPayout(ctx, op.ID, uuid.NewString(), 20000, "+79991234567", "Банк", "Тестовый получатель"); e == nil {
		t.Fatal("reserved money was reused")
	}
	f, _ := s.Finance(ctx, op.ID)
	if f.Available != 10000 || f.Reserved != 20000 {
		t.Fatal("reservation wrong")
	}
	if e = s.ResolvePayout(ctx, admin.ID, p.ID, "paid", "", ""); e == nil {
		t.Fatal("paid without transfer reference")
	}
	if e = s.ResolvePayout(ctx, admin.ID, p.ID, "paid", "", "bank-reference"); e != nil {
		t.Fatal(e)
	}
	s.ResolvePayout(ctx, admin.ID, p.ID, "paid", "", "bank-reference")
	var count int
	pool.QueryRow(ctx, `SELECT count(*) FROM transactions WHERE user_id=$1 AND type='payout'`, op.ID).Scan(&count)
	if count != 1 {
		t.Fatal("duplicate payout ledger")
	}
	f, _ = s.Finance(ctx, op.ID)
	if f.Available != 10000 || f.Paid != 20000 || f.Reserved != 0 {
		t.Fatal("paid summary wrong")
	}
}
func TestReviewedProfileChangesRequireNewReview(t *testing.T) {
	s, _, _, op, _ := workflowFixture(t)
	ctx := context.Background()
	about := "Изменённая анкета"
	u, e := s.UpdateProfile(ctx, op.ID, ProfilePatch{About: &about})
	if e != nil || u.VerificationStatus != "draft" || u.Online {
		t.Fatalf("review not invalidated: %+v %v", u, e)
	}
	if e = s.SetOnline(ctx, op.ID, true); e == nil {
		t.Fatal("unreviewed specialist went online")
	}
}
func TestSupportOwnerIsolation(t *testing.T) {
	s, _, client, op, admin := workflowFixture(t)
	ctx := context.Background()
	id, e := s.CreateTicket(ctx, client.ID, "Проверка", "technical", "Описание проблемы")
	if e != nil {
		t.Fatal(e)
	}
	if _, _, e = s.Ticket(ctx, id, op.ID); !errors.Is(e, ErrNotFound) {
		t.Fatal("support leak")
	}
	if e = s.ReplyTicket(ctx, id, admin.ID, "", "Ответ поддержки", "waiting_user"); e != nil {
		t.Fatal(e)
	}
	ticket, messages, e := s.Ticket(ctx, id, client.ID)
	if e != nil || len(messages) != 2 || ticket.Status != "waiting_user" {
		t.Fatal("support reply missing")
	}
}
func TestPasswordResetSingleUseAndSessionRevocation(t *testing.T) {
	s, pool, client, _, _ := workflowFixture(t)
	ctx := context.Background()
	created, e := s.CreatePasswordReset(ctx, client.Email, "hashed-token")
	if e != nil || !created {
		t.Fatal(e)
	}
	hash, _ := auth.HashPassword("new-password-123")
	id, e := s.ResetPassword(ctx, "hashed-token", hash)
	if e != nil || id != client.ID {
		t.Fatal(e)
	}
	if ok, _ := s.ValidAuthVersion(ctx, id, 0); ok {
		t.Fatal("old session survived")
	}
	if ok, _ := s.ValidAuthVersion(ctx, id, 1); !ok {
		t.Fatal("new session rejected")
	}
	if _, e = s.ResetPassword(ctx, "hashed-token", hash); e == nil {
		t.Fatal("reset link reused")
	}
	_, saved, _ := s.Credentials(ctx, client.Email)
	if !auth.CheckPassword(saved, "new-password-123") {
		t.Fatal("password not replaced")
	}
	pool.Exec(ctx, `UPDATE password_resets SET consumed_at=NULL,expires_at=now()-interval '1 second' WHERE user_id=$1`, id)
	if _, e = s.ResetPassword(ctx, "hashed-token", hash); e == nil {
		t.Fatal("expired token accepted")
	}
}
func TestDocumentRemovalRevokesApproval(t *testing.T) {
	s, pool, _, op, _ := workflowFixture(t)
	ctx := context.Background()
	var id string
	if err := pool.QueryRow(ctx, `SELECT id FROM verification_documents WHERE user_id=$1`, op.ID).Scan(&id); err != nil {
		t.Fatal(err)
	}
	if _, err := s.RemoveVerificationDocument(ctx, op.ID, id); err != nil {
		t.Fatal(err)
	}
	got, err := s.UserByID(ctx, op.ID)
	if err != nil || got.VerificationStatus != "unverified" || !got.CanConsult {
		t.Fatal("document removal must only revoke manual approval")
	}
	if err := s.SetOnline(ctx, op.ID, true); err != nil {
		t.Fatal(err)
	}
	if err := s.SubmitVerification(ctx, op.ID); err == nil {
		t.Fatal("submitted without documents")
	}
}
func TestAccountDeletionRequiresOwnerRequestAndSettledBalance(t *testing.T) {
	s, pool, client, _, admin := workflowFixture(t)
	ctx := context.Background()
	ticket, err := s.CreateTicket(ctx, client.ID, "Удаление", "account_deletion", "Удалите мой аккаунт")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = pool.Exec(ctx, `UPDATE users SET balance=100 WHERE id=$1`, client.ID); err != nil {
		t.Fatal(err)
	}
	if _, _, _, err = s.AnonymizeRequestedAccount(ctx, admin.ID, ticket); err == nil {
		t.Fatal("deleted unsettled account")
	}
	pool.Exec(ctx, `UPDATE users SET balance=0 WHERE id=$1`, client.ID)
	id, _, _, err := s.AnonymizeRequestedAccount(ctx, admin.ID, ticket)
	if err != nil || id != client.ID {
		t.Fatal(err)
	}
	user, err := s.UserByID(ctx, client.ID)
	if err != nil {
		t.Fatal(err)
	}
	if user.Name != "Удалённый аккаунт" || user.Email == client.Email {
		t.Fatal("personal profile retained")
	}
	if ok, _ := s.ValidAuthVersion(ctx, client.ID, 0); ok {
		t.Fatal("deleted account session survived")
	}
	if _, _, _, err = s.AnonymizeRequestedAccount(ctx, admin.ID, ticket); err == nil {
		t.Fatal("closed deletion request reused")
	}
}

func TestOnlinePreviewCannotCharge(t *testing.T) {
	s, pool, client, op, _ := workflowFixture(t)
	ctx := context.Background()
	if _, err := pool.Exec(ctx, `UPDATE operator_profiles SET accepts_calls=false,accepts_chat=false WHERE user_id=$1`, op.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := s.TopUp(ctx, client.ID, 100000, "test"); err != nil {
		t.Fatal(err)
	}
	profile, err := s.UserByID(ctx, op.ID)
	if err != nil || !profile.Online || profile.AcceptsCalls || profile.AcceptsChat {
		t.Fatal("Неверный статус демонстрационного профиля", err)
	}
	ids, err := s.OnlineOperatorIDs(ctx)
	if err != nil {
		t.Fatal(err)
	}
	for _, id := range ids {
		if id == op.ID {
			t.Fatal("Демонстрационному профилю назначен таймер отключения")
		}
	}
	for _, kind := range []string{"audio", "video"} {
		if _, err = s.CreateCall(ctx, client.ID, op.ID, kind, uuid.NewString(), 60); !errors.Is(err, ErrNotFound) {
			t.Fatalf("Вызов %s не заблокирован: %v", kind, err)
		}
	}
	if _, err = s.CreateChat(ctx, client.ID, op.ID, 20); err == nil {
		t.Fatal("Доступна переписка с демонстрационным профилем")
	}
}

func TestMaterialGate(t *testing.T) {
	s, _, client, op, admin := workflowFixture(t)
	ctx := context.Background()
	voice := "new.mp3"
	draft, err := s.UpdateProfile(ctx, op.ID, ProfilePatch{VoiceURL: &voice})
	if err != nil || draft.Online || draft.CanConsult || draft.MaterialCheck != nil {
		t.Fatal("voice replacement kept approval", err)
	}
	if s.AddDocument(ctx, op.ID, "test.pdf", uuid.NewString()+".pdf", "application/pdf", 100) == nil {
		t.Fatal("documents before AI")
	}
	if s.SubmitVerification(ctx, op.ID) == nil || s.SetOnline(ctx, op.ID, true) == nil {
		t.Fatal("first stage bypass")
	}
	if s.RecordMaterialCheck(ctx, op, model.MaterialCheck{Photo: true, Voice: true, Description: true}) == nil {
		t.Fatal("stale check accepted")
	}
	if err = s.RecordMaterialCheck(ctx, draft, model.MaterialCheck{Photo: true, Description: true}); err != nil {
		t.Fatal(err)
	}
	if s.SetOnline(ctx, op.ID, true) == nil {
		t.Fatal("partial check accepted")
	}
	if err = s.RecordMaterialCheck(ctx, draft, model.MaterialCheck{Photo: true, Voice: true, Description: true}); err != nil {
		t.Fatal(err)
	}
	if err = s.SetOnline(ctx, op.ID, true); err != nil {
		t.Fatal(err)
	}
	chat, err := s.CreateChat(ctx, client.ID, op.ID, 0)
	if err != nil || chat.FeePercent != 20 {
		t.Fatal("different chat fee", err)
	}
	if _, err = s.TopUp(ctx, client.ID, 100000, "test"); err != nil {
		t.Fatal(err)
	}
	message, _, err := s.SendChatMessage(ctx, chat.ID, client.ID, uuid.NewString(), "Проверка")
	if err != nil || message.Cost != 1000 {
		t.Fatal("unverified chat", err)
	}
	call, err := s.CreateCall(ctx, client.ID, op.ID, "audio", uuid.NewString(), 1, 20)
	if err != nil || call.FeePercent != 20 {
		t.Fatal("unverified call", err)
	}
	if err = s.SubmitVerification(ctx, op.ID); err != nil {
		t.Fatal(err)
	}
	pending, err := s.UserByID(ctx, op.ID)
	if err != nil || !pending.Online || !pending.CanConsult || pending.Public().VerificationStatus != "unverified" || pending.Public().MaterialCheck != nil {
		t.Fatal("pending publication", err)
	}
	if err = s.ReviewVerification(ctx, admin.ID, op.ID, "approved", ""); err != nil {
		t.Fatal(err)
	}
	current, err := s.UserByID(ctx, op.ID)
	if err != nil || !current.Online || current.Public().VerificationStatus != "approved" {
		t.Fatal("review", err)
	}
}
