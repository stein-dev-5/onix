// Package push sends Firebase Cloud Messaging notifications (incoming calls etc.).
package push

import (
	"context"
	"log/slog"
	"time"

	firebase "firebase.google.com/go/v4"
	"firebase.google.com/go/v4/messaging"
	"google.golang.org/api/option"
)

type TokenSource interface {
	DeviceTokens(ctx context.Context, userID string) ([]string, error)
	DeleteDevice(ctx context.Context, token string) error
	NativeCallDeviceTokens(ctx context.Context, userID string) ([]string, error)
}

type Sender struct {
	client *messaging.Client // nil = push disabled
	tokens TokenSource
}

// New returns a Sender; with an empty credentials path push is a no-op.
func New(ctx context.Context, credentialsFile string, tokens TokenSource) (*Sender, error) {
	s := &Sender{tokens: tokens}
	if credentialsFile == "" {
		slog.Warn("push disabled: FIREBASE_CREDENTIALS_FILE is not set")
		return s, nil
	}
	app, err := firebase.NewApp(ctx, nil, option.WithCredentialsFile(credentialsFile))
	if err != nil {
		return nil, err
	}
	if s.client, err = app.Messaging(ctx); err != nil {
		return nil, err
	}
	return s, nil
}

// Notify sends a high-priority notification (title/body shown by the OS when the
// app is in the background) plus a data payload the app uses to route the tap.
// Android shows it in the "calls" channel the app creates on startup.
// Returns how many devices accepted the message.
func (s *Sender) Notify(ctx context.Context, userID, title, body string, data map[string]string, ttl time.Duration) int {
	if s.client == nil {
		return 0
	}
	tokens, err := s.tokens.DeviceTokens(ctx, userID)
	if err != nil || len(tokens) == 0 {
		return 0
	}
	native, err := s.tokens.NativeCallDeviceTokens(ctx, userID)
	if err != nil {
		slog.Error("native push targets", "err", err)
		return 0
	}
	nativeSet := map[string]bool{}
	for _, token := range native {
		nativeSet[token] = true
	}
	total := 0
	// Keep old APKs on visible notification messages. Only opted-in APKs receive
	// data-only call messages; Android must deliver them to the native FCM service.
	for _, nativeGroup := range []bool{false, true} {
		if data["type"] == "call.dismiss" && !nativeGroup {
			continue
		}
		group := []string{}
		for _, token := range tokens {
			if nativeSet[token] == nativeGroup {
				group = append(group, token)
			}
		}
		if len(group) == 0 {
			continue
		}
		total += s.send(ctx, group, title, body, data, ttl, nativeGroup)
	}
	return total
}

func (s *Sender) send(ctx context.Context, tokens []string, title, body string, data map[string]string, ttl time.Duration, native bool) int {
	msg := callMessage(tokens, title, body, data, ttl, native)
	res, err := s.client.SendEachForMulticast(ctx, msg)
	if err != nil {
		slog.Error("fcm send", "err", err)
		return 0
	}
	for i, r := range res.Responses {
		if r.Error != nil && messaging.IsRegistrationTokenNotRegistered(r.Error) {
			_ = s.tokens.DeleteDevice(ctx, tokens[i])
		}
	}
	return res.SuccessCount
}

func callMessage(tokens []string, title, body string, data map[string]string, ttl time.Duration, native bool) *messaging.MulticastMessage {
	msg := &messaging.MulticastMessage{
		Tokens:       tokens,
		Data:         data,
		Notification: &messaging.Notification{Title: title, Body: body},
		Android: &messaging.AndroidConfig{
			Priority: "high",
			TTL:      &ttl,
			Notification: &messaging.AndroidNotification{
				ChannelID:    "calls",
				Priority:     messaging.PriorityMax,
				DefaultSound: true,
				Visibility:   messaging.VisibilityPublic,
			},
		},
		APNS: &messaging.APNSConfig{
			Headers: map[string]string{"apns-priority": "10"},
			Payload: &messaging.APNSPayload{Aps: &messaging.Aps{Sound: "default"}},
		},
	}
	if data["type"]!="call.incoming" && data["type"]!="call.dismiss" {msg.Android.Notification.ChannelID="messages"}
 if native && (data["type"] == "call.incoming" || data["type"] == "call.dismiss") {
		msg.Notification = nil
		msg.Android.Notification = nil
	}
	return msg
}

// Enabled reports whether FCM credentials are configured.
func (s *Sender) Enabled() bool { return s.client != nil }

// CanWakeNative keeps explicitly online Android specialists reachable while asleep.
func (s *Sender) CanWakeNative(ctx context.Context, userID string) (bool, error) {
	if !s.Enabled() {
		return false, nil
	}
	tokens, err := s.tokens.NativeCallDeviceTokens(ctx, userID)
	return len(tokens) > 0, err
}
