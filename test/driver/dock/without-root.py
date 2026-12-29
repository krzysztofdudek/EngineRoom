#!/usr/bin/python3 -I
# Answers in the place of rootlesskit, which a Docker without rights asks once at its start how ports leave it. Here none does.
import http.server, json, socketserver, sys
class Answers(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        said = json.dumps({'apiVersion': '1.1.1', 'version': '2.0.0', 'stateDir': '/', 'childPID': 1, 'networkDriver': {'driver': 'none'}, 'portDriver': {'driver': 'builtin', 'protos': ['tcp', 'udp']}}).encode()
        self.send_response(200)
        self.send_header('Content-Length', str(len(said)))
        self.end_headers()
        self.wfile.write(said)
    def address_string(self): return ''
    def log_message(self, *_): pass
socketserver.UnixStreamServer(sys.argv[1], Answers).serve_forever()
