package api

import (
	"encoding/csv"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"onix/server/internal/model"
	"onix/server/internal/store"
)

type analyticsDocument struct {
	Title       string                `json:"title"`
	Parameters  store.AnalyticsFilter `json:"parameters"`
	GeneratedAt time.Time             `json:"generatedAt"`
	GeneratedBy string                `json:"generatedBy"`
	Columns     []string              `json:"columns"`
	Rows        []map[string]any      `json:"rows"`
	Truncated   bool                  `json:"truncated"`
}

func (s *Server) adminAnalyticsList(writer http.ResponseWriter, request *http.Request) {
	writeJSON(writer, http.StatusOK, store.AnalyticsDefinitions())
}

func parseAnalyticsFilter(request *http.Request) (store.AnalyticsFilter, error) {
	query := request.URL.Query()
	from, fromErr := time.Parse("2006-01-02", query.Get("from"))
	until, untilErr := time.Parse("2006-01-02", query.Get("until"))
	filter := store.AnalyticsFilter{From: from, Until: until, Category: query.Get("category")}
	if fromErr != nil || untilErr != nil || !until.After(from) || until.Sub(from) > 366*24*time.Hour {
		return filter, errBadRequest("Укажите период от 1 до 366 дней; конечная дата не включается")
	}
	if filter.Category != "" && !strings.Contains("|psychology|coaching|plumbing|electrics|repair|law|", "|"+filter.Category+"|") {
		return filter, errBadRequest("Неизвестная категория")
	}
	return filter, nil
}

func (s *Server) adminAnalytics(writer http.ResponseWriter, request *http.Request) {
	filter, err := parseAnalyticsFilter(request)
	if err != nil {
		writeErr(writer, request, err)
		return
	}
	definition, rows, err := s.store.Analytics(request.Context(), chi.URLParam(request, "kind"), filter)
	if err != nil {
		writeErr(writer, request, err)
		return
	}
	user, err := s.store.UserByID(request.Context(), who(request).UserID)
	if err != nil {
		writeErr(writer, request, err)
		return
	}
	document := analyticsDocument{Title: definition.Title, Parameters: filter, GeneratedAt: time.Now().UTC(),
		GeneratedBy: user.Name + " (" + user.Email + ")", Columns: definition.Columns, Rows: rows[:min(5000, len(rows))], Truncated: len(rows) > 5000}
	if request.URL.Query().Get("format") == "csv" {
		writeAnalyticsCSV(writer, document)
	} else {
		writeJSON(writer, http.StatusOK, document)
	}
}

func csvValue(value any) string {
	text := fmt.Sprint(value)
	if value == nil {
		text = ""
	}
	trimmed := strings.TrimLeft(text, " ")
	if _, textual := value.(string); textual && strings.ContainsAny(trimmed[:min(1, len(trimmed))], "=+-@\t\r") {
		text = "'" + text
	}
	return text
}

func writeAnalyticsCSV(writer http.ResponseWriter, document analyticsDocument) {
	writer.Header().Set("Content-Type", "text/csv; charset=utf-8")
	writer.Header().Set("Content-Disposition", `attachment; filename="fenix-report.csv"`)
	writer.Write([]byte("\xef\xbb\xbf"))
	output := csv.NewWriter(writer)
	output.Comma = ';'
	output.Write([]string{"Отчёт", document.Title})
	output.Write([]string{"Начало UTC", document.Parameters.From.Format(time.RFC3339), "Конец UTC (не включая)", document.Parameters.Until.Format(time.RFC3339)})
	output.Write([]string{"Категория", csvValue(document.Parameters.Category), "Сформировал", csvValue(document.GeneratedBy)})
	output.Write([]string{"Сформирован UTC", document.GeneratedAt.Format(time.RFC3339), "Выборка ограничена", fmt.Sprint(document.Truncated)})
	output.Write(document.Columns)
	for _, row := range document.Rows {
		writeAnalyticsCSVRow(output, document.Columns, row)
	}
	output.Flush()
}

func writeAnalyticsCSVRow(output *csv.Writer, columns []string, row map[string]any) {
	values := make([]string, len(columns))
	for index, column := range columns {
		values[index] = csvValue(row[column])
	}
	output.Write(values)
}

func (s *Server) adminImportLessons(writer http.ResponseWriter, request *http.Request) {
	var input struct {
		Lessons []model.Lesson `json:"lessons"`
	}
	if err := decode(request, &input); err != nil {
		writeErr(writer, request, err)
		return
	}
	result, err := s.store.ImportLessons(request.Context(), input.Lessons)
	if err != nil {
		writeErr(writer, request, err)
		return
	}
	writeJSON(writer, http.StatusOK, result)
}

func (s *Server) adminUpdateLesson(writer http.ResponseWriter, request *http.Request) {
	var lesson model.Lesson
	if err := decode(request, &lesson); err != nil {
		writeErr(writer, request, err)
		return
	}
	lesson.ID = chi.URLParam(request, "id")
	if err := s.store.UpdateLesson(request.Context(), lesson); err != nil {
		writeErr(writer, request, err)
		return
	}
	writeJSON(writer, http.StatusOK, lesson)
}
