package api

import (
	"context"
	"log/slog"
	"net/http"
	"path"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	"onix/server/internal/auth"
	"onix/server/internal/calls"
	"onix/server/internal/config"
	"onix/server/internal/mailout"
	"onix/server/internal/presence"
	"onix/server/internal/push"
	"onix/server/internal/realtime"
	"onix/server/internal/store"
)

type Server struct {
	cfg    *config.Config
	store  *store.Store
	issuer *auth.Issuer
	calls  *calls.Service
	hub    *realtime.Hub

	authLimiter *ipLimiter
	presence    *presence.Watcher
	pusher      *push.Sender
	mailer      interface {
		Enabled() bool
		SendReset(string, string) error
	}
	recoveryLimiter *ipLimiter
}

func New(cfg *config.Config, st *store.Store, issuer *auth.Issuer, cs *calls.Service, hub *realtime.Hub, pw *presence.Watcher, senders ...*push.Sender) *Server {
	var pusher *push.Sender
	if len(senders) > 0 {
		pusher = senders[0]
	}
	return &Server{cfg: cfg, store: st, issuer: issuer, calls: cs, hub: hub, presence: pw, authLimiter: newIPLimiter(20, 10), recoveryLimiter: newIPLimiter(3, 2), pusher: pusher, mailer: &mailout.SMTP{Host: cfg.SMTPHost, Port: cfg.SMTPPort, User: cfg.SMTPUser, Password: cfg.SMTPPassword, From: cfg.SMTPFrom}}
}

func (s *Server) Routes() http.Handler {
	r := chi.NewRouter()
	r.Use(middleware.RealIP, middleware.RequestID, s.logRequests, middleware.Recoverer, s.cors)

	r.Get("/healthz", func(w http.ResponseWriter, _ *http.Request) { w.Write([]byte("ok")) })
	r.Handle("/uploads/*", http.StripPrefix("/uploads/", noDirListing(http.FileServer(http.Dir(s.cfg.UploadDir)))))
	if s.cfg.AdminDir != "" {
		r.Handle("/admin*", adminSPA(s.cfg.AdminDir))
	}
	r.Get("/download/android", s.downloadAndroid)

	r.Route("/v1", func(r chi.Router) {
		r.Group(func(r chi.Router) {
			r.Use(s.authLimiter.middleware)
			r.Post("/auth/register", s.register)
			r.Post("/auth/login", s.login)
			r.With(s.recoveryLimiter.middleware).Post("/auth/password-reset", s.requestReset)
			r.With(s.recoveryLimiter.middleware).Post("/auth/password-reset/confirm", s.resetPassword)
		})
		r.Get("/lessons", s.listLessons)
		r.Get("/public/operators", s.publicOperators)
		r.Get("/public/stats", s.publicStats)

		r.Get("/ws", s.websocket)

		r.Group(func(r chi.Router) {
			r.Use(s.requireAuth)

			r.Get("/me", s.me)
			r.Post("/me/password", s.changePassword)
			r.Post("/me/sessions/revoke", s.revokeSessions)
			r.Get("/fees", s.fees)
			r.Get("/verification/documents/{id}", s.downloadVerification)
			r.Get("/support", s.tickets)
			r.Post("/support", s.createTicket)
			r.Get("/support/{id}", s.ticket)
			r.Post("/support/{id}/messages", s.replyTicket)
			r.Get("/chats", s.chats)
			r.Get("/chats/{id}", s.chat)
			r.Get("/chats/{id}/messages", s.chatMessages)
			r.Post("/chats/{id}/quote", s.quoteChat)
			r.Post("/chats/{id}/messages", s.sendChat)
			r.Post("/chats/{id}/read", s.readChat)
			r.Post("/chats/{id}/close", s.closeChat)
			r.Patch("/me", s.updateMe)
			r.Post("/me/avatar", s.uploadAvatar)
			r.Post("/me/devices", s.registerDevice)

			r.Get("/operators", s.listOperators)
			r.Get("/operators/{id}", s.getOperator)
			r.Get("/operators/{id}/reviews", s.operatorReviews)

			r.Get("/calls", s.listCalls)
			r.Get("/calls/{id}", s.getCall)
			r.Post("/calls/{id}/join", s.joinCall)
			r.Post("/calls/{id}/end", s.endCall)
			r.Post("/calls/{id}/report", s.reportCall)
			r.Post("/calls/{id}/events", s.callClientEvent)

			r.Group(func(r chi.Router) {
				r.Use(requireRole("operator"))
				r.Put("/me/online", s.setOnline)
				r.Post("/me/voice", s.uploadVoice)
				r.Delete("/me/voice", s.removeVoice)
				r.Get("/me/verification", s.verification)
				r.Post("/me/verification/submit", s.submitVerification)
				r.Post("/me/verification/documents", s.uploadVerification)
				r.Delete("/me/verification/documents/{id}", s.deleteVerificationDocument)
				r.Put("/me/contact-modes", s.contactModes)
				r.Get("/me/finance", s.finance)
				r.Post("/me/payouts", s.requestPayout)
				r.Put("/me/price", s.setPrice)
				r.Post("/calls/{id}/accept", s.acceptCall)
				r.Post("/calls/{id}/decline", s.declineCall)
			})

			r.Route("/admin", func(r chi.Router) {
				r.Use(requireRole("admin"))
				r.Get("/stats", s.adminStats)
				r.Get("/backups", s.adminBackups)
				r.Post("/backups", s.adminCreateBackup)
				r.Get("/analytics", s.adminAnalyticsList)
				r.Get("/analytics/{kind}", s.adminAnalytics)
				r.Post("/lessons/import", s.adminImportLessons)
				r.Get("/chats/{id}/billing", s.adminChatBilling)
				r.Post("/chat-messages/{id}/refund", s.adminRefundChat)
				r.Post("/support/{id}/delete-account", s.adminDeleteRequestedAccount)
				r.Get("/verifications", s.adminVerifications)
				r.Get("/verifications/{id}", s.adminVerification)
				r.Post("/verifications/{id}/review", s.adminReviewVerification)
				r.Get("/payouts", s.adminPayouts)
				r.Post("/payouts/{id}/resolve", s.adminResolvePayout)
				r.Get("/settings/fees", s.fees)
				r.Put("/settings/fees", s.adminSaveFees)
				r.Get("/support", s.tickets)
				r.Get("/support/{id}", s.ticket)
				r.Post("/support/{id}/messages", s.replyTicket)
				r.Get("/users", s.adminUsers)
				r.Get("/users/{id}", s.adminUser)
				r.Post("/users/{id}/block", s.adminBlock(true))
				r.Post("/users/{id}/unblock", s.adminBlock(false))
				r.Post("/users/{id}/balance", s.adminAdjustBalance)
				r.Post("/users/{id}/offline", s.adminTakeOffline)
				r.Get("/calls", s.adminCalls)
				r.Get("/calls/{id}", s.adminCall)
				r.Post("/calls/{id}/end", s.adminEndCall)
				r.Post("/calls/{id}/refund", s.adminRefundCall)
				r.Get("/reports", s.adminReports)
				r.Post("/reports/{id}/resolve", s.adminResolveReport)
				r.Get("/audit", s.adminAudit)
				r.Post("/lessons", s.adminCreateLesson)
				r.Put("/lessons/{id}", s.adminUpdateLesson)
				r.Delete("/lessons/{id}", s.adminDeleteLesson)
			})

			r.Group(func(r chi.Router) {
				r.Use(requireRole("client"))
				r.Get("/wallet", s.wallet)
				r.Post("/chats", s.createChat)
				r.Get("/wallet/transactions", s.transactions)
				r.Post("/wallet/topup", s.topUp)
				r.Post("/calls", s.createCall)
				r.Post("/calls/{id}/review", s.createReview)
				r.Put("/operators/{id}/favorite", s.setFavorite(true))
				r.Delete("/operators/{id}/favorite", s.setFavorite(false))
			})
		})
	})

	if s.cfg.SiteDir != "" {
		r.Handle("/*", siteSPA(s.cfg.SiteDir))
	}
	return r
}

