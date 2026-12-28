package main

import (
	"bytes"
	"io"
	"net"
	"os"
	"path/filepath"
	"testing"
	"time"

	"golang.org/x/crypto/ssh"
)

// A loopback SSH peer echoes data on direct-tcpip channels. It never dials a guest.
func TestWorkstation(t *testing.T) {
	dir := t.TempDir()
	key := filepath.Join(dir, "client")
	if err := makeKey(key); err != nil {
		t.Fatal(err)
	}
	file, err := os.ReadFile(key)
	if err != nil {
		t.Fatal(err)
	}
	signer, err := ssh.ParsePrivateKey(file)
	if err != nil {
		t.Fatal(err)
	}
	cfg := &ssh.ServerConfig{PublicKeyCallback: func(meta ssh.ConnMetadata, k ssh.PublicKey) (*ssh.Permissions, error) {
		if meta.User() != "student" || !bytes.Equal(k.Marshal(), signer.PublicKey().Marshal()) {
			return nil, os.ErrPermission
		}
		return nil, nil
	}}
	cfg.AddHostKey(signer)
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	go func() {
		raw, err := listener.Accept()
		if err != nil {
			return
		}
		defer raw.Close()
		raw.SetDeadline(time.Now().Add(10 * time.Second))
		peer, chans, requests, err := ssh.NewServerConn(raw, cfg)
		if err != nil {
			return
		}
		defer peer.Close()
		go ssh.DiscardRequests(requests)
		for ch := range chans {
			if ch.ChannelType() != "direct-tcpip" {
				ch.Reject(ssh.Prohibited, "not forwarding")
				continue
			}
			conn, req, err := ch.Accept()
			if err != nil {
				return
			}
			go ssh.DiscardRequests(req)
			io.Copy(conn, conn)
			conn.Close()
		}
	}()
	_, port, _ := net.SplitHostPort(listener.Addr().String())
	c, err := client(key, port)
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close()
	data := bytes.Repeat([]byte{0, 255, 1, 2, 3, 187}, 32768)
	for _, dest := range []string{"192.168.56.53:53", "192.168.56.53:445", "127.0.0.1:8846"} {
		var out bytes.Buffer
		if err := workstation(c, dest, bytes.NewReader(data), &out); err != nil || !bytes.Equal(data, out.Bytes()) {
			t.Fatalf("forward %s, %d bytes: %v", dest, out.Len(), err)
		}
	}
	if workstation(c, "127.0.0.1:22", bytes.NewReader(nil), io.Discard) == nil {
		t.Fatal("unlisted service")
	}
}
