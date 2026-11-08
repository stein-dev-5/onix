package calls

import (
	"context"
	"encoding/json"
	"time"

	"onix/server/internal/model"
	"onix/server/internal/realtime"
)

// HandleFrame relays one WebRTC signal between the two participants of a live call.
// Anything else is ignored. The frame never reaches a third user.
func (s *Service) HandleFrame(userID string, payload []byte) {
	if len(payload) == 0 || len(payload) > 48_000 {
		return
	}
	var msg struct {
		Type      string          `json:"type"`
		CallID    string          `json:"callId"`
		Kind      string          `json:"kind"`
		SDP       string          `json:"sdp"`
		Candidate json.RawMessage `json:"candidate"`
	}
	if json.Unmarshal(payload, &msg) != nil || msg.Type != "signal" {
		return
	}
	if msg.Kind != "offer" && msg.Kind != "answer" && msg.Kind != "ice" {
		return
	}
	if len(msg.CallID) == 0 || len(msg.CallID) > 80 {
		return
	}
	if msg.Kind != "ice" && (msg.SDP == "" || len(msg.SDP) > 32_000) {
		return
	}
	if msg.Kind == "ice" && (len(msg.Candidate) == 0 || len(msg.Candidate) > 4_000 || string(msg.Candidate) == "null") {
		return
	}

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	call, err := s.store.CallByID(ctx, msg.CallID)
	if err != nil {
		return
	}
	if call.Status != model.CallRinging && call.Status != model.CallActive {
		return
	}
	var peer string
	switch userID {
	case call.ClientID:
		peer = call.OperatorID
	case call.OperatorID:
		peer = call.ClientID
	default:
		return
	}

	data := map[string]any{"callId": call.ID, "kind": msg.Kind, "from": userID}
	if msg.Kind == "ice" {
		data["candidate"] = msg.Candidate
	} else {
		data["sdp"] = msg.SDP
	}
	s.hub.Send(peer, realtime.Event{Type: "signal", Data: data})
}
