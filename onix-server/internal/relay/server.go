// Package relay hosts the optional authenticated TURN fallback for WebRTC.
package relay

import (
	"fmt"
	"github.com/pion/turn/v5"
	"net"
)

// Start listens on UDP and TCP 3478 and allocates UDP relay ports 49160–49260.
// An empty publicIP disables the built-in server, allowing an external TURN provider.
func Start(publicIP, username, password string) (*turn.Server, error) {
	if publicIP == "" {
		return nil, nil
	}
	ip := net.ParseIP(publicIP)
	if ip == nil || username == "" || password == "" {
		return nil, fmt.Errorf("TURN_PUBLIC_IP and TURN credentials must be configured")
	}
	udp, err := net.ListenPacket("udp4", ":3478")
	if err != nil {
		return nil, err
	}
	tcp, err := net.Listen("tcp4", ":3478")
	if err != nil {
		udp.Close()
		return nil, err
	}
	routes := &localRoutes{publicIP: ip, ports: make(map[int]bool)}
	generator := func() *mappedGenerator {
		return &mappedGenerator{RelayAddressGeneratorPortRange: &turn.RelayAddressGeneratorPortRange{RelayAddress: ip, Address: "0.0.0.0", MinPort: 49160, MaxPort: 49260}, routes: routes}
	}
	allow := func(_ net.Addr, peer net.IP) bool {
		return peer.IsGlobalUnicast() && !peer.IsPrivate() && !peer.IsLoopback() && !peer.IsLinkLocalUnicast()
	}
	const realm = "fenix"
	key := turn.GenerateAuthKey(username, realm, password)
	server, err := turn.NewServer(turn.ServerConfig{
		Realm:             realm,
		AuthHandler:       func(a *turn.RequestAttributes) (string, []byte, bool) { return a.Username, key, a.Username == username },
		PacketConnConfigs: []turn.PacketConnConfig{{PacketConn: udp, RelayAddressGenerator: generator(), PermissionHandler: allow}},
		ListenerConfigs:   []turn.ListenerConfig{{Listener: tcp, RelayAddressGenerator: generator(), PermissionHandler: allow}},
	})
	if err != nil {
		udp.Close()
		tcp.Close()
	}
	return server, err
}
