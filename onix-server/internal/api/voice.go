package api

import (
	"context"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"
	"onix/server/internal/store"
)

var voiceSlots = make(chan struct{}, 2)

func (s *Server) uploadVoice(w http.ResponseWriter, r *http.Request) {
	select {
	case voiceSlots <- struct{}{}:
		defer func() { <-voiceSlots }()
	default:
		writeErr(w, r, errBadRequest("Обработка занята. Повторите через несколько секунд"))
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, (10<<20)+(64<<10))
	if err := r.ParseMultipartForm(0); err != nil {
		writeErr(w, r, errBadRequest("Выберите аудиофайл до 10 МБ"))
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		writeErr(w, r, errBadRequest("Добавьте запись"))
		return
	}
	defer file.Close()
	if header.Size > 10<<20 {
		writeErr(w, r, errBadRequest("Запись больше 10 МБ"))
		return
	}
	// A seekable input is needed for Android M4A files with a trailing index.
	input, ok := file.(*os.File)
	if !ok {
		writeErr(w, r, errBadRequest("Отправьте один аудиофайл"))
		return
	}
	dir := filepath.Join(s.cfg.UploadDir, "voices")
	if err := os.MkdirAll(dir, 0700); err != nil {
		writeErr(w, r, err)
		return
	}
	name := uuid.NewString() + ".mp3"
	output := filepath.Join(dir, name)
	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, "ffmpeg", "-nostdin", "-v", "error", "-max_alloc", "33554432", "-protocol_whitelist", "file", "-format_whitelist", "mov,matroska,webm,ogg,wav,mp3,aac", "-threads", "1", "-i", input.Name(), "-map", "0:a:0", "-map_metadata", "-1", "-vn", "-t", "60", "-ac", "1", "-ar", "24000", "-b:a", "64k", "-f", "mp3", output)
	err = cmd.Run()
	info, statErr := os.Stat(output)
	if err != nil || statErr != nil || info.Size() < 1000 {
		os.Remove(output)
		writeErr(w, r, errBadRequest("Не удалось прочитать запись. Попробуйте M4A, WebM, WAV или MP3"))
		return
	}
	if !s.changeVoice(w, r, s.cfg.PublicBaseURL+"/uploads/voices/"+name) {
		os.Remove(output)
	}
}

func (s *Server) removeVoice(w http.ResponseWriter, r *http.Request) { s.changeVoice(w, r, "") }

func (s *Server) changeVoice(w http.ResponseWriter, r *http.Request, url string) bool {
	id := who(r).UserID
	old, err := s.store.UserByID(r.Context(), id)
	if err != nil {
		writeErr(w, r, err)
		return false
	}
	user, err := s.store.UpdateProfile(r.Context(), id, store.ProfilePatch{VoiceURL: &url})
	if err != nil {
		writeErr(w, r, err)
		return false
	}
	if old.OperatorProfile != nil && old.VoiceURL != nil && strings.HasPrefix(*old.VoiceURL, s.cfg.PublicBaseURL+"/uploads/voices/") {
		os.Remove(filepath.Join(s.cfg.UploadDir, "voices", filepath.Base(*old.VoiceURL)))
	}
	writeJSON(w, http.StatusOK, user)
	return true
}
