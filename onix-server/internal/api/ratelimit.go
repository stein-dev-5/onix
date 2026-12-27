package api

import (
	"net"
	"net/http"
	"sync"
	"time"

	"golang.org/x/time/rate"
)

type ipLimiter struct {
	mu     sync.Mutex
	perIP  map[string]*limiterEntry
	limit  rate.Limit
	burst  int
	lastGC time.Time
}

type limiterEntry struct {
	lim  *rate.Limiter
	seen time.Time
}

func newIPLimiter(perMinute, burst int) *ipLimiter {
	return &ipLimiter{perIP: map[string]*limiterEntry{}, limit: rate.Limit(float64(perMinute) / 60), burst: burst}
}

func (l *ipLimiter) allow(ip string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	if now.Sub(l.lastGC) > 10*time.Minute {
		l.removeExpired(now)
		l.lastGC = now
	}
	e, ok := l.perIP[ip]
	if !ok {
		e = &limiterEntry{lim: rate.NewLimiter(l.limit, l.burst)}
		l.perIP[ip] = e
	}
	e.seen = now
	return e.lim.Allow()
}

func (l *ipLimiter) middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ip, _, err := net.SplitHostPort(r.RemoteAddr)
		if err != nil {
			ip = r.RemoteAddr
		}
		if !l.allow(ip) {
			w.Header().Set("Retry-After", "60")
			writeErr(w, r, &apiError{http.StatusTooManyRequests, "rate_limited", "Слишком много попыток. Подождите минуту."})
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (l *ipLimiter) removeExpired(now time.Time) {
	for address, entry := range l.perIP {
		if now.Sub(entry.seen) > 10*time.Minute {
			delete(l.perIP, address)
		}
	}
}
