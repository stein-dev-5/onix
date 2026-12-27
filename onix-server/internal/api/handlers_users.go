package api

import (
	"errors"
	"net/http"
	"net/mail"
	"os"
	"path/filepath"
	"strings"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"onix/server/internal/auth"
	"onix/server/internal/model"
	"onix/server/internal/store"
)

type authResponse struct {
	Token string      `json:"token"`
	User  *model.User `json:"user"`
}

func (s *Server) register(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Role     string `json:"role"`
		Name     string `json:"name"`
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	in.Name = strings.TrimSpace(in.Name)
	in.Email = normalizeEmail(in.Email)
	switch {
	case in.Role != model.RoleClient && in.Role != model.RoleOperator:
		writeErr(w, r, errBadRequest("Выберите тип аккаунта"))
		return
	case utf8.RuneCountInString(in.Name) < 2 || utf8.RuneCountInString(in.Name) > 80:
		writeErr(w, r, errBadRequest("Укажите имя"))
		return
	case !validEmail(in.Email):
		writeErr(w, r, errBadRequest("Проверьте почту"))
		return
	case utf8.RuneCountInString(in.Password) < 6 || len(in.Password) > 72:
		writeErr(w, r, errBadRequest("Пароль должен содержать минимум 6 символов и занимать не более 72 байт"))
		return
	}

	hash, err := auth.HashPassword(in.Password)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	user, err := s.store.CreateUser(r.Context(), store.NewUser{Role: in.Role, Email: in.Email, PasswordHash: hash, Name: in.Name})
	if err != nil {
		writeErr(w, r, err)
		return
	}
	s.respondWithToken(w, r, http.StatusCreated, user)
}

func (s *Server) login(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	id, hash, err := s.store.Credentials(r.Context(), normalizeEmail(in.Email))
	if err != nil && !errors.Is(err, store.ErrNotFound) {
		writeErr(w, r, err)
		return
	}
	if !auth.CheckPassword(hash, in.Password) {
		writeErr(w, r, &apiError{http.StatusUnauthorized, "invalid_credentials", "Неверная почта или пароль"})
		return
	}
	user, err := s.store.UserByID(r.Context(), id)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	if user.BlockedAt != nil {
		writeErr(w, r, errBlocked)
		return
	}
	s.respondWithToken(w, r, http.StatusOK, user)
}

func (s *Server) respondWithToken(w http.ResponseWriter, r *http.Request, status int, user *model.User) {
	token, err := s.issuer.Issue(user.ID, user.Role, user.AuthVersion)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, status, authResponse{Token: token, User: user})
}

func (s *Server) me(w http.ResponseWriter, r *http.Request) {
	user, err := s.store.UserByID(r.Context(), who(r).UserID)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, user)
}

