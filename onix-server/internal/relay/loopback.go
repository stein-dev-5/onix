package relay

import (
	"github.com/pion/turn/v5"
	"net"
	"sync"
)

// Relay allocations on this host must be able to reach one another even when
// the upstream router cannot hairpin packets sent to its own public IP.
// Only active local allocations are mapped; other destinations are untouched.
type localRoutes struct {
	sync.RWMutex
	publicIP net.IP
	ports    map[int]bool
}

type mappedGenerator struct {
	*turn.RelayAddressGeneratorPortRange
	routes *localRoutes
}

func (g *mappedGenerator) AllocatePacketConn(conf turn.AllocateListenerConfig) (net.PacketConn, net.Addr, error) {
	conn, addr, err := g.RelayAddressGeneratorPortRange.AllocatePacketConn(conf)
	if err != nil {
		return nil, nil, err
	}
	port := addr.(*net.UDPAddr).Port
	g.routes.Lock()
	g.routes.ports[port] = true
	g.routes.Unlock()
	return &mappedPacketConn{PacketConn: conn, routes: g.routes, port: port}, addr, nil
}

type mappedPacketConn struct {
	net.PacketConn
	routes *localRoutes
	port   int
	once   sync.Once
}

func (c *mappedPacketConn) WriteTo(data []byte, addr net.Addr) (int, error) {
	if udp, ok := addr.(*net.UDPAddr); ok && udp.IP.Equal(c.routes.publicIP) {
		c.routes.RLock()
		local := c.routes.ports[udp.Port]
		c.routes.RUnlock()
		if local {
			addr = &net.UDPAddr{IP: net.IPv4(127, 0, 0, 1), Port: udp.Port}
		}
	}
	return c.PacketConn.WriteTo(data, addr)
}

func (c *mappedPacketConn) ReadFrom(data []byte) (int, net.Addr, error) {
	n, addr, err := c.PacketConn.ReadFrom(data)
	if udp, ok := addr.(*net.UDPAddr); ok && udp.IP.IsLoopback() {
		c.routes.RLock()
		local := c.routes.ports[udp.Port]
		c.routes.RUnlock()
		if local {
			addr = &net.UDPAddr{IP: c.routes.publicIP, Port: udp.Port}
		}
	}
	return n, addr, err
}

func (c *mappedPacketConn) Close() error {
	c.once.Do(func() { c.routes.Lock(); delete(c.routes.ports, c.port); c.routes.Unlock() })
	return c.PacketConn.Close()
}
