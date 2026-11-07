package agora

import (
	"strings"
	"testing"
	"time"
)

func TestUIDStableAndNonZero(t *testing.T) {
	a, b := UID("user-1"), UID("user-2")
	if a == 0 || b == 0 || a == b || a != UID("user-1") {
		t.Fatalf("uids: %d %d", a, b)
	}
}

func TestJoinBuildsV007Token(t *testing.T) {
	j, err := New("0123456789abcdef0123456789abcdef", "fedcba9876543210fedcba9876543210", time.Hour).Join("ch", "u")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(j.Token, "007") || j.UID != UID("u") || j.Channel != "ch" {
		t.Fatalf("join = %+v", j)
	}
}
