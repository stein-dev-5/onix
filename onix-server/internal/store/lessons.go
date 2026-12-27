package store

import (
	"context"
	"database/sql"
	"errors"
	"net/url"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/uptrace/bun"
	"onix/server/internal/model"
)

type lessonRecord struct {
	bun.BaseModel `bun:"table:lessons,alias:lesson"`
	ID            string `bun:",pk"`
	Title         string
	Author        string
	Category      string
	DurationMin   int
	VideoURL      string
	CoverFrom     string
	CoverTo       string
	Description   string
	Position      int
}

func lessonToRecord(lesson model.Lesson) lessonRecord {
	return lessonRecord{ID: lesson.ID, Title: lesson.Title, Author: lesson.Author,
		Category: lesson.Category, DurationMin: lesson.DurationMin, VideoURL: lesson.VideoURL,
		CoverFrom: lesson.Cover[0], CoverTo: lesson.Cover[1], Description: lesson.Description}
}

func (record lessonRecord) lesson() model.Lesson {
	return model.Lesson{ID: record.ID, Title: record.Title, Author: record.Author,
		Category: record.Category, DurationMin: record.DurationMin, VideoURL: record.VideoURL,
		Cover: [2]string{record.CoverFrom, record.CoverTo}, Description: record.Description}
}

func (s *Store) Lessons(ctx context.Context) ([]model.Lesson, error) {
	records := []lessonRecord{}
	err := s.orm.NewSelect().Model(&records).Order("position", "id").Scan(ctx)
	lessons := make([]model.Lesson, 0, len(records))
	for _, record := range records {
		lessons = append(lessons, record.lesson())
	}
	return lessons, err
}

func (s *Store) CreateLesson(ctx context.Context, lesson model.Lesson) error {
	record := lessonToRecord(lesson)
	_, err := s.orm.NewInsert().Model(&record).
		Value("position", "(SELECT coalesce(max(position),0)+1 FROM lessons)").Exec(ctx)
	return err
}

func (s *Store) DeleteLesson(ctx context.Context, id string) error {
	result, err := s.orm.NewDelete().Model((*lessonRecord)(nil)).Where("id = ?", id).Exec(ctx)
	if err != nil {
		return err
	}
	count, err := result.RowsAffected()
	if count == 0 && err == nil {
		err = ErrNotFound
	}
	return err
}

func (s *Store) UpdateLesson(ctx context.Context, lesson model.Lesson) error {
	if reason := validateImportedLesson(lesson); reason != "" {
		return workflow(reason)
	}
	record := lessonToRecord(lesson)
	result, err := s.orm.NewUpdate().Model(&record).ExcludeColumn("id", "position").WherePK().Exec(ctx)
	if err != nil {
		return err
	}
	count, err := result.RowsAffected()
	if count == 0 && err == nil {
		err = ErrNotFound
	}
	return err
}

type ImportRejection struct {
	Row    int    `json:"row"`
	Reason string `json:"reason"`
}

type ImportResult struct {
	Imported int               `json:"imported"`
	Rejected []ImportRejection `json:"rejected"`
}

func validateImportedLesson(lesson model.Lesson) string {
	video, err := url.ParseRequestURI(lesson.VideoURL)
	switch {
	case !regexp.MustCompile(`^[a-zA-Z0-9_-]{1,100}$`).MatchString(lesson.ID):
		return "Некорректный идентификатор"
	case strings.TrimSpace(lesson.Title) == "" || utf8.RuneCountInString(lesson.Title) > 200:
		return "Название должно содержать от 1 до 200 символов"
	case strings.TrimSpace(lesson.Author) == "" || utf8.RuneCountInString(lesson.Author) > 200:
		return "Не указан автор или имя длиннее 200 символов"
	case lesson.DurationMin < 1 || lesson.DurationMin > 600:
		return "Длительность должна быть от 1 до 600 минут"
	case err != nil || video.Scheme != "https" || video.Host == "":
		return "Нужна корректная HTTPS-ссылка на видео"
	case !validLessonCategory(lesson.Category):
		return "Категория отсутствует в справочнике"
	case !regexp.MustCompile(`^#[0-9a-fA-F]{6}$`).MatchString(lesson.Cover[0]) || !regexp.MustCompile(`^#[0-9a-fA-F]{6}$`).MatchString(lesson.Cover[1]):
		return "Цвет обложки должен иметь формат #RRGGBB"
	case utf8.RuneCountInString(lesson.Description) > 10000:
		return "Описание длиннее 10000 символов"
	}
	return ""
}

func validLessonCategory(category string) bool {
	return strings.Contains("|psychology|coaching|plumbing|electrics|repair|law|", "|"+category+"|") && category != ""
}

func validateLessonImport(lessons []model.Lesson) []ImportRejection {
	rejected := []ImportRejection{}
	seen := map[string]bool{}
	for index, lesson := range lessons {
		reason := validateImportedLesson(lesson)
		if seen[lesson.ID] {
			reason = "Повтор идентификатора в файле"
		}
		seen[lesson.ID] = true
		if reason != "" {
			rejected = append(rejected, ImportRejection{Row: index + 1, Reason: reason})
		}
	}
	return rejected
}

func (s *Store) ImportLessons(ctx context.Context, lessons []model.Lesson) (ImportResult, error) {
	result := ImportResult{Rejected: validateLessonImport(lessons)}
	if len(lessons) == 0 || len(lessons) > 1000 {
		result.Rejected = append(result.Rejected, ImportRejection{Row: 0, Reason: "Допустимо от 1 до 1000 записей"})
	}
	if len(result.Rejected) != 0 {
		return result, nil
	}
	err := s.orm.RunInTx(ctx, &sql.TxOptions{}, func(ctx context.Context, transaction bun.Tx) error {
		return importLessonRows(ctx, transaction, lessons, &result)
	})
	if errors.Is(err, ErrConflict) {
		err = nil
	}
	if len(result.Rejected) == 0 && err == nil {
		result.Imported = len(lessons)
	}
	return result, err
}

func importLessonRows(ctx context.Context, transaction bun.Tx, lessons []model.Lesson, result *ImportResult) error {
	for index, lesson := range lessons {
		record := lessonToRecord(lesson)
		_, err := transaction.NewInsert().Model(&record).Exec(ctx)
		if uniqueViolation(err, "") {
			result.Rejected = append(result.Rejected, ImportRejection{Row: index + 1, Reason: "Идентификатор уже существует; весь импорт отменён"})
			return ErrConflict
		}
		if err != nil {
			return err
		}
	}
	return nil
}
