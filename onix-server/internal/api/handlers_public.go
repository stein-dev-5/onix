package api

import (
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strconv"
	"strings"

	"onix/server/internal/model"
	"onix/server/internal/store"
)

// Public, unauthenticated data for the marketing website. Only public profile
// fields are returned (no e-mail, balance or earnings).

func (s *Server) publicOperators(w http.ResponseWriter, r *http.Request) {
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	if limit <= 0 || limit > 24 {
		limit = 12
	}
	ops, err := s.store.ListOperators(r.Context(), store.OperatorFilter{})
	if err != nil {
		writeErr(w, r, err)
		return
	}
	// Only specialists with a filled profile are shown on the website.
	out := make([]model.User, 0, limit)
	for _, o := range ops {
		if o.About == nil || *o.About == "" {
			continue
		}
		out = append(out, o.Public())
		if len(out) == limit {
			break
		}
	}
	if err := s.store.Decorate(r.Context(), "00000000-0000-0000-0000-000000000000", out); err != nil {
		writeErr(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=15")
	writeJSON(w, http.StatusOK, out)
}

func (s *Server) publicStats(w http.ResponseWriter, r *http.Request) {
	st, err := s.store.PublicStats(r.Context())
	if err != nil {
		writeErr(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=15")
	writeJSON(w, http.StatusOK, st)
}

// downloadAndroid serves the release APK configured by APK_PATH.
func (s *Server) downloadAndroid(w http.ResponseWriter, r *http.Request) {
	if s.cfg.APKPath == "" {
		http.NotFound(w, r)
		return
	}
	f, err := os.Open(s.cfg.APKPath)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer f.Close()
	info, err := f.Stat()
	if err != nil || info.IsDir() {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "application/vnd.android.package-archive")
	w.Header().Set("Content-Disposition", `attachment; filename="Fenix.apk"`)
	http.ServeContent(w, r, "Fenix.apk", info.ModTime(), f)
}

// siteSPA serves the built website (onix-site/dist) with index.html fallback.
func siteSPA(dir string) http.Handler {
	files := http.FileServer(http.Dir(dir))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p := r.URL.Path
		if p == "/" || !strings.Contains(path.Base(p), ".") {
			http.ServeFile(w, r, filepath.Join(dir, "index.html"))
			return
		}
		files.ServeHTTP(w, r)
	})
}
