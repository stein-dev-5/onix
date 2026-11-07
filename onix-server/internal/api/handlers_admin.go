package api

import (
	"errors"
	"log/slog"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"onix/server/internal/model"
	"onix/server/internal/store"
)

// All handlers here sit behind requireRole("admin"). Every mutating action is audited.

func (s *Server) adminStats(w http.ResponseWriter, r *http.Request) {
	st, err := s.store.Stats(r.Context())
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, st)
}

func paging(r *http.Request) (limit, offset int) {
	limit, _ = strconv.Atoi(r.URL.Query().Get("limit"))
	offset, _ = strconv.Atoi(r.URL.Query().Get("offset"))
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	return limit, max(offset, 0)
}

type page[T any] struct {
	Items []T `json:"items"`
	Total int `json:"total"`
}

func (s *Server) adminUsers(w http.ResponseWriter, r *http.Request) {
	limit, offset := paging(r)
	q := r.URL.Query()
	users, total, err := s.store.AdminUsers(r.Context(), store.UserFilter{
		Query: strings.TrimSpace(q.Get("q")), Role: q.Get("role"), Blocked: q.Get("blocked") == "true",
		Limit: limit, Offset: offset,
	})
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, page[model.User]{Items: users, Total: total})
}

func (s *Server) adminUser(w http.ResponseWriter, r *http.Request) {
	id, ok := uuidParam(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	user, err := s.store.UserByID(ctx, id)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	calls, _, err := s.store.AdminCalls(ctx, store.CallFilter{UserID: id, Limit: 30})
	if err != nil {
		writeErr(w, r, err)
		return
	}
	txs, err := s.store.Transactions(ctx, id, 50)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	audit, err := s.store.AuditLog(ctx, id, 50)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"user": user, "calls": calls, "transactions": txs, "audit": audit, "connected": s.hub.Online(id),
	})
}

func (s *Server) adminBlock(block bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id, ok := uuidParam(w, r)
		if !ok {
			return
		}
		var in struct {
			Reason string `json:"reason"`
		}
		if block {
			if err := decode(r, &in); err != nil {
				writeErr(w, r, err)
				return
			}
			in.Reason = strings.TrimSpace(in.Reason)
			if in.Reason == "" || utf8.RuneCountInString(in.Reason) > 500 {
				writeErr(w, r, errBadRequest("Укажите причину блокировки (до 500 символов)"))
				return
			}
		}
		ctx := r.Context()
		target, err := s.store.UserByID(ctx, id)
		if err != nil {
			writeErr(w, r, err)
			return
		}
		if target.Role == model.RoleAdmin {
			writeErr(w, r, errBadRequest("Администраторов нельзя блокировать из панели"))
			return
		}
		if err := s.store.SetBlocked(ctx, id, in.Reason, block); err != nil {
			writeErr(w, r, err)
			return
		}
		if block {
			// Stop anything in progress and cut live sockets.
			live, _ := s.store.LiveCallIDs(ctx, id)
			for _, callID := range live {
				_, _ = s.calls.AdminEnd(ctx, who(r).UserID, callID, "user blocked")
			}
			s.hub.Disconnect(id)
		}
		action := "user.unblock"
		if block {
			action = "user.block"
		}
		s.audit(r, action, id, map[string]any{"reason": in.Reason})
		s.adminUser(w, r)
	}
}