func (s *Server) updateMe(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name            *string `json:"name"`
		Age             *int    `json:"age"`
		Gender          *string `json:"gender"`
		About           *string `json:"about"`
		Category        *string `json:"category"`
		Education       *string `json:"education"`
		ExperienceYears *int    `json:"experienceYears"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	p := store.ProfilePatch{Age: in.Age, Gender: in.Gender}

	if in.Name != nil {
		n := strings.TrimSpace(*in.Name)
		if l := utf8.RuneCountInString(n); l < 2 || l > 80 {
			writeErr(w, r, errBadRequest("Имя — от 2 до 80 символов"))
			return
		}
		p.Name = &n
	}

	if in.Age != nil && *in.Age != 0 && (*in.Age < 16 || *in.Age > 110) {
		writeErr(w, r, errBadRequest("Укажите возраст от 16 до 110 лет"))
		return
	}
	if in.Gender != nil && *in.Gender != "" && !model.Genders[*in.Gender] {
		writeErr(w, r, errBadRequest("Некорректный пол"))
		return
	}
	if in.About != nil {
		a := strings.TrimSpace(*in.About)
		if utf8.RuneCountInString(a) > 600 {
			writeErr(w, r, errBadRequest("«О себе» — не больше 600 символов"))
			return
		}
		p.About = &a
	}

	opFields := in.Category != nil || in.Education != nil || in.ExperienceYears != nil
	if opFields && who(r).Role != model.RoleOperator {
		writeErr(w, r, errBadRequest("Эти поля есть только у специалистов"))
		return
	}
	if in.Category != nil && !model.Categories[*in.Category] {
		writeErr(w, r, errBadRequest("Некорректная специализация"))
		return
	}
	p.Category = in.Category
	if in.Education != nil {
		e := strings.TrimSpace(*in.Education)
		if utf8.RuneCountInString(e) > 200 {
			writeErr(w, r, errBadRequest("Образование — не больше 200 символов"))
			return
		}
		p.Education = &e
	}
	if in.ExperienceYears != nil && (*in.ExperienceYears < 0 || *in.ExperienceYears > 80) {
		writeErr(w, r, errBadRequest("Проверьте стаж"))
		return
	}
	p.ExperienceYears = in.ExperienceYears

	user, err := s.store.UpdateProfile(r.Context(), who(r).UserID, p)
	if err != nil {
		writeErr(w, r, err)
		return
	}

	if user.OperatorProfile != nil && user.Online && !user.ProfileComplete() {
		if err := s.store.SetOnline(r.Context(), user.ID, false); err == nil {
			user.Online = false
		}
	}
	writeJSON(w, http.StatusOK, user)
}

var avatarTypes = map[string]string{"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}

func (s *Server) uploadAvatar(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, (5<<20)+(64<<10))
	file, header, err := r.FormFile("file")
	if err != nil || header.Size > 5<<20 {
		if file != nil {
			file.Close()
		}
		writeErr(w, r, errBadRequest("Файл не получен или больше 5 МБ"))
		return
	}
	defer file.Close()

	head := make([]byte, 512)
	n, _ := file.Read(head)
	ext, ok := avatarTypes[http.DetectContentType(head[:n])]
	if !ok {
		writeErr(w, r, errBadRequest("Поддерживаются JPEG, PNG и WebP"))
		return
	}
	if _, err := file.Seek(0, 0); err != nil {
		writeErr(w, r, err)
		return
	}

	dir := filepath.Join(s.cfg.UploadDir, "avatars")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		writeErr(w, r, err)
		return
	}
	name := uuid.NewString() + ext
	dst, err := os.Create(filepath.Join(dir, name))
	if err != nil {
		writeErr(w, r, err)
		return
	}
	if _, err := dst.ReadFrom(file); err != nil {
		dst.Close()
		writeErr(w, r, err)
		return
	}
	if err := dst.Close(); err != nil {
		writeErr(w, r, err)
		return
	}

	url := s.cfg.PublicBaseURL + "/uploads/avatars/" + name
	user, err := s.store.UpdateProfile(r.Context(), who(r).UserID, store.ProfilePatch{AvatarURL: &url})
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, user)
}

func (s *Server) registerDevice(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Token       string `json:"token"`
		Platform    string `json:"platform"`
		NativeCalls bool   `json:"nativeCalls"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	if in.Token == "" || len(in.Token) > 4096 || (in.Platform != "android" && in.Platform != "ios") {
		writeErr(w, r, errBadRequest("Некорректный токен устройства"))
		return
	}
	if err := s.store.SaveDevice(r.Context(), who(r).UserID, in.Token, in.Platform, in.NativeCalls && in.Platform == "android"); err != nil {
		writeErr(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) setOnline(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Online bool `json:"online"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	user, err := s.store.UserByID(r.Context(), who(r).UserID)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	if in.Online && user.VerificationStatus != "approved" {
		message := "Заполните и отправьте анкету в разделе «Моя практика»"
		if user.VerificationStatus == "pending" {
			message = "Дождитесь проверки анкеты администратором"
		}
		writeErr(w, r, errBadRequest(message))
		return
	}
	if in.Online && !user.ProfileComplete() {
		writeErr(w, r, &apiError{http.StatusConflict, "profile_incomplete",
			"Заполните анкету: возраст, пол и информацию о себе"})
		return
	}
	if err := s.store.SetOnline(r.Context(), user.ID, in.Online); err != nil {
		writeErr(w, r, err)
		return
	}
	if in.Online {
		_ = s.store.ResetMissed(r.Context(), user.ID)
		s.presence.Watch(user.ID)
	}
	user.Online = in.Online
	writeJSON(w, http.StatusOK, user)
}

func (s *Server) setPrice(w http.ResponseWriter, r *http.Request) {
	var in struct {
		PricePerMinute int64 `json:"pricePerMinute"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	if in.PricePerMinute < 100 || in.PricePerMinute > 1_000_000 {
		writeErr(w, r, errBadRequest("Цена — от 1 до 10 000 ₽ в минуту"))
		return
	}
	if err := s.store.SetPrice(r.Context(), who(r).UserID, in.PricePerMinute); err != nil {
		writeErr(w, r, err)
		return
	}
	s.me(w, r)
}

func (s *Server) listOperators(w http.ResponseWriter, r *http.Request) {
	category := r.URL.Query().Get("category")
	if category != "" && !model.Categories[category] {
		writeErr(w, r, errBadRequest("Некорректная категория"))
		return
	}
	f := store.OperatorFilter{Query: strings.TrimSpace(r.URL.Query().Get("q")), Category: category, OnlineOnly: r.URL.Query().Get("online") == "true"}
	if r.URL.Query().Get("favorites") == "true" {
		f.FavoritesOf = who(r).UserID
	}
	ops, err := s.store.ListOperators(r.Context(), f)
	if err == nil {
		err = s.store.Decorate(r.Context(), who(r).UserID, ops)
	}
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, ops)
}

func (s *Server) getOperator(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if uuid.Validate(id) != nil {
		writeErr(w, r, errNotFound)
		return
	}
	user, err := s.store.UserByID(r.Context(), id)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	if user.Role != model.RoleOperator || user.BlockedAt != nil || (user.VerificationStatus != "approved" && who(r).UserID != user.ID && who(r).Role != "admin") {
		writeErr(w, r, errNotFound)
		return
	}
	pub := []model.User{user.Public()}
	if err := s.store.Decorate(r.Context(), who(r).UserID, pub); err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, pub[0])
}

func (s *Server) listLessons(w http.ResponseWriter, r *http.Request) {
	lessons, err := s.store.Lessons(r.Context())
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, lessons)
}

func (s *Server) websocket(w http.ResponseWriter, r *http.Request) {
	token := r.URL.Query().Get("token")
	if t, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer "); ok {
		token = t
	}
	claims, err := s.issuer.Verify(token)
	if err != nil {
		writeErr(w, r, errUnauthorized)
		return
	}
	if blocked, err := s.store.IsBlocked(r.Context(), claims.Subject); err != nil || blocked {
		writeErr(w, r, errBlocked)
		return
	}
	if ok, err := s.store.ValidAuthVersion(r.Context(), claims.Subject, claims.Version); err != nil || !ok {
		writeErr(w, r, errUnauthorized)
		return
	}
	s.hub.Serve(w, r, claims.Subject)
}

func normalizeEmail(e string) string { return strings.ToLower(strings.TrimSpace(e)) }

func validEmail(e string) bool {
	a, err := mail.ParseAddress(e)
	return err == nil && a.Address == e && strings.Contains(e[strings.LastIndex(e, "@"):], ".")
}
