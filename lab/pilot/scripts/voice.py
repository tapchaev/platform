"""Carry only lesson 44's local Asterisk datagrams on the existing SSH session."""
import base64
import os
import selectors
import socket
import time

ports = {5070, *range(16000, 16012)}
peers = {}
events = selectors.DefaultSelector()
events.register(0, selectors.EVENT_READ)
pending = b''
print('ready', flush=True)
while True:
    for event, _ in events.select(2):
        if event.fd == 0:
            chunk = os.read(0, 32768)
            if not chunk:
                raise SystemExit
            *lines, pending = (pending + chunk).split(b'\n')
            for line in lines:
                tag, dest, encoded = line.split(b' ', 2)
                port = int(dest)
                if port not in ports:
                    continue
                if tag not in peers:
                    if len(peers) >= 64:
                        continue
                    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
                    s.bind(('127.0.0.1', 0))
                    s.connect(('127.0.0.1', port))
                    s.setblocking(False)
                    events.register(s, selectors.EVENT_READ, tag)
                    peers[tag] = s, time.monotonic()
                s, _ = peers[tag]
                peers[tag] = s, time.monotonic()
                try:
                    s.send(base64.b64decode(encoded))
                except OSError:
                    pass
        else:
            try:
                reply = event.fileobj.recv(8192)
            except OSError:
                continue
            print(event.data.decode('ascii'), base64.b64encode(reply).decode('ascii'), flush=True)
    for tag, (s, last) in list(peers.items()):
        if time.monotonic() - last > 720:
            events.unregister(s)
            s.close()
            del peers[tag]
