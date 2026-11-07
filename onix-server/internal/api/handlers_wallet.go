package api

import (
	"net/http"

	"onix/server/internal/realtime"
)

func (s *Server) wallet(w http.ResponseWriter, r *http.Request) {
	user, err := s.store.UserByID(r.Context(), who(r).UserID)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]int64{"balance": *user.Balance})
}

func (s *Server) transactions(w http.ResponseWriter, r *http.Request) {
	list, err := s.store.Transactions(r.Context(), who(r).UserID, 200)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, list)
}

// topUp credits the balance directly. Only enabled with DEV_TOPUP=true; the
// production flow is: create a payment with the acquirer → the app opens its
// payment page → the acquirer's webhook credits the balance.
func (s *Server) topUp(w http.ResponseWriter, r *http.Request) {
	if !s.cfg.DevTopUp {
		writeErr(w, r, &apiError{http.StatusNotImplemented, "payments_unavailable", "Оплата пока недоступна"})
		return
	}
	var in struct {
		Amount int64 `json:"amount"`
	}
	if err := decode(r, &in); err != nil {
		writeErr(w, r, err)
		return
	}
	if in.Amount < 10_000 || in.Amount > 10_000_000 {
		writeErr(w, r, errBadRequest("Сумма — от 100 до 100 000 ₽"))
		return
	}
	balance, err := s.store.TopUp(r.Context(), who(r).UserID, in.Amount, "Пополнение баланса")
	if err != nil {
		writeErr(w, r, err)
		return
	}
	s.hub.Send(who(r).UserID, realtime.Event{Type: "balance.updated", Data: map[string]int64{"balance": balance}})
	writeJSON(w, http.StatusOK, map[string]int64{"balance": balance})
}
