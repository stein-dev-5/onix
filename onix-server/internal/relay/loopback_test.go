package relay

import (
	"github.com/pion/turn/v5"
	"net"
	"testing"
	"time"
)

func TestLocalAllocationsDoNotRequireRouterHairpin(t *testing.T) {
	public := net.ParseIP("203.0.113.12")
	g := &mappedGenerator{RelayAddressGeneratorPortRange: &turn.RelayAddressGeneratorPortRange{RelayAddress: public, Address: "0.0.0.0", MinPort: 50000, MaxPort: 50100}, routes: &localRoutes{publicIP: public, ports: make(map[int]bool)}}
	if err := g.Validate(); err != nil {
		t.Fatal(err)
	}
	a, addrA, err := g.AllocatePacketConn(turn.AllocateListenerConfig{Network: "udp4"})
	if err != nil {
		t.Fatal(err)
	}
	defer a.Close()
	b, addrB, err := g.AllocatePacketConn(turn.AllocateListenerConfig{Network: "udp4"})
	if err != nil {
		t.Fatal(err)
	}
	defer b.Close()
	for _, pair := range []struct {
		from, to       net.PacketConn
		target, source net.Addr
	}{{a, b, addrB, addrA}, {b, a, addrA, addrB}} {
		pair.to.SetReadDeadline(time.Now().Add(time.Second))
		if _, err := pair.from.WriteTo([]byte("media"), pair.target); err != nil {
			t.Fatal(err)
		}
		data := make([]byte, 64)
		n, source, err := pair.to.ReadFrom(data)
		if err != nil {
			t.Fatal(err)
		}
		if string(data[:n]) != "media" || source.String() != pair.source.String() {
			t.Fatalf("unexpected payload/source: %q %s", data[:n], source)
		}
	}
	port := addrA.(*net.UDPAddr).Port
	a.Close()
	if g.routes.ports[port] {
		t.Fatal("closed allocation remains in route table")
	}
}
