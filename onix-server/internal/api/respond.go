package api

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"onix/server/internal/calls"
	"onix/server/internal/store"
)

type apiError struct {
	Status  int
	Code    string
	Message string // user-facing, Russian
}

func (e *apiError) Error() string { return e.Code }

func errBadRequest(msg string) *apiError {
	return &apiError{http.StatusBadRequest, "bad_request", msg}
}

var (
	errUnauthorized = &apiError{http.StatusUnauthorized, "unauthorized", "Нужно войти в аккаунт"}
	errForbidden    = &apiError{http.StatusForbidden, "forbidden", "Недостаточно прав"}
	errNotFound     = &apiError{http.StatusNotFound, "not_found", "Не найдено"}
	errBlocked      = &apiError{http.StatusForbidden, "blocked", "Аккаунт заблокирован. Напишите в поддержку."}
)

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(v); err != nil {
		slog.Error("write response", "err", err)
	}
}

// writeErr maps domain errors to HTTP responses; unknown errors become 500
// without leaking details.
func writeErr(w http.ResponseWriter, r *http.Request, err error) {
	var ae *apiError
	switch {
	case errors.As(err, &ae):
	case errors.Is(err, store.ErrWorkflow):
		ae = &apiError{http.StatusConflict, "workflow", strings.TrimPrefix(err.Error(), "workflow: ")}
	case errors.Is(err, store.ErrDenied):
		ae = errForbidden
	case errors.Is(err, store.ErrNotFound):
		ae = errNotFound
	case errors.Is(err, store.ErrEmailTaken):
		ae = &apiError{http.StatusConflict, "email_taken", "Аккаунт с такой почтой уже существует"}
	case errors.Is(err, store.ErrBusy):
		ae = &apiError{http.StatusConflict, "busy", "Специалист сейчас на другом звонке, или у вас уже идёт звонок"}
	case errors.Is(err, store.ErrInsufficientFunds):
		ae = &apiError{http.StatusPaymentRequired, "insufficient_funds", "Недостаточно средств для звонка. Пополните баланс."}
	case errors.Is(err, store.ErrConflict):
		ae = &apiError{http.StatusConflict, "offline", "Специалист сейчас не в сети"}
	case errors.Is(err, store.ErrAlreadyReviewed):
		ae = &apiError{http.StatusConflict, "already_reviewed", "Вы уже оставили отзыв об этом звонке"}
	case errors.Is(err, calls.ErrForbidden):
		ae = errForbidden
	case errors.Is(err, calls.ErrBadState):
		ae = &apiError{http.StatusConflict, "bad_state", "Звонок уже завершён или ещё не начался"}
	default:
		slog.Error("request failed", "method", r.Method, "path", r.URL.Path, "err", err)
		ae = &apiError{http.StatusInternalServerError, "internal", "Что-то пошло не так. Попробуйте ещё раз."}
	}
	writeJSON(w, ae.Status, map[string]any{"error": map[string]string{"code": ae.Code, "message": ae.Message}})
}

// decode reads a JSON body (max 1 MB) and rejects unknown fields.
func decode(r *http.Request, dst any) error {
	dec := json.NewDecoder(http.MaxBytesReader(nil, r.Body, 1<<20))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return errBadRequest("Некорректный запрос")
	}
	return nil
}
