package api

import (
	"context"
	"encoding/json"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

func backupJournal() ([]json.RawMessage, error) {
	entries := []json.RawMessage{}
	directory := os.Getenv("BACKUP_DIR")
	if directory == "" {
		return entries, nil
	}
	content, err := os.ReadFile(filepath.Join(directory, "journal.jsonl"))
	if os.IsNotExist(err) {
		return entries, nil
	}
	for _, line := range strings.Split(strings.TrimSpace(string(content)), "\n") {
		if json.Valid([]byte(line)) {
			entries = append(entries, json.RawMessage(line))
		}
	}
	return entries[max(0, len(entries)-50):], err
}

func (s *Server) adminBackups(writer http.ResponseWriter, request *http.Request) {
	entries, err := backupJournal()
	if err != nil {
		writeErr(writer, request, err)
		return
	}
	writeJSON(writer, http.StatusOK, map[string]any{"enabled": os.Getenv("BACKUP_SCRIPT") != "", "entries": entries})
}

func (s *Server) adminCreateBackup(writer http.ResponseWriter, request *http.Request) {
	script := os.Getenv("BACKUP_SCRIPT")
	if script == "" || !filepath.IsAbs(script) {
		writeJSON(writer, http.StatusServiceUnavailable, map[string]string{"message": "Резервное копирование не настроено"})
		return
	}
	context, cancel := context.WithTimeout(request.Context(), 5*time.Minute)
	defer cancel()
	err := exec.CommandContext(context, "python3", script).Run()
	if err != nil {
		writeJSON(writer, http.StatusBadGateway, map[string]string{"message": "Резервная копия не создана. Проверьте журнал операций."})
		return
	}
	s.adminBackups(writer, request)
}
