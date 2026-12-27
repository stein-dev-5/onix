package store

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"onix/server/internal/model"
)

func importFixtureLesson(id string) model.Lesson {
	return model.Lesson{ID: id, Title: "Работа с тревогой", Author: "Тестовый автор", Category: "psychology", DurationMin: 10,
		VideoURL: "https://example.test/video.mp4", Cover: [2]string{"#123456", "#654321"}, Description: "Учебная запись"}
}

func TestImportRejectsJoinedCategories(t *testing.T) {
	lesson := importFixtureLesson("joined")
	lesson.Category = "psychology|coaching"
	if len(validateLessonImport([]model.Lesson{lesson})) != 1 {
		t.Fatal("joined categories must not be accepted as one entry")
	}
}

func TestImportRejectsInvalidCategoryAndDuplicates(t *testing.T) {
	lesson := importFixtureLesson("fixture")
	lesson.Category = "unknown"
	rejections := validateLessonImport([]model.Lesson{lesson, lesson})
	if len(rejections) != 2 || !strings.Contains(rejections[1].Reason, "Повтор") {
		t.Fatalf("expected two rejected rows: %+v", rejections)
	}
}

func TestLessonImportRollsBackOnExistingID(t *testing.T) {
	storage, _, _, _, _ := workflowFixture(t)
	ctx := context.Background()
	first := importFixtureLesson(uuid.NewString())
	conflict := importFixtureLesson(uuid.NewString())
	if err := storage.CreateLesson(ctx, conflict); err != nil {
		t.Fatal(err)
	}
	result, err := storage.ImportLessons(ctx, []model.Lesson{first, conflict})
	if err != nil || result.Imported != 0 || len(result.Rejected) != 1 {
		t.Fatalf("unexpected result %+v, %v", result, err)
	}
	var present bool
	if err := storage.db.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM lessons WHERE id=$1)", first.ID).Scan(&present); err != nil || present {
		t.Fatalf("transaction was not rolled back: %v %v", present, err)
	}
}

func TestBunLessonRoundTrip(t *testing.T) {
	storage, _, _, _, _ := workflowFixture(t)
	ctx := context.Background()
	lesson := importFixtureLesson(uuid.NewString())
	result, err := storage.ImportLessons(ctx, []model.Lesson{lesson})
	if err != nil || result.Imported != 1 {
		t.Fatalf("import: %+v %v", result, err)
	}
	lesson.Title = "Обновлённое название"
	lesson.DurationMin = 25
	if err := storage.UpdateLesson(ctx, lesson); err != nil {
		t.Fatal(err)
	}
	lessons, err := storage.Lessons(ctx)
	if err != nil || !containsLesson(lessons, lesson) {
		t.Fatalf("ORM did not preserve lesson fields: %v", err)
	}
	if err := storage.DeleteLesson(ctx, lesson.ID); err != nil {
		t.Fatal(err)
	}
}

func containsLesson(lessons []model.Lesson, expected model.Lesson) bool {
	found := false
	for _, lesson := range lessons {
		found = found || lesson == expected
	}
	return found
}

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
