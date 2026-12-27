package application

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

func Execute(arguments []string) {
	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stdout, nil)))
	err := dispatch(arguments)
	if err != nil {
		slog.Error("fatal", "err", err)
		os.Exit(1)
	}
}

func dispatch(arguments []string) error {
	if len(arguments) == 1 && arguments[0] == "migrate" {
		return migrateDatabase(os.Getenv("DATABASE_URL"))
	}
	if len(arguments) > 0 && arguments[0] == "create-admin" {
		return createAdmin(arguments[1:])
	}
	return run()
}

func migrateDatabase(databaseURL string) error {
	if databaseURL == "" {
		return errors.New("DATABASE_URL is required for migrate")
	}
	ctx := context.Background()
	pool, err := db.Open(ctx, databaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()
	return db.Migrate(ctx, pool)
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
	servers := parseICEServers(cfg.STUNURLs, "", "")
	return append(servers, parseICEServers(cfg.TURNURL, cfg.TURNUsername, cfg.TURNCredential)...)
}

func parseICEServers(addresses, username, credential string) []model.ICEServer {
	servers := []model.ICEServer{}
	for _, address := range strings.Split(addresses, ",") {
		address = strings.TrimSpace(address)
		if address != "" {
			servers = append(servers, model.ICEServer{URLs: address, Username: username, Credential: credential})
		}
	}
	return servers
}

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
		print_adminPasswordPrompt()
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
	print_createdAdministrator(u)
	return nil
}

func print_adminPasswordPrompt() {
	fmt.Fprint(os.Stderr, "Пароль администратора (от 10 символов): ")
}

func print_createdAdministrator(user *model.User) {
	fmt.Fprintf(os.Stderr, "Администратор создан: %s (%s)\n", user.Email, user.ID)
}
