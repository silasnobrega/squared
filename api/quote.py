"""Two quick questions, so the page can say what is really happening.
/api/quote?find=ADDRESS          -> {"at":[lon,lat]} or {"err":why}
/api/quote?house=ADDRESS&at=x,y  -> the measured house, or {"err":why}"""
import json, os, sys, traceback
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'house'))
import measure


def answer(q):
    if q.get('find'):
        at, err = measure.find(q['find'][:160])
        return dict(at=[round(v, 6) for v in at]) if at else dict(err=err)
    if q.get('house'):
        x, y = (float(v) for v in q.get('at', '').split(','))
        if not (-180 <= x <= -64 and 18 <= y <= 72):
            return dict(err='That address is outside the United States.')
        r = measure.house(q['house'][:160], (x, y))
        r.pop('scan', None)
        if q.get('points') == '0':  # most of the answer is the scan points, and only the quote page draws them
            r.pop('points', None)
        return r
    raise ValueError('nothing asked')


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        q = {k: v[0] for k, v in parse_qs(urlparse(self.path).query).items()}
        keep = 'no-store'
        try:
            code, out = 200, answer(q)
            if 'err' not in out:
                keep = 'public, max-age=3600, s-maxage=604800'  # the same house is instant the second time
        except ValueError:
            code, out = 400, dict(err='Type an address first.')
        except Exception:
            traceback.print_exc()
            code, out = 502, dict(err='The roof scan did not load. Please try again.')
        body = json.dumps(out, separators=(',', ':')).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Cache-Control', keep)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)
