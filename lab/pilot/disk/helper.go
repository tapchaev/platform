// Portable operations for the local course package. This program is not a
// network service. The course chooses the machine, key and NAT port.
package main

import (
	"bytes"
	"crypto/ed25519"
	"crypto/rand"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"net"
	"os"
	"path/filepath"
	"strconv"
	"time"

	"github.com/kdomanski/iso9660"
	"golang.org/x/crypto/ssh"
)

func createFile(name string, write func(io.Writer) error) error {
	f, err := os.OpenFile(name, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		return err
	}
	err = write(f)
	if closeErr := f.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		os.Remove(name)
	}
	return err
}
func seed(dir, label, destination string) error {
	var names []string
	switch label {
	case "cidata":
		names = []string{"meta-data", "user-data", "network-config"}
	case "student-key":
		names = []string{"setup.sh"}
	default:
		return errors.New("unknown seed")
	}
	writer, err := iso9660.NewWriter()
	if err != nil {
		return err
	}
	defer writer.Cleanup()
	for _, name := range names {
		data, err := os.ReadFile(filepath.Join(dir, name))
		if err != nil {
			return err
		}
		if err = writer.AddFile(bytes.NewReader(data), name); err != nil {
			return err
		}
	}
	return createFile(destination, func(w io.Writer) error { return writer.WriteTo(w, label) })
}

func makeKey(name string) error {
	pub, priv, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		return err
	}
	key, err := ssh.MarshalPrivateKey(priv, "daymayr")
	if err != nil {
		return err
	}
	public, err := ssh.NewPublicKey(pub)
	if err != nil {
		return err
	}
	if err = createFile(name, func(w io.Writer) error { return pem.Encode(w, key) }); err != nil {
		return err
	}
	return createFile(name+".pub", func(w io.Writer) error { _, err := w.Write(ssh.MarshalAuthorizedKey(public)); return err })
}

// Pin one host key per VM, including across a switch from 22 to 2222.
// The peer is always a port forwarded to loopback by the local hypervisor.
func pin(file string) ssh.HostKeyCallback {
	return func(host string, remote net.Addr, key ssh.PublicKey) error {
		data, err := os.ReadFile(file)
		if os.IsNotExist(err) {
			err = createFile(file, func(w io.Writer) error { _, e := w.Write(ssh.MarshalAuthorizedKey(key)); return e })
			if err == nil {
				return nil
			}
			if !os.IsExist(err) {
				return err
			}
			data, err = os.ReadFile(file)
		}
		if err != nil {
			return err
		}
		expected, _, _, _, err := ssh.ParseAuthorizedKey(data)
		if err != nil {
			return err
		}
		return ssh.FixedHostKey(expected)(host, remote, key)
	}
}
func client(name, port string) (*ssh.Client, error) {
	p, err := strconv.Atoi(port)
	if err != nil || p < 1024 || p > 65535 {
		return nil, errors.New("bad port")
	}
	private, err := os.ReadFile(name)
	if err != nil {
		return nil, err
	}
	signer, err := ssh.ParsePrivateKey(private)
	if err != nil {
		return nil, err
	}
	addr := net.JoinHostPort("127.0.0.1", strconv.Itoa(p))
	socket, err := net.DialTimeout("tcp", addr, 3*time.Second)
	if err != nil {
		return nil, err
	}
	socket.SetDeadline(time.Now().Add(4 * time.Second))
	c, ch, req, err := ssh.NewClientConn(socket, addr, &ssh.ClientConfig{
		User: "student", Auth: []ssh.AuthMethod{ssh.PublicKeys(signer)}, HostKeyCallback: pin(name + ".host"),
		HostKeyAlgorithms: []string{ssh.KeyAlgoED25519, ssh.KeyAlgoECDSA256, ssh.KeyAlgoRSASHA512, ssh.KeyAlgoRSASHA256},
	})
	if err != nil {
		socket.Close()
		return nil, err
	}
	socket.SetDeadline(time.Time{})
	return ssh.NewClient(c, ch, req), nil
}

type packet struct {
	Rows, Cols int
	Data       *string
}

func validSize(rows, cols int) bool { return rows >= 2 && rows <= 200 && cols >= 12 && cols <= 500 }
func shell(session *ssh.Session, cols, rows int) error {
	if !validSize(rows, cols) {
		return errors.New("bad terminal size")
	}
	in, err := session.StdinPipe()
	if err != nil {
		return err
	}
	if err = session.RequestPty("xterm-256color", rows, cols, ssh.TerminalModes{ssh.ECHO: 1}); err != nil {
		return err
	}
	if err = session.Shell(); err != nil {
		return err
	}
	go func() {
		defer session.Close()
		decoder := json.NewDecoder(os.Stdin)
		for {
			var msg packet
			if decoder.Decode(&msg) != nil {
				return
			}
			if msg.Data != nil {
				if _, err := io.WriteString(in, *msg.Data); err != nil {
					return
				}
			} else if !validSize(msg.Rows, msg.Cols) || session.WindowChange(msg.Rows, msg.Cols) != nil {
				return
			}
		}
	}()
	return session.Wait()
}

// One local workstation stream through the pinned course SSH connection.
func workstation(conn *ssh.Client, dest string, input io.Reader, output io.Writer) error {
	switch dest {
	case "192.168.56.53:53", "192.168.56.53:445", "127.0.0.1:8846":
	default:
		return errors.New("unknown workstation service")
	}
	remote, err := conn.Dial("tcp", dest)
	if err != nil {
		return err
	}
	defer remote.Close()
	go func() {
		_, _ = io.Copy(remote, input)
		if half, ok := remote.(interface{ CloseWrite() error }); ok {
			half.CloseWrite()
		} else {
			remote.Close()
		}
	}()
	_, err = io.Copy(output, remote)
	return err
}
func remote(args []string) (error, bool) {
	conn, err := client(args[1], args[2])
	if err != nil {
		return err, true
	}
	defer conn.Close()
	if args[0] == "workstation" {
		return workstation(conn, args[3], os.Stdin, os.Stdout), false
	}
	session, err := conn.NewSession()
	if err != nil {
		return err, true
	}
	defer session.Close()
	session.Stdout = os.Stdout
	session.Stderr = os.Stderr
	if args[0] == "pty" {
		cols, _ := strconv.Atoi(args[3])
		rows, _ := strconv.Atoi(args[4])
		return shell(session, cols, rows), false
	}
	session.Stdin = os.Stdin
	return session.Run(args[3]), false
}
func helper(args []string) {
	var err error
	var offline bool
	switch {
	case len(args) == 2 && args[0] == "host" && args[1] == "windows-x64":
		var architecture string
		architecture, err = windowsHost()
		if err == nil {
			fmt.Println(architecture)
		}
	case len(args) == 2 && args[0] == "key":
		err = makeKey(args[1])
	case len(args) == 4 && args[0] == "seed":
		err = seed(args[1], args[2], args[3])
	case len(args) == 4 && (args[0] == "exec" || args[0] == "workstation"), len(args) == 5 && args[0] == "pty":
		err, offline = remote(args)
	default:
		err = errors.New("unknown operation")
	}
	if err == nil {
		return
	}
	if offline {
		fmt.Fprintln(os.Stderr, "SSH unavailable")
		os.Exit(255)
	}
	var exit *ssh.ExitError
	if errors.As(err, &exit) && exit.ExitStatus() > 0 {
		os.Exit(exit.ExitStatus())
	}
	fmt.Fprintln(os.Stderr, err)
	os.Exit(1)
}
