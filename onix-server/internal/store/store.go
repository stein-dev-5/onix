package store

import (
	"errors"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/jackc/pgx/v5/stdlib"
	"github.com/uptrace/bun"
	"github.com/uptrace/bun/dialect/pgdialect"
)

var (
	ErrNotFound          = errors.New("not found")
	ErrEmailTaken        = errors.New("email taken")
	ErrBusy              = errors.New("participant busy")
	ErrInsufficientFunds = errors.New("insufficient funds")
	ErrConflict          = errors.New("state conflict")
)

type Store struct {
	db  *pgxpool.Pool
	orm *bun.DB
}

func New(pool *pgxpool.Pool) *Store {
	return &Store{db: pool, orm: bun.NewDB(stdlib.OpenDBFromPool(pool), pgdialect.New())}
}

func isCheckViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23514"
}

func uniqueViolation(err error, constraint string) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505" && (constraint == "" || pgErr.ConstraintName == constraint)
}
