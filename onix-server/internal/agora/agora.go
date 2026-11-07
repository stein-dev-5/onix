// Package agora builds short-lived RTC tokens. The App Certificate never leaves the server.
package agora

import (
	"hash/fnv"
	"time"

	rtc "github.com/AgoraIO/Tools/DynamicKey/AgoraDynamicKey/go/src/rtctokenbuilder2"

	"onix/server/internal/model"
)

type Tokens struct {
	appID, certificate string
	ttl                time.Duration
}

func New(appID, certificate string, ttl time.Duration) *Tokens {
	return &Tokens{appID: appID, certificate: certificate, ttl: ttl}
}

// UID maps our user id to a stable non-zero Agora uid.
func UID(userID string) uint32 {
	h := fnv.New32a()
	h.Write([]byte(userID))
	if v := h.Sum32() & 0x7fffffff; v != 0 {
		return v
	}
	return 1
}

func (t *Tokens) Join(channel, userID string) (*model.Join, error) {
	uid := UID(userID)
	secs := uint32(t.ttl.Seconds())
	token, err := rtc.BuildTokenWithUid(t.appID, t.certificate, channel, uid, rtc.RolePublisher, secs, secs)
	if err != nil {
		return nil, err
	}
	return &model.Join{
		AppID:     t.appID,
		Channel:   channel,
		UID:       uid,
		Token:     token,
		ExpiresAt: time.Now().Add(t.ttl).UnixMilli(),
	}, nil
}
