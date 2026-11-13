package push

import (
	"testing"
	"time"
)

func TestIncomingTransportKeepsLegacyAPKsVisible(t *testing.T) {
	for _, native := range []bool{false, true} {
		data := map[string]string{"type": "call.incoming", "callId": "test", "expiresAt": "123"}
		msg := callMessage([]string{"token"}, "Звонок", "Клиент", data, 45*time.Second, native)
		if (msg.Notification == nil) != native || (msg.Android.Notification == nil) != native {
			t.Fatalf("wrong transport for native=%v", native)
		}
		if msg.Android.Priority != "high" || *msg.Android.TTL != 45*time.Second || msg.Data["expiresAt"] != "123" {
			t.Fatal("call delivery metadata lost")
		}
	}
}
func TestDismissIsSilentForNativeCalls(t *testing.T) {
	msg := callMessage([]string{"token"}, "", "", map[string]string{"type": "call.dismiss"}, time.Minute, true)
	if msg.Notification != nil || msg.Android.Notification != nil {
		t.Fatal("dismiss must not ring")
	}
}
func TestGeneralNotificationRemainsVisible(t *testing.T) {
	msg := callMessage([]string{"token"}, "Не в сети", "Пропущены вызовы", map[string]string{"type": "operator.auto_offline"}, time.Hour, true)
	if msg.Notification == nil || msg.Android.Notification == nil {
		t.Fatal("general notifications hidden")
	}
}