func (s *Server) logRequests(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		ww := middleware.NewWrapResponseWriter(w, r.ProtoMajor)
		next.ServeHTTP(ww, r)
		slog.Info("http", "method", r.Method, "path", r.URL.Path, "status", ww.Status(),
			"ms", time.Since(start).Milliseconds())
	})
}

func (s *Server) cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" && (slices.Contains(s.cfg.CORSOrigins, "*") || slices.Contains(s.cfg.CORSOrigins, origin)) {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

type ctxKey struct{}

type principal struct {
	UserID string
	Role   string
}

func (s *Server) requireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
		if !ok {
			writeErr(w, r, errUnauthorized)
			return
		}
		claims, err := s.issuer.Verify(token)
		if err != nil {
			writeErr(w, r, errUnauthorized)
			return
		}
		if blocked, err := s.store.IsBlocked(r.Context(), claims.Subject); err != nil || blocked {
			if err != nil {
				writeErr(w, r, err)
			} else {
				writeErr(w, r, errBlocked)
			}
			return
		}
		if ok, err := s.store.ValidAuthVersion(r.Context(), claims.Subject, claims.Version); err != nil || !ok {
			writeErr(w, r, errUnauthorized)
			return
		}
		ctx := context.WithValue(r.Context(), ctxKey{}, principal{UserID: claims.Subject, Role: claims.Role})
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func requireRole(role string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if who(r).Role != role {
				writeErr(w, r, errForbidden)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func who(r *http.Request) principal {
	p, _ := r.Context().Value(ctxKey{}).(principal)
	return p
}

func noDirListing(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "" || strings.HasSuffix(r.URL.Path, "/") {
			http.NotFound(w, r)
			return
		}
		h.ServeHTTP(w, r)
	})
}

func adminSPA(dir string) http.Handler {
	files := http.StripPrefix("/admin", http.FileServer(http.Dir(dir)))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p := strings.TrimPrefix(r.URL.Path, "/admin")
		if p == "" || p == "/" || !strings.Contains(path.Base(p), ".") {
			http.ServeFile(w, r, filepath.Join(dir, "index.html"))
			return
		}
		files.ServeHTTP(w, r)
	})
}
