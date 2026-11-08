// Package realtime pushes server events to connected apps over WebSocket.
//
// Protocol: server → client JSON frames {"type": "...", "data": {...}}.
// Client → server is only a WebRTC signal frame:
// {"type":"signal","callId","kind":"offer"|"answer"|"ice","sdp"?,"candidate"?}.
package realtime

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"sync"
	"time"

	"github.com/coder/websocket"
)

type Event struct {
	Type string `json:"type"`
	Data any    `json:"data,omitempty"`
}

type conn struct {
	send  chan []byte
	close context.CancelFunc
}

type Hub struct {
	mu    sync.RWMutex
	conns map[string]map[*conn]struct{}

	// OnPresence is called (outside the lock) when a user's first connection
	// opens (true) or their last one closes (false). Set before serving.
	OnPresence func(userID string, connected bool)
	// OnClient is called for each text frame from this user. Must not block.
	OnClient func(userID string, payload []byte)
}

func NewHub() *Hub { return &Hub{conns: map[string]map[*conn]struct{}{}} }

// Disconnect closes every socket of a user (e.g. after blocking).
func (h *Hub) Disconnect(userID string) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	for c := range h.conns[userID] {
		c.close()
	}
}

// Send delivers an event to every open connection of a user and returns how many
// got it. Never blocks: a connection with a full buffer drops the event (the app
// re-syncs over REST).
func (h *Hub) Send(userID string, ev Event) int {
	msg, err := json.Marshal(ev)
	if err != nil {
		slog.Error("marshal event", "err", err)
		return 0
	}
	h.mu.RLock()
	defer h.mu.RUnlock()
	n := 0
	for c := range h.conns[userID] {
		select {
		case c.send <- msg:
			n++
		default:
		}
	}
	return n
}

func (h *Hub) Online(userID string) bool {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.conns[userID]) > 0
}

// Serve upgrades the request and pumps events until the socket closes.
func (h *Hub) Serve(w http.ResponseWriter, r *http.Request, userID string) {
	// Origin check is skipped: mobile apps send no Origin, and auth is a bearer
	// token (not a cookie), so a foreign page cannot ride the user's session.
	ws, err := websocket.Accept(w, r, &websocket.AcceptOptions{InsecureSkipVerify: true})
	if err != nil {
		return
	}
	ws.SetReadLimit(1 << 16)
	ctx, cancel := context.WithCancel(r.Context())
	defer cancel()
	c := &conn{send: make(chan []byte, 32), close: cancel}
	h.add(userID, c)
	defer h.remove(userID, c)

	go func() {
		defer cancel()
		for {
			_, payload, err := ws.Read(ctx)
			if err != nil {
				return
			}
			if h.OnClient != nil && len(payload) > 0 {
				h.OnClient(userID, payload)
			}
		}
	}()

	ping := time.NewTicker(25 * time.Second)
	defer ping.Stop()
	for {
		select {
		case <-ctx.Done():
			ws.Close(websocket.StatusNormalClosure, "")
			return
		case msg := <-c.send:
			wctx, wcancel := context.WithTimeout(ctx, 10*time.Second)
			err := ws.Write(wctx, websocket.MessageText, msg)
			wcancel()
			if err != nil {
				return
			}
		case <-ping.C:
			pctx, pcancel := context.WithTimeout(ctx, 10*time.Second)
			err := ws.Ping(pctx)
			pcancel()
			if err != nil {
				return
			}
		}
	}
}

func (h *Hub) add(userID string, c *conn) {
	h.mu.Lock()
	first := len(h.conns[userID]) == 0
	if h.conns[userID] == nil {
		h.conns[userID] = map[*conn]struct{}{}
	}
	h.conns[userID][c] = struct{}{}
	h.mu.Unlock()
	if first && h.OnPresence != nil {
		h.OnPresence(userID, true)
	}
}

func (h *Hub) remove(userID string, c *conn) {
	h.mu.Lock()
	delete(h.conns[userID], c)
	last := len(h.conns[userID]) == 0
	if last {
		delete(h.conns, userID)
	}
	h.mu.Unlock()
	if last && h.OnPresence != nil {
		h.OnPresence(userID, false)
	}
}
