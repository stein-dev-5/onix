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

	OnPresence func(userID string, connected bool)

	OnClient func(userID string, payload []byte)
}

func NewHub() *Hub { return &Hub{conns: map[string]map[*conn]struct{}{}} }

func (h *Hub) Disconnect(userID string) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	for c := range h.conns[userID] {
		c.close()
	}
}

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

func (h *Hub) Serve(w http.ResponseWriter, r *http.Request, userID string) {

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
	h.pumpSocket(ctx, ws, c, ping)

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

func (h *Hub) pumpSocket(ctx context.Context, ws *websocket.Conn, connection *conn, ping *time.Ticker) {
	var stopped bool
	for !stopped {
		stopped = h.pumpSocketOnce(ctx, ws, connection, ping) != nil
	}

}

func writeSocketMessage(ctx context.Context, connection *websocket.Conn, message []byte) error {
	timeout, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	return connection.Write(timeout, websocket.MessageText, message)
}

func pingSocket(ctx context.Context, connection *websocket.Conn) error {
	timeout, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	return connection.Ping(timeout)
}

func (h *Hub) pumpSocketOnce(ctx context.Context, ws *websocket.Conn, connection *conn, ping *time.Ticker) error {
	var err error
	select {
	case <-ctx.Done():
		ws.Close(websocket.StatusNormalClosure, "")
		err = ctx.Err()
	case message := <-connection.send:
		err = writeSocketMessage(ctx, ws, message)
	case <-ping.C:
		err = pingSocket(ctx, ws)
	}
	return err
}
