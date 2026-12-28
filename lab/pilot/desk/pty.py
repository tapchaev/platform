"""Relay the fixed OpenSSH client through a resizable PTY. No local shell."""
import fcntl
import json
import os
import pty
import selectors
import signal
import struct
import sys
import termios

def resize(fd, cols, rows):
    fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', int(rows), int(cols), 0, 0))

def write_all(fd, packet):
    while packet:
        packet = packet[os.write(fd, packet):]

pid, master = pty.fork()
if pid == 0:
    resize(0, *sys.argv[1:3])
    os.execve('/usr/bin/ssh', ['ssh', *sys.argv[3:]], {
        'HOME': os.environ['HOME'], 'PATH': '/usr/bin:/bin', 'TERM': 'xterm-256color',
        'LANG': 'en_US.UTF-8', 'SSH_ASKPASS_REQUIRE': 'never'
    })

def exit_now(*_):
    raise SystemExit

signal.signal(signal.SIGTERM, exit_now)
poll = selectors.SelectSelector()
poll.register(master, selectors.EVENT_READ)
poll.register(0, selectors.EVENT_READ)
pending = b''
try:
    while True:
        for key, _ in poll.select():
            chunk = os.read(key.fd, 16384)
            if not chunk:
                sys.exit(0)
            if key.fd == master:
                write_all(1, chunk)
                continue
            pending += chunk
            while b'\n' in pending:
                line, pending = pending.split(b'\n', 1)
                item = json.loads(line)
                if 'data' in item:
                    write_all(master, item['data'].encode('utf-8', errors='replace'))
                else:
                    resize(master, item['cols'], item['rows'])
except OSError:
    pass
finally:
    os.close(master)
    try:
        os.kill(pid, signal.SIGHUP)
    except ProcessLookupError:
        pass
    os.waitpid(pid, 0)
