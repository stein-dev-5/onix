package store

import (
	"context"
	"testing"
	"time"
)

func TestAnalyticsQueriesWithRealPostgres(t *testing.T) {
	storage, _, _, _, _ := workflowFixture(t)
	filter := AnalyticsFilter{From: time.Now().UTC().AddDate(0, -1, 0), Until: time.Now().UTC().AddDate(0, 0, 1)}
	for _, definition := range AnalyticsDefinitions() {
		verifyAnalyticsQuery(t, storage, definition.ID, filter)
	}
}

func verifyAnalyticsQuery(t *testing.T, storage *Store, id string, filter AnalyticsFilter) {
	t.Helper()
	definition, _, err := storage.Analytics(context.Background(), id, filter)
	if err != nil || len(definition.Columns) == 0 {
		t.Fatalf("report %s: %v", id, err)
	}
	filter.Category = "psychology"
	if _, _, err := storage.Analytics(context.Background(), id, filter); err != nil {
		t.Fatalf("filtered report %s: %v", id, err)
	}
}

func TestRussianSearchUpdatesWithProfile(t *testing.T) {
	storage, _, _, operator, _ := workflowFixture(t)
	ctx := context.Background()
	if _, err := storage.db.Exec(ctx, "UPDATE users SET about='Помогаю преодолевать тревогу' WHERE id=$1", operator.ID); err != nil {
		t.Fatal(err)
	}
	var morphology, pattern bool
	if err := storage.db.QueryRow(ctx, `SELECT search_document @@ websearch_to_tsquery('russian','тревога'), about ILIKE '%тревога%' FROM users WHERE id=$1`, operator.ID).Scan(&morphology, &pattern); err != nil {
		t.Fatal(err)
	}
	if !morphology || pattern {
		t.Fatalf("morphological search=%v, pattern=%v", morphology, pattern)
	}
	if _, err := storage.db.Exec(ctx, "UPDATE users SET about='Другая специализация' WHERE id=$1", operator.ID); err != nil {
		t.Fatal(err)
	}
	if err := storage.db.QueryRow(ctx, `SELECT search_document @@ websearch_to_tsquery('russian','тревога') FROM users WHERE id=$1`, operator.ID).Scan(&morphology); err != nil || morphology {
		t.Fatalf("search index is stale: %v %v", morphology, err)
	}
}
