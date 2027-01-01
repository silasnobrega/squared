"""The whole site on this computer: python tools/serve.py, then open http://localhost:3000"""
import os, sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, os.path.join(ROOT, 'api'))
import quote


class Site(SimpleHTTPRequestHandler):
    def do_GET(self):
        quote.handler.do_GET(self) if self.path.startswith('/api/quote') else super().do_GET()


ThreadingHTTPServer(('127.0.0.1', 3000), partial(Site, directory=os.path.join(ROOT, 'public'))).serve_forever()
