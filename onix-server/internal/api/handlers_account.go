package api

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"log/slog"
	"net/http"
	"net/url"
	"onix/server/internal/auth"
	"strings"
	"time"
	"unicode/utf8"
)

func tokenHash(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}
func passwordValid(password string) bool {
	return utf8.RuneCountInString(password) >= 8 && len(password) <= 72
}
func (s *Server) requestReset(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email string `json:"email"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	in.Email = normalizeEmail(in.Email)
	if !validEmail(in.Email) {
		writeErr(w, r, errBadRequest("Проверьте почту"))
		return
	}
	if !s.mailer.Enabled() {
		writeErr(w, r, &apiError{503, "mail_unavailable", "Отправка писем пока не подключена. Восстановление по почте станет доступно после настройки почтового сервиса."})
		return
	}
	bytes := make([]byte, 32)
	if _, err := rand.Read(bytes); err != nil {
		writeErr(w, r, err)
		return
	}
	token := hex.EncodeToString(bytes)
	created, err := s.store.CreatePasswordReset(r.Context(), in.Email, tokenHash(token))
	if err != nil {
		writeErr(w, r, err)
		return
	}
	if created {
		go func() {
			link := strings.TrimRight(s.cfg.PublicBaseURL, "/") + "/app/reset-password#token=" + url.QueryEscape(token)
			if err := s.mailer.SendReset(in.Email, link); err != nil {
				slog.Error("password reset email could not be sent")
			}
		}()
	}
	writeJSON(w, 202, map[string]string{"message": "Если аккаунт с такой почтой существует, письмо для восстановления будет отправлено. Проверьте также папку «Спам»."})
}
func (s *Server) revokeUserConnections(id string) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	ids, _ := s.store.LiveCallIDs(ctx, id)
	for _, callID := range ids {
		_, _ = s.calls.End(ctx, id, callID)
	}
	s.hub.Disconnect(id)
}
func (s *Server) resetPassword(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Token    string `json:"token"`
		Password string `json:"password"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	if len(in.Token) != 64 || !passwordValid(in.Password) {
		writeErr(w, r, errBadRequest("Проверьте ссылку и новый пароль: минимум 8 символов, не более 72 байт"))
		return
	}
	hash, err := auth.HashPassword(in.Password)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	id, err := s.store.ResetPassword(r.Context(), tokenHash(in.Token), hash)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	s.revokeUserConnections(id)
	w.WriteHeader(204)
}
func (s *Server) changePassword(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Old string `json:"currentPassword"`
		New string `json:"newPassword"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	if !passwordValid(in.New) {
		writeErr(w, r, errBadRequest("Новый пароль — минимум 8 символов, не более 72 байт"))
		return
	}
	u, err := s.store.UserByID(r.Context(), who(r).UserID)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	_, current, err := s.store.Credentials(r.Context(), u.Email)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	if !auth.CheckPassword(current, in.Old) {
		writeErr(w, r, errBadRequest("Текущий пароль неверен"))
		return
	}
	hash, err := auth.HashPassword(in.New)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	if err = s.store.ChangePassword(r.Context(), u.ID, current, hash); err != nil {
		writeErr(w, r, err)
		return
	}
	s.revokeUserConnections(u.ID)
	u, err = s.store.UserByID(r.Context(), u.ID)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	s.respondWithToken(w, r, 200, u)
}
func (s *Server) revokeSessions(w http.ResponseWriter, r *http.Request) {
	if err := s.store.RevokeSessions(r.Context(), who(r).UserID); err != nil {
		writeErr(w, r, err)
		return
	}
	s.revokeUserConnections(who(r).UserID)
	w.WriteHeader(204)
}
