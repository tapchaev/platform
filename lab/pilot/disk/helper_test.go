package main

import (
	"bytes"
	"github.com/kdomanski/iso9660"
	"golang.org/x/crypto/ssh"
	"io"
	"net"
	"os"
	"path/filepath"
	"testing"
)

func TestSeedsOnlyIncludeWhatTheGuestNeeds(t *testing.T) {
	for label, files := range map[string][]string{"cidata": {"meta-data", "network-config", "user-data"}, "student-key": {"setup.sh"}} {
		dir := t.TempDir()
		dst := filepath.Join(dir, label+".iso")
		for _, name := range append(files, "key", "unrelated.txt") {
			if err := os.WriteFile(filepath.Join(dir, name), []byte("новый файл "+name+"\n"), 0600); err != nil {
				t.Fatal(err)
			}
		}
		if err := seed(dir, label, dst); err != nil {
			t.Fatal(err)
		}
		if seed(dir, label, dst) == nil {
			t.Fatal("overwrote a seed")
		}
		f, err := os.Open(dst)
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		image, err := iso9660.OpenImage(f)
		if err != nil {
			t.Fatal(err)
		}
		if volume, err := image.Label(); err != nil || volume != label {
			t.Fatal(volume, err)
		}
		folder, err := image.RootDir()
		if err != nil {
			t.Fatal(err)
		}
		entries, err := folder.GetChildren()
		if err != nil || len(entries) != len(files) {
			t.Fatal(len(entries), err)
		}
		for i, e := range entries {
			content, err := io.ReadAll(e.Reader())
			if err != nil || e.Name() != files[i] || string(content) != "новый файл "+files[i]+"\n" {
				t.Fatal(e.Name(), err)
			}
		}
	}
}
func TestLocalGuestKey(t *testing.T) {
	dir := t.TempDir()
	key := func(name string) ssh.PublicKey {
		file := filepath.Join(dir, name)
		if err := makeKey(file); err != nil {
			t.Fatal(err)
		}
		first, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		if makeKey(file) == nil {
			t.Fatal("overwrote a key")
		}
		second, _ := os.ReadFile(file)
		if !bytes.Equal(first, second) {
			t.Fatal("key changed")
		}
		signer, err := ssh.ParsePrivateKey(first)
		if err != nil {
			t.Fatal(err)
		}
		return signer.PublicKey()
	}
	test := pin(filepath.Join(dir, "guest.host"))
	address := &net.TCPAddr{IP: net.IPv4(127, 0, 0, 1), Port: 48124}
	alice, bob := key("a"), key("b")
	if err := test(address.String(), address, alice); err != nil {
		t.Fatal(err)
	}
	address.Port = 48224
	if err := test(address.String(), address, alice); err != nil {
		t.Fatal(err)
	}
	if err := test(address.String(), address, bob); err == nil {
		t.Fatal("accepted a different guest")
	}
	if err := test(address.String(), address, alice); err != nil {
		t.Fatal(err)
	}
	if validSize(2, 11) || validSize(201, 15) || !validSize(30, 85) {
		t.Fatal("bad geometry")
	}
}
