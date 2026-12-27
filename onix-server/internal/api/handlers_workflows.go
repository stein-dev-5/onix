package api

import (
	"context"
	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"io"
	"mime"
	"net/http"
	"onix/server/internal/realtime"
	"onix/server/internal/store"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

func resourceID(w http.ResponseWriter, r *http.Request) (string, bool) {
	id := chi.URLParam(r, "id")
	if _, err := uuid.Parse(id); err != nil {
		writeErr(w, r, errBadRequest("Некорректный идентификатор"))
		return "", false
	}
	return id, true
}
func bounded(text string, min, max int) bool {
	n := utf8.RuneCountInString(strings.TrimSpace(text))
	return n >= min && n <= max
}
func (s *Server) notify(user, title, body, kind, id string) {
	if s.pusher != nil {
		go func() {
			ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
			defer cancel()
			s.pusher.Notify(ctx, user, title, body, map[string]string{"type": kind, "id": id}, time.Hour)
		}()
	}
}
func (s *Server) verification(w http.ResponseWriter, r *http.Request) {
	u, err := s.store.UserByID(r.Context(), who(r).UserID)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	docs, err := s.store.Documents(r.Context(), u.ID)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, 200, map[string]any{"user": u, "documents": docs})
}
func (s *Server) submitVerification(w http.ResponseWriter, r *http.Request) {
	if err := s.store.SubmitVerification(r.Context(), who(r).UserID); err != nil {
		writeErr(w, r, err)
		return
	}
	s.verification(w, r)
}
func (s *Server) privateDocumentDir() string {
	return filepath.Join(filepath.Dir(s.cfg.UploadDir), "private", "verification")
}
func (s *Server) uploadVerification(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 11<<20)
	if err := r.ParseMultipartForm(11 << 20); err != nil {
		writeErr(w, r, errBadRequest("Документ должен быть не больше 10 МБ"))
		return
	}
	defer r.MultipartForm.RemoveAll()
	file, header, err := r.FormFile("file")
	if err != nil {
		writeErr(w, r, errBadRequest("Выберите PDF, JPEG или PNG"))
		return
	}
	defer file.Close()
	data, err := io.ReadAll(io.LimitReader(file, (10<<20)+1))
	if err != nil || len(data) < 1 || len(data) > 10<<20 {
		writeErr(w, r, errBadRequest("Документ должен быть не больше 10 МБ"))
		return
	}
	contentType := http.DetectContentType(data)
	extensions := map[string]string{"application/pdf": ".pdf", "image/jpeg": ".jpg", "image/png": ".png"}
	ext, ok := extensions[contentType]
	if !ok {
		writeErr(w, r, errBadRequest("Поддерживаются только PDF, JPEG и PNG"))
		return
	}
	name := filepath.Base(strings.ReplaceAll(header.Filename, "\\", "/"))
	if !bounded(name, 1, 150) {
		writeErr(w, r, errBadRequest("Слишком длинное имя документа"))
		return
	}
	dir := s.privateDocumentDir()
	if err = os.MkdirAll(dir, 0700); err != nil {
		writeErr(w, r, err)
		return
	}
	storage := uuid.NewString() + ext
	path := filepath.Join(dir, storage)
	if err = os.WriteFile(path, data, 0600); err != nil {
		writeErr(w, r, err)
		return
	}
	if err = s.store.AddDocument(r.Context(), who(r).UserID, name, storage, contentType, int64(len(data))); err != nil {
		os.Remove(path)
		writeErr(w, r, err)
		return
	}
	s.verification(w, r)
}
func (s *Server) downloadVerification(w http.ResponseWriter, r *http.Request) {
	id, ok := resourceID(w, r)
	if !ok {
		return
	}
	doc, err := s.store.Document(r.Context(), id)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	if who(r).Role != "admin" && who(r).UserID != doc.UserID {
		writeErr(w, r, errForbidden)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Content-Type", doc.MIME)
	w.Header().Set("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": doc.Filename}))
	http.ServeFile(w, r, filepath.Join(s.privateDocumentDir(), doc.StorageName))
}
func (s *Server) adminVerifications(w http.ResponseWriter, r *http.Request) {
	rows, err := s.store.VerificationQueue(r.Context())
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, 200, rows)
}
func (s *Server) adminVerification(w http.ResponseWriter, r *http.Request) {
	id, ok := resourceID(w, r)
	if !ok {
		return
	}
	u, err := s.store.UserByID(r.Context(), id)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	docs, err := s.store.Documents(r.Context(), id)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, 200, map[string]any{"user": u, "documents": docs})
}
func (s *Server) adminReviewVerification(w http.ResponseWriter, r *http.Request) {
	id, ok := resourceID(w, r)
	if !ok {
		return
	}
	var in struct {
		Status           string `json:"status"`
		DocumentsChecked bool   `json:"documentsChecked"`
		Note             string `json:"note"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	if in.Status == "approved" && !in.DocumentsChecked {
		writeErr(w, r, errBadRequest("Подтвердите проверку документов"))
		return
	}
	if !bounded(in.Note, 0, 2000) {
		writeErr(w, r, errBadRequest("Сократите замечание до 2000 символов"))
		return
	}
	if err := s.store.ReviewVerification(r.Context(), who(r).UserID, id, in.Status, strings.TrimSpace(in.Note)); err != nil {
		writeErr(w, r, err)
		return
	}
	s.hub.Send(id, realtime.Event{Type: "profile.reviewed", Data: map[string]string{"status": in.Status}})
	s.notify(id, "Проверка анкеты завершена", "Результат доступен в кабинете специалиста", "profile.reviewed", id)
	s.adminVerification(w, r)
}
func (s *Server) contactModes(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Calls  bool   `json:"acceptsCalls"`
		Chat   bool   `json:"acceptsChat"`
		Price  int64  `json:"pricePerMessage"`
		Minute *int64 `json:"pricePerMinute"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	if err := s.store.SetContactModes(r.Context(), who(r).UserID, in.Calls, in.Chat, in.Price, in.Minute); err != nil {
		writeErr(w, r, err)
		return
	}
	s.me(w, r)
}
func (s *Server) finance(w http.ResponseWriter, r *http.Request) {
	f, err := s.store.Finance(r.Context(), who(r).UserID)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	list, err := s.store.Payouts(r.Context(), who(r).UserID)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	fees, err := s.store.FeeSettings(r.Context(), s.cfg.PlatformFeePercent)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, 200, map[string]any{"finance": f, "payouts": list, "fees": fees})
}
func (s *Server) requestPayout(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Key       string `json:"requestKey"`
		Amount    int64  `json:"amount"`
		Phone     string `json:"phone"`
		Bank      string `json:"bank"`
		Recipient string `json:"recipient"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	if _, err := uuid.Parse(in.Key); err != nil {
		writeErr(w, r, errBadRequest("Некорректный идентификатор заявки"))
		return
	}
	in.Phone = strings.TrimSpace(in.Phone)
	if !regexp.MustCompile(`^\+7[0-9]{10}$`).MatchString(in.Phone) || !bounded(in.Bank, 2, 100) || !bounded(in.Recipient, 3, 150) {
		writeErr(w, r, errBadRequest("Укажите телефон СБП в формате +7XXXXXXXXXX, банк и ФИО получателя"))
		return
	}
	p, err := s.store.RequestPayout(r.Context(), who(r).UserID, in.Key, in.Amount, in.Phone, strings.TrimSpace(in.Bank), strings.TrimSpace(in.Recipient))
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, 201, p)
}
func (s *Server) adminPayouts(w http.ResponseWriter, r *http.Request) {
	list, err := s.store.Payouts(r.Context(), "")
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, 200, list)
}
func (s *Server) adminResolvePayout(w http.ResponseWriter, r *http.Request) {
	id, ok := resourceID(w, r)
	if !ok {
		return
	}
	var in struct {
		Status    string `json:"status"`
		Note      string `json:"note"`
		Reference string `json:"paymentReference"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	if !bounded(in.Note, 0, 2000) || !bounded(in.Reference, 0, 200) {
		writeErr(w, r, errBadRequest("Сократите комментарий или номер перевода"))
		return
	}
	if err := s.store.ResolvePayout(r.Context(), who(r).UserID, id, in.Status, strings.TrimSpace(in.Note), strings.TrimSpace(in.Reference)); err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, 200, map[string]bool{"ok": true})
}
func (s *Server) fees(w http.ResponseWriter, r *http.Request) {
	fees, err := s.store.FeeSettings(r.Context(), s.cfg.PlatformFeePercent)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, 200, fees)
}
func (s *Server) adminSaveFees(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Calls *int64 `json:"calls"`
		Chat  *int64 `json:"chat"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	if in.Calls == nil || in.Chat == nil {
		writeErr(w, r, errBadRequest("Укажите обе комиссии"))
		return
	}
	if err := s.store.SaveFeeSettings(r.Context(), who(r).UserID, *in.Calls, *in.Chat); err != nil {
		writeErr(w, r, err)
		return
	}
	s.fees(w, r)
}
func (s *Server) tickets(w http.ResponseWriter, r *http.Request) {
	owner := who(r).UserID
	if who(r).Role == "admin" {
		owner = ""
	}
	rows, err := s.store.Tickets(r.Context(), owner)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, 200, rows)
}
func (s *Server) ticket(w http.ResponseWriter, r *http.Request) {
	id, ok := resourceID(w, r)
	if !ok {
		return
	}
	owner := who(r).UserID
	if who(r).Role == "admin" {
		owner = ""
	}
	t, m, err := s.store.Ticket(r.Context(), id, owner)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, 200, map[string]any{"ticket": t, "messages": m})
}
func (s *Server) createTicket(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Subject string `json:"subject"`
		Kind    string `json:"kind"`
		Body    string `json:"body"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	if !bounded(in.Subject, 3, 120) || !bounded(in.Body, 3, 6000) {
		writeErr(w, r, errBadRequest("Тема — 3–120 символов, сообщение — 3–6000"))
		return
	}
	if in.Kind != "general" && in.Kind != "billing" && in.Kind != "technical" && in.Kind != "account_deletion" {
		writeErr(w, r, errBadRequest("Выберите тему обращения"))
		return
	}
	id, err := s.store.CreateTicket(r.Context(), who(r).UserID, strings.TrimSpace(in.Subject), in.Kind, strings.TrimSpace(in.Body))
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, 201, map[string]string{"id": id})
}
func (s *Server) replyTicket(w http.ResponseWriter, r *http.Request) {
	id, ok := resourceID(w, r)
	if !ok {
		return
	}
	var in struct {
		Body   string `json:"body"`
		Status string `json:"status"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	isAdmin := who(r).Role == "admin"
	if !bounded(in.Body, 0, 6000) || (strings.TrimSpace(in.Body) == "" && (!isAdmin || in.Status == "")) {
		writeErr(w, r, errBadRequest("Напишите сообщение"))
		return
	}
	if in.Status != "" && (!isAdmin || (in.Status != "closed" && in.Status != "open" && in.Status != "waiting_user")) {
		writeErr(w, r, errBadRequest("Некорректный статус"))
		return
	}
	owner := who(r).UserID
	if isAdmin {
		owner = ""
	}
	if err := s.store.ReplyTicket(r.Context(), id, who(r).UserID, owner, strings.TrimSpace(in.Body), in.Status); err != nil {
		writeErr(w, r, err)
		return
	}
	if isAdmin {
		t, _, err := s.store.Ticket(r.Context(), id, "")
		if err == nil {
			s.hub.Send(t.UserID, realtime.Event{Type: "support.reply", Data: map[string]string{"id": id}})
			s.notify(t.UserID, "Ответ поддержки", "Откройте обращение в Фениксе", "support.reply", id)
		}
	}
	s.ticket(w, r)
}
func (s *Server) chats(w http.ResponseWriter, r *http.Request) {
	rows, err := s.store.Chats(r.Context(), who(r).UserID)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, 200, rows)
}
func (s *Server) createChat(w http.ResponseWriter, r *http.Request) {
	var in struct {
		OperatorID string `json:"operatorId"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	if _, err := uuid.Parse(in.OperatorID); err != nil {
		writeErr(w, r, errBadRequest("Выберите специалиста"))
		return
	}
	c, err := s.store.CreateChat(r.Context(), who(r).UserID, in.OperatorID, s.cfg.PlatformFeePercent)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, 201, c)
}
func (s *Server) chat(w http.ResponseWriter, r *http.Request) {
	id, ok := resourceID(w, r)
	if !ok {
		return
	}
	c, err := s.store.Chat(r.Context(), id, who(r).UserID)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, 200, c)
}
func (s *Server) chatMessages(w http.ResponseWriter, r *http.Request) {
	id, ok := resourceID(w, r)
	if !ok {
		return
	}
	after, _ := strconv.ParseInt(r.URL.Query().Get("after"), 10, 64)
	before, _ := strconv.ParseInt(r.URL.Query().Get("before"), 10, 64)
	if after < 0 || before < 0 {
		writeErr(w, r, errBadRequest("Некорректная страница"))
		return
	}
	messages, err := s.store.ChatMessages(r.Context(), id, who(r).UserID, after, before)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, 200, messages)
}
func (s *Server) quoteChat(w http.ResponseWriter, r *http.Request) {
	id, ok := resourceID(w, r)
	if !ok {
		return
	}
	var in struct {
		Text string `json:"text"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	c, err := s.store.Chat(r.Context(), id, who(r).UserID)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	_, chars, units, err := store.ChatText(in.Text)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	cost := int64(0)
	if who(r).UserID == c.ClientID {
		cost = c.PricePerMessage * int64(units)
	}
	writeJSON(w, 200, map[string]any{"characters": chars, "units": units, "cost": cost})
}
func (s *Server) sendChat(w http.ResponseWriter, r *http.Request) {
	id, ok := resourceID(w, r)
	if !ok {
		return
	}
	var in struct {
		Key  string `json:"requestKey"`
		Text string `json:"text"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	if _, err := uuid.Parse(in.Key); err != nil {
		writeErr(w, r, errBadRequest("Некорректный идентификатор сообщения"))
		return
	}
	m, c, err := s.store.SendChatMessage(r.Context(), id, who(r).UserID, in.Key, in.Text)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	if m.Created {
		peer := c.OperatorID
		if peer == who(r).UserID {
			peer = c.ClientID
		}
		s.hub.Send(peer, realtime.Event{Type: "chat.message", Data: map[string]any{"chatId": id, "message": m}})
		s.hub.Send(who(r).UserID, realtime.Event{Type: "chat.sent", Data: map[string]any{"chatId": id, "message": m}})
		if m.Cost > 0 {
			s.sendUpdatedBalance(r, c.ClientID)
		}
		s.notify(peer, "Новое сообщение", "Откройте переписку в Фениксе", "chat.message", id)
	}
	writeJSON(w, 201, map[string]any{"message": m, "chat": c})
}
func (s *Server) readChat(w http.ResponseWriter, r *http.Request) {
	id, ok := resourceID(w, r)
	if !ok {
		return
	}
	var in struct {
		Sequence int64 `json:"sequence"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	if in.Sequence < 0 {
		writeErr(w, r, errBadRequest("Некорректное сообщение"))
		return
	}
	if _, err := s.store.Chat(r.Context(), id, who(r).UserID); err != nil {
		writeErr(w, r, err)
		return
	}
	if err := s.store.ReadChat(r.Context(), id, who(r).UserID, in.Sequence); err != nil {
		writeErr(w, r, err)
		return
	}
	w.WriteHeader(204)
}
func (s *Server) closeChat(w http.ResponseWriter, r *http.Request) {
	id, ok := resourceID(w, r)
	if !ok {
		return
	}
	c, err := s.store.CloseChat(r.Context(), id, who(r).UserID)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	s.hub.Send(c.ClientID, realtime.Event{Type: "chat.closed", Data: c})
	s.hub.Send(c.OperatorID, realtime.Event{Type: "chat.closed", Data: c})
	writeJSON(w, 200, c)
}

func (s *Server) adminChatBilling(w http.ResponseWriter, r *http.Request) {
	id, ok := resourceID(w, r)
	if !ok {
		return
	}
	c, m, err := s.store.ChatBilling(r.Context(), id)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, 200, map[string]any{"chat": c, "messages": m})
}
func (s *Server) adminRefundChat(w http.ResponseWriter, r *http.Request) {
	id, ok := resourceID(w, r)
	if !ok {
		return
	}
	var in struct {
		Reason string `json:"reason"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	if !bounded(in.Reason, 3, 2000) {
		writeErr(w, r, errBadRequest("Укажите причину возврата"))
		return
	}
	user, err := s.store.RefundChatMessage(r.Context(), who(r).UserID, id, strings.TrimSpace(in.Reason))
	if err != nil {
		writeErr(w, r, err)
		return
	}
	u, err := s.store.UserByID(r.Context(), user)
	if err == nil {
		s.hub.Send(user, realtime.Event{Type: "balance.updated", Data: map[string]any{"balance": u.Balance}})
	}
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (s *Server) adminDeleteRequestedAccount(w http.ResponseWriter, r *http.Request) {
	id, ok := resourceID(w, r)
	if !ok {
		return
	}
	var in struct {
		Confirm bool `json:"confirm"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	if !in.Confirm {
		writeErr(w, r, errBadRequest("Подтвердите обработку запроса владельца"))
		return
	}
	user, files, avatar, err := s.store.AnonymizeRequestedAccount(r.Context(), who(r).UserID, id)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	for _, name := range files {
		_ = os.Remove(filepath.Join(s.privateDocumentDir(), filepath.Base(name)))
	}
	if strings.HasPrefix(avatar, "/uploads/") {
		_ = os.Remove(filepath.Join(s.cfg.UploadDir, filepath.Base(avatar)))
	}
	s.hub.Disconnect(user)
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (s *Server) deleteVerificationDocument(w http.ResponseWriter, r *http.Request) {
	id, ok := resourceID(w, r)
	if !ok {
		return
	}
	storage, err := s.store.RemoveVerificationDocument(r.Context(), who(r).UserID, id)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	_ = os.Remove(filepath.Join(s.privateDocumentDir(), filepath.Base(storage)))
	s.verification(w, r)
}

func (s *Server) sendUpdatedBalance(request *http.Request, clientID string) {
	user, _ := s.store.UserByID(request.Context(), clientID)
	if user != nil {
		s.hub.Send(clientID, realtime.Event{Type: "balance.updated", Data: map[string]any{"balance": user.Balance}})
	}
}
