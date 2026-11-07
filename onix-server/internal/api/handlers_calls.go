package api

import (
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

func (s *Server) createCall(w http.ResponseWriter, r *http.Request) {
	var in struct {
		OperatorID string `json:"operatorId"`
		Kind       string `json:"kind"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	if uuid.Validate(in.OperatorID) != nil || (in.Kind != "audio" && in.Kind != "video") {
		writeErr(w, r, errBadRequest("Некорректный запрос звонка"))
		return
	}
	started, err := s.calls.Create(r.Context(), who(r).UserID, in.OperatorID, in.Kind)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusCreated, started)
}

func (s *Server) acceptCall(w http.ResponseWriter, r *http.Request) {
	id, ok := callID(w, r)
	if !ok {
		return
	}
	started, err := s.calls.Accept(r.Context(), who(r).UserID, id)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, started)
}

func (s *Server) declineCall(w http.ResponseWriter, r *http.Request) {
	id, ok := callID(w, r)
	if !ok {
		return
	}
	call, err := s.calls.Decline(r.Context(), who(r).UserID, id)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, call)
}

func (s *Server) endCall(w http.ResponseWriter, r *http.Request) {
	id, ok := callID(w, r)
	if !ok {
		return
	}
	call, err := s.calls.End(r.Context(), who(r).UserID, id)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, call)
}

func (s *Server) joinCall(w http.ResponseWriter, r *http.Request) {
	id, ok := callID(w, r)
	if !ok {
		return
	}
	join, err := s.calls.Join(r.Context(), who(r).UserID, id)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, join)
}

func (s *Server) getCall(w http.ResponseWriter, r *http.Request) {
	id, ok := callID(w, r)
	if !ok {
		return
	}
	call, err := s.store.CallByID(r.Context(), id)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	if me := who(r).UserID; me != call.ClientID && me != call.OperatorID {
		writeErr(w, r, errNotFound)
		return
	}
	writeJSON(w, http.StatusOK, call)
}

func (s *Server) listCalls(w http.ResponseWriter, r *http.Request) {
	list, err := s.store.CallsForUser(r.Context(), who(r).UserID, 100)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, list)
}

func callID(w http.ResponseWriter, r *http.Request) (string, bool) {
	id := chi.URLParam(r, "id")
	if uuid.Validate(id) != nil {
		writeErr(w, r, errNotFound)
		return "", false
	}
	return id, true
}