func (s *Server) adminAdjustBalance(w http.ResponseWriter, r *http.Request) {
	id, ok := uuidParam(w, r)
	if !ok {
		return
	}
	var in struct {
		Amount  int64  `json:"amount"`
		Comment string `json:"comment"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	in.Comment = strings.TrimSpace(in.Comment)
	if in.Amount == 0 || in.Amount > 10_000_000 || in.Amount < -10_000_000 || in.Comment == "" {
		writeErr(w, r, errBadRequest("Сумма от −100 000 до 100 000 ₽ и обязательный комментарий"))
		return
	}
	balance, err := s.store.AdjustBalance(r.Context(), id, in.Amount, "Корректировка: "+in.Comment)
	if errors.Is(err, store.ErrNegativeBalance) {
		writeErr(w, r, errBadRequest("Баланс не может стать отрицательным"))
		return
	}
	if err != nil {
		writeErr(w, r, err)
		return
	}
	s.audit(r, "user.balance_adjust", id, map[string]any{"amount": in.Amount, "comment": in.Comment})
	writeJSON(w, http.StatusOK, map[string]int64{"balance": balance})
}

func (s *Server) adminTakeOffline(w http.ResponseWriter, r *http.Request) {
	id, ok := uuidParam(w, r)
	if !ok {
		return
	}
	changed, err := s.store.TakeOffline(r.Context(), id)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	if changed {
		s.audit(r, "operator.force_offline", id, nil)
	}
	writeJSON(w, http.StatusOK, map[string]bool{"changed": changed})
}

func (s *Server) adminCalls(w http.ResponseWriter, r *http.Request) {
	limit, offset := paging(r)
	q := r.URL.Query()
	calls, total, err := s.store.AdminCalls(r.Context(), store.CallFilter{
		Status: q.Get("status"), UserID: q.Get("userId"), Limit: limit, Offset: offset,
	})
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, page[model.Call]{Items: calls, Total: total})
}

func (s *Server) adminCall(w http.ResponseWriter, r *http.Request) {
	id, ok := uuidParam(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	call, err := s.store.CallByID(ctx, id)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	events, err := s.store.CallEvents(ctx, id)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	reports, err := s.store.ReportsForCall(ctx, id)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"call": call, "events": events, "reports": reports})
}

func (s *Server) adminEndCall(w http.ResponseWriter, r *http.Request) {
	id, ok := uuidParam(w, r)
	if !ok {
		return
	}
	var in struct {
		Note string `json:"note"`
	}
	_ = decode(r, &in)
	call, err := s.calls.AdminEnd(r.Context(), who(r).UserID, id, in.Note)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	s.audit(r, "call.force_end", id, map[string]any{"note": in.Note})
	writeJSON(w, http.StatusOK, call)
}

func (s *Server) adminRefundCall(w http.ResponseWriter, r *http.Request) {
	id, ok := uuidParam(w, r)
	if !ok {
		return
	}
	var in struct {
		Amount  int64  `json:"amount"`
		Comment string `json:"comment"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	err := s.store.RefundCall(r.Context(), id, in.Amount, "Возврат за звонок")
	if errors.Is(err, store.ErrRefundTooLarge) {
		writeErr(w, r, errBadRequest("Возврат больше, чем было оплачено за звонок"))
		return
	}
	if err != nil {
		writeErr(w, r, err)
		return
	}
	s.store.AddCallEvent(r.Context(), id, "admin", "refund", map[string]any{"amount": in.Amount, "comment": in.Comment})
	s.audit(r, "call.refund", id, map[string]any{"amount": in.Amount, "comment": in.Comment})
	s.adminCall(w, r)
}

func (s *Server) adminReports(w http.ResponseWriter, r *http.Request) {
	status := r.URL.Query().Get("status")
	if status != "" && status != "open" && status != "resolved" && status != "rejected" {
		writeErr(w, r, errBadRequest("Некорректный статус"))
		return
	}
	list, err := s.store.Reports(r.Context(), status, 200)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, list)
}

