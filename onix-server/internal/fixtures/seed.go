package fixtures

import (
	"context"
	_ "embed"
	"errors"
	"log/slog"
	"os"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"onix/server/internal/db"
)

//go:embed seed.sql
var seedSQL string

func Run() int {
	err := seed()
	result := 0
	if err != nil {
		slog.Error("coursework fixtures", "error", err)
		result = 1
	}
	return result
}

func seed() error {
	address := os.Getenv("COURSEWORK_DATABASE_URL")
	configuration, err := pgxpool.ParseConfig(address)
	if err != nil {
		return errors.New("COURSEWORK_DATABASE_URL is invalid")
	}
	if !strings.HasSuffix(configuration.ConnConfig.Database, "_coursework") {
		return errors.New("only a separate database ending in _coursework is permitted")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	pool, err := db.Open(ctx, address)
	if err != nil {
		return err
	}
	defer pool.Close()
	if err := db.Migrate(ctx, pool); err != nil {
		return err
	}
	return populate(ctx, pool)
}

func populate(ctx context.Context, pool *pgxpool.Pool) error {
	transaction, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer transaction.Rollback(ctx)
	if _, err := transaction.Exec(ctx, `LOCK TABLE users IN ACCESS EXCLUSIVE MODE`); err != nil {
		return err
	}
	var occupied bool
	if err := transaction.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM users)`).Scan(&occupied); err != nil {
		return err
	}
	if occupied {
		return errors.New("refusing to overwrite an existing populated database")
	}
	if _, err := transaction.Exec(ctx, seedSQL); err != nil {
		return err
	}
	return transaction.Commit(ctx)
}
