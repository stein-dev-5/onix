package api

import (
	"errors"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"

	"onix/server/internal/store"
)

func (s *Server) createReview(w http.ResponseWriter, r *http.Request) {
	id, ok := callID(w, r)
	if !ok {
		return
	}
	var in struct {
		Rating  int    `json:"rating"`
		Comment string `json:"comment"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	in.Comment = strings.TrimSpace(in.Comment)
	if in.Rating < 1 || in.Rating > 5 || utf8.RuneCountInString(in.Comment) > 1000 {
		writeErr(w, r, errBadRequest("Оценка — от 1 до 5, комментарий — до 1000 символов"))
		return
	}
	err := s.store.CreateReview(r.Context(), who(r).UserID, id, in.Rating, in.Comment)
	if errors.Is(err, store.ErrConflict) {
		writeErr(w, r, &apiError{http.StatusConflict, "not_reviewable", "Отзыв можно оставить только после оплаченного звонка"})
		return
	}
	if err != nil {
		writeErr(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) operatorReviews(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	if uuid.Validate(id) != nil {
		writeErr(w, r, errNotFound)
		return
	}
	list, err := s.store.Reviews(r.Context(), id, 50)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, list)
}

func (s *Server) setFavorite(on bool) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := chi.URLParam(r, "id")
		if uuid.Validate(id) != nil {
			writeErr(w, r, errNotFound)
			return
		}
		if err := s.store.SetFavorite(r.Context(), who(r).UserID, id, on); err != nil {
			writeErr(w, r, err)
			return
		}
		w.WriteHeader(http.StatusNoContent)
	}
}
