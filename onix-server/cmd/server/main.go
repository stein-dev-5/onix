package main

import (
	"bufio"
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"onix/server/internal/api"
	"onix/server/internal/auth"
	"onix/server/internal/calls"
	"onix/server/internal/config"
	"onix/server/internal/db"
	"onix/server/internal/model"
	"onix/server/internal/presence"
	"onix/server/internal/push"
	"onix/server/internal/realtime"
	"onix/server/internal/relay"
	"onix/server/internal/store"
)

func main() {
	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stdout, nil)))
	var err error
	if len(os.Args) > 1 && os.Args[1] == "create-admin" {
		err = createAdmin(os.Args[2:])
	} else {
		err = run()
	}
	if err != nil {
		slog.Error("fatal", "err", err)
		os.Exit(1)
	}
}

func run() error {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	cfg, err := config.Load()
	if err != nil {
		return err
	}

	turnServer, err := relay.Start(cfg.TURNPublicIP, cfg.TURNUsername, cfg.TURNCredential)
	if err != nil {
		return fmt.Errorf("start TURN: %w", err)
	}
	if turnServer != nil {
		defer turnServer.Close()
		slog.Info("TURN listening", "port", 3478)
	}

	pool, err := db.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()
	if err := db.Migrate(ctx, pool); err != nil {
		return err
	}

	st := store.New(pool)
	if cfg.SeedDemo {
		if err := st.SeedDemo(ctx); err != nil {
			return err
		}
	}

	pusher, err := push.New(ctx, cfg.FirebaseCredentialsFile, st)
	if err != nil {
		return err
	}
	hub := realtime.NewHub()
	watcher := presence.New(st, hub, pusher, cfg.OfflineGrace, cfg.MissedCallsLimit)
	callSvc := calls.NewService(st, hub, pusher, iceServers(cfg),
		calls.Options{
			RingTimeout:     cfg.RingTimeout,
			FeePercent:      cfg.PlatformFeePercent,
			BillingInterval: cfg.BillingInterval,
			MinStartSeconds: cfg.MinStartSeconds,
		})
	hub.OnClient = callSvc.HandleFrame
	callSvc.Missed = watcher
	if err := callSvc.Start(ctx); err != nil {
		return err
	}
	defer callSvc.Shutdown()
	if err := watcher.Start(ctx); err != nil {
		return err
	}
	defer watcher.Stop()

	if cfg.DevTopUp {
		slog.Warn("DEV_TOPUP is on: clients can add balance without paying")
	}

	srv := &http.Server{
		Addr:              cfg.HTTPAddr,
		Handler:           api.New(cfg, st, auth.NewIssuer(cfg.JWTSecret, cfg.TokenTTL), callSvc, hub, watcher, pusher).Routes(),
		ReadHeaderTimeout: 10 * time.Second,
	}
	errCh := make(chan error, 1)
	go func() {
		slog.Info("listening", "addr", cfg.HTTPAddr)
		errCh <- srv.ListenAndServe()
	}()

	select {
	case err := <-errCh:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case <-ctx.Done():
		slog.Info("shutting down")
	}
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	return srv.Shutdown(shutdownCtx)
}

func iceServers(cfg *config.Config) []model.ICEServer {
	var out []model.ICEServer
	for _, u := range strings.Split(cfg.STUNURLs, ",") {
		u = strings.TrimSpace(u)
		if u != "" {
			out = append(out, model.ICEServer{URLs: u})
		}
	}
	if cfg.TURNURL != "" {
		for _, url := range strings.Split(cfg.TURNURL, ",") {
			if url = strings.TrimSpace(url); url != "" {
				out = append(out, model.ICEServer{URLs: url, Username: cfg.TURNUsername, Credential: cfg.TURNCredential})
			}
		}
	}
	return out
}

// createAdmin: onix-server create-admin -email a@b.ru -name "Имя"
// The password is read from ADMIN_PASSWORD or, if unset, from the first line of stdin,
// so it never appears in shell history or the process list.
func createAdmin(args []string) error {
	fs := flag.NewFlagSet("create-admin", flag.ExitOnError)
	email := fs.String("email", "", "admin email")
	name := fs.String("name", "Администратор", "display name")
	if err := fs.Parse(args); err != nil {
		return err
	}
	if *email == "" {
		return errors.New("-email is required")
	}
	password := os.Getenv("ADMIN_PASSWORD")
	if password == "" {
		fmt.Fprint(os.Stderr, "Пароль администратора (от 10 символов): ")
		line, _ := bufio.NewReader(os.Stdin).ReadString('\n')
		password = strings.TrimSpace(line)
	}
	if len(password) < 10 || len(password) > 72 {
		return errors.New("password must be 10..72 characters")
	}

	cfg, err := config.Load()
	if err != nil {
		return err
	}
	ctx := context.Background()
	turnServer, err := relay.Start(cfg.TURNPublicIP, cfg.TURNUsername, cfg.TURNCredential)
	if err != nil {
		return fmt.Errorf("start TURN: %w", err)
	}
	if turnServer != nil {
		defer turnServer.Close()
		slog.Info("TURN listening", "port", 3478)
	}

	pool, err := db.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()
	if err := db.Migrate(ctx, pool); err != nil {
		return err
	}
	hash, err := auth.HashPassword(password)
	if err != nil {
		return err
	}
	u, err := store.New(pool).CreateUser(ctx, store.NewUser{
		Role: model.RoleAdmin, Email: strings.ToLower(strings.TrimSpace(*email)), PasswordHash: hash, Name: *name,
	})
	if err != nil {
		return err
	}
	fmt.Fprintf(os.Stderr, "Администратор создан: %s (%s)\n", u.Email, u.ID)
	return nil
}