func (s *Server) adminResolveReport(w http.ResponseWriter, r *http.Request) {
	id, ok := uuidParam(w, r)
	if !ok {
		return
	}
	var in struct {
		Status        string `json:"status"`
		Resolution    string `json:"resolution"`
		Refund        int64  `json:"refund"`
		BlockReported bool   `json:"blockReported"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	in.Resolution = strings.TrimSpace(in.Resolution)
	if (in.Status != "resolved" && in.Status != "rejected") || in.Resolution == "" || in.Refund < 0 {
		writeErr(w, r, errBadRequest("Выберите решение и опишите его"))
		return
	}
	if in.Status == "rejected" && (in.Refund > 0 || in.BlockReported) {
		writeErr(w, r, errBadRequest("При отклонении жалобы нельзя делать возврат или блокировку"))
		return
	}
	ctx := r.Context()
	rep, err := s.store.ResolveReport(ctx, who(r).UserID, id, in.Status, in.Resolution, in.Refund)
	switch {
	case errors.Is(err, store.ErrRefundTooLarge):
		writeErr(w, r, errBadRequest("Возврат больше, чем было оплачено за звонок"))
		return
	case errors.Is(err, store.ErrConflict):
		writeErr(w, r, &apiError{http.StatusConflict, "already_resolved", "Жалоба уже рассмотрена"})
		return
	case err != nil:
		writeErr(w, r, err)
		return
	}
	if in.Refund > 0 {
		s.store.AddCallEvent(ctx, rep.CallID, "admin", "refund", map[string]any{"amount": in.Refund, "reportId": id})
	}
	if in.BlockReported {
		reason := "По жалобе: " + in.Resolution
		if err := s.store.SetBlocked(ctx, rep.ReportedID, reason, true); err == nil {
			s.hub.Disconnect(rep.ReportedID)
			s.audit(r, "user.block", rep.ReportedID, map[string]any{"reason": reason, "reportId": id})
		}
	}
	s.audit(r, "report."+in.Status, id, map[string]any{"refund": in.Refund, "resolution": in.Resolution, "blockReported": in.BlockReported})
	writeJSON(w, http.StatusOK, rep)
}

func (s *Server) adminAudit(w http.ResponseWriter, r *http.Request) {
	list, err := s.store.AuditLog(r.Context(), "", 200)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, list)
}

var lessonIDPattern = regexp.MustCompile(`^[a-z0-9-]{2,40}$`)

func (s *Server) adminCreateLesson(w http.ResponseWriter, r *http.Request) {
	var in model.Lesson
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	if in.ID == "" {
		in.ID = "l-" + uuid.NewString()[:8]
	}
	switch {
	case !lessonIDPattern.MatchString(in.ID):
		writeErr(w, r, errBadRequest("ID: латиница, цифры и дефис"))
		return
	case strings.TrimSpace(in.Title) == "", strings.TrimSpace(in.Author) == "", !model.Categories[in.Category]:
		writeErr(w, r, errBadRequest("Заполните название, автора и категорию"))
		return
	case in.DurationMin <= 0 || in.DurationMin > 600:
		writeErr(w, r, errBadRequest("Длительность — от 1 до 600 минут"))
		return
	case !strings.HasPrefix(in.VideoURL, "https://"):
		writeErr(w, r, errBadRequest("Ссылка на видео должна начинаться с https://"))
		return
	}
	if in.Cover[0] == "" || in.Cover[1] == "" {
		in.Cover = [2]string{"#6D4BFF", "#1FB6E0"}
	}
	if err := s.store.CreateLesson(r.Context(), in); err != nil {
		if strings.Contains(err.Error(), "duplicate") {
			writeErr(w, r, &apiError{http.StatusConflict, "duplicate", "Урок с таким ID уже есть"})
			return
		}
		writeErr(w, r, err)
		return
	}
	s.audit(r, "lesson.create", "", map[string]any{"lessonId": in.ID, "title": in.Title})
	writeJSON(w, http.StatusCreated, in)
}

func (s *Server) adminDeleteLesson(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if err := s.store.DeleteLesson(r.Context(), id); err != nil {
		writeErr(w, r, err)
		return
	}
	s.audit(r, "lesson.delete", "", map[string]any{"lessonId": id})
	w.WriteHeader(http.StatusNoContent)
}

// ─── Participant endpoints: reports and diagnostics ─────────────────────────

func (s *Server) reportCall(w http.ResponseWriter, r *http.Request) {
	id, ok := callID(w, r)
	if !ok {
		return
	}
	var in struct {
		Reason  string `json:"reason"`
		Comment string `json:"comment"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	in.Comment = strings.TrimSpace(in.Comment)
	if !model.ReportReasons[in.Reason] || utf8.RuneCountInString(in.Comment) > 2000 {
		writeErr(w, r, errBadRequest("Выберите причину; комментарий — до 2000 символов"))
		return
	}
	if in.Reason == "other" && in.Comment == "" {
		writeErr(w, r, errBadRequest("Опишите, что случилось"))
		return
	}
	reportID, err := s.store.CreateReport(r.Context(), who(r).UserID, id, in.Reason, in.Comment)
	switch {
	case errors.Is(err, store.ErrAlreadyReported):
		writeErr(w, r, &apiError{http.StatusConflict, "already_reported", "Вы уже отправили жалобу на этот звонок"})
		return
	case errors.Is(err, store.ErrConflict):
		writeErr(w, r, &apiError{http.StatusConflict, "call_live", "Пожаловаться можно после завершения звонка"})
		return
	case err != nil:
		writeErr(w, r, err)
		return
	}
	s.store.AddCallEvent(r.Context(), id, who(r).Role, "report_filed", map[string]any{"reportId": reportID, "reason": in.Reason})
	writeJSON(w, http.StatusCreated, map[string]string{"id": reportID})
}

var clientEventTypes = map[string]bool{
	"media_joining": true, "media_joined": true, "media_error": true, "permission_denied": true,
	"remote_joined": true, "remote_left": true, "app_background": true, "app_foreground": true,
	"network_lost": true, "network_restored": true, "screen_opened": true, "screen_closed": true,
}

func (s *Server) callClientEvent(w http.ResponseWriter, r *http.Request) {
	id, ok := callID(w, r)
	if !ok {
		return
	}
	var in struct {
		Type    string         `json:"type"`
		Details map[string]any `json:"details"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	if !clientEventTypes[in.Type] || len(in.Details) > 10 {
		writeErr(w, r, errBadRequest("Неизвестное событие"))
		return
	}
	if err := s.calls.AddClientEvent(r.Context(), who(r).UserID, id, in.Type, in.Details); err != nil {
		writeErr(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ─── helpers ─────────────────────────────────────────────────────────────────

func (s *Server) audit(r *http.Request, action, targetID string, details map[string]any) {
	if err := s.store.Audit(r.Context(), who(r).UserID, action, targetID, details); err != nil {
		slog.Error("audit", "action", action, "err", err)
	}
}

func uuidParam(w http.ResponseWriter, r *http.Request) (string, bool) {
	id := chi.URLParam(r, "id")
	if uuid.Validate(id) != nil {
		writeErr(w, r, errNotFound)
		return "", false
	}
	return id, true
}
