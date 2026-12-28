package api

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"
	"onix/server/internal/model"
)

func (s *Server) localMaterial(folder string, uri *string) string {
	if uri == nil {
		return ""
	}
	name, ok := strings.CutPrefix(*uri, s.cfg.PublicBaseURL+"/uploads/"+folder+"/")
	if !ok || filepath.Base(name) != name {
		return ""
	}
	ext := filepath.Ext(name)
	if uuid.Validate(strings.TrimSuffix(name, ext)) != nil {
		return ""
	}
	if folder == "voices" && ext != ".mp3" || folder == "avatars" && ext != ".jpg" && ext != ".png" && ext != ".webp" {
		return ""
	}
	return filepath.Join(s.cfg.UploadDir, folder, name)
}
func (s *Server) analyze(ctx context.Context, photo, voice, about string) (model.MaterialCheck, error) {
	var result model.MaterialCheck
	payload, err := json.Marshal(map[string]string{"photo": photo, "voice": voice, "description": about})
	if err != nil {
		return result, err
	}
	ctx, cancel := context.WithTimeout(ctx, 35*time.Second)
	defer cancel()
	dir := s.cfg.MaterialDir
	cmd := exec.CommandContext(ctx, filepath.Join(dir, "runtime", "bin", "python"), "-I", "-B", filepath.Join(dir, "review.py"))
	cmd.Env = []string{"PATH=/usr/bin:/bin", "LANG=C.UTF-8", "OPENBLAS_NUM_THREADS=1", "OMP_NUM_THREADS=1", "TOKENIZERS_PARALLELISM=false", "OPENCV_IO_MAX_IMAGE_PIXELS=33554432"}
	cmd.Stdin = bytes.NewReader(payload)
	raw, err := cmd.Output()
	if err != nil {
		return result, err
	}
	var checks map[string]bool
	if json.Unmarshal(raw, &checks) != nil || len(checks) != 3 {
		return result, errors.New("invalid material check")
	}
	for _, key := range []string{"photo", "voice", "description"} {
		if _, ok := checks[key]; !ok {
			return result, errors.New("incomplete material check")
		}
	}
	return model.MaterialCheck{Photo: checks["photo"], Voice: checks["voice"], Description: checks["description"]}, nil
}

func (s *Server) checkMaterials(w http.ResponseWriter, r *http.Request) {
	u, err := s.store.UserByID(r.Context(), who(r).UserID)
	if err != nil {
		writeErr(w, r, err)
		return
	}
	if u.OperatorProfile == nil || u.BlockedAt != nil {
		writeErr(w, r, errNotFound)
		return
	}
	if u.CanConsult {
		s.verification(w, r)
		return
	}
	photo, voice := s.localMaterial("avatars", u.AvatarURL), s.localMaterial("voices", u.VoiceURL)
	if !u.ProfileComplete() || photo == "" || voice == "" {
		writeErr(w, r, errBadRequest("Заполните профиль и добавьте фото, голосовую визитку и описание практики"))
		return
	}
	select {
	case s.materialSlot <- struct{}{}:
		defer func() { <-s.materialSlot }()
	default:
		writeErr(w, r, &apiError{429, "moderation_busy", "Проверяется другая анкета. Повторите через минуту."})
		return
	}
	result, err := s.analyze(r.Context(), photo, voice, *u.About)
	if err != nil {
		writeErr(w, r, &apiError{503, "moderation_unavailable", "Сервис проверки временно недоступен. Повторите позже."})
		return
	}
	if err = s.store.RecordMaterialCheck(r.Context(), u, result); err != nil {
		writeErr(w, r, err)
		return
	}
	s.verification(w, r)
}
