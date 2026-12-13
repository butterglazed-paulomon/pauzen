import hashlib
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from ssl import PROTOCOL_TLS_SERVER, SSLContext

ROOT = Path(__file__).resolve().parent

CORE_FILES = [
    'index.html',
    'app.html',
    'logo.png',
    'src/main.js',
    'src/misc.js',
    'src/userland.js',
    'src/kernel.js',
    'src/lapse.js',
    'src/thread.js',
    'src/worker.js',
    'src/ps4/impl.js',
    'src/ps4/afterglow.js',
    'src/ps5/impl.js',
    'src/ps5/relapse.js',
]

OPTIONAL_FILES = [
    'src/ps4/payload.bin',
    'src/ps5/kexp.bin',
    'src/ps5/elfldr.elf',
    'src/ps5/pldmgr.elf',
]


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(65536), b''):
            h.update(chunk)
    return h.hexdigest()


def update_manifest():
    included_core = []
    included_optional = []
    missing_optional = []

    lines = [
        'CACHE MANIFEST',
        '# wobkot offline manifest',
        '',
    ]

    for rel in CORE_FILES:
        file_path = ROOT / rel
        if not file_path.is_file():
            raise FileNotFoundError(f'Missing core asset: {rel}')
        included_core.append(rel)
        lines.append(f'{rel} #{sha256_file(file_path)}')

    for rel in OPTIONAL_FILES:
        file_path = ROOT / rel
        if file_path.is_file():
            included_optional.append(rel)
            lines.append(f'{rel} #{sha256_file(file_path)}')
        else:
            missing_optional.append(rel)

    lines.extend([
        '',
        'NETWORK:',
        '*',
        '',
        'FALLBACK:',
        'index.html index.html',
        'app.html app.html',
        '',
    ])

    content = '\n'.join(lines)
    manifest_path = ROOT / 'cache.appcache'
    existing = manifest_path.read_text(encoding='utf-8') if manifest_path.is_file() else None
    if existing != content:
        manifest_path.write_bytes(content.encode('utf-8'))

    return included_core, included_optional, missing_optional


class OfflineRequestHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        '.appcache': 'text/cache-manifest',
        '.elf': 'application/octet-stream',
        '.js': 'text/javascript',
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def _refresh_manifest_if_needed(self):
        if self.path.split('?', 1)[0] == '/cache.appcache':
            update_manifest()

    def do_GET(self):
        self._refresh_manifest_if_needed()
        super().do_GET()

    def do_HEAD(self):
        self._refresh_manifest_if_needed()
        super().do_HEAD()

    def end_headers(self):
        path = self.path.split('?', 1)[0].lower()
        if path == '/cache.appcache':
            self.send_header('Cache-Control', 'no-cache, must-revalidate')
            self.send_header('Pragma', 'no-cache')
            self.send_header('Expires', '0')
        elif path.endswith(('.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico')):
            self.send_header('Cache-Control', 'public, max-age=604800')
        else:
            self.send_header('Cache-Control', 'no-cache, must-revalidate')
        super().end_headers()


def print_manifest_summary(included_core, included_optional, missing_optional):
    print(f'Manifest ready: {len(included_core)} core files, {len(included_optional)} optional binaries cached.')
    if missing_optional:
        print(f'Optional binaries not present (skipped): {", ".join(missing_optional)}')


def main():
    summary = update_manifest()
    print_manifest_summary(*summary)

    if '--manifest' in sys.argv[1:]:
        return

    context = SSLContext(PROTOCOL_TLS_SERVER)
    context.load_cert_chain(str(ROOT / 'localhost.pem'))
    httpd = ThreadingHTTPServer(('0.0.0.0', 443), OfflineRequestHandler)
    httpd.socket = context.wrap_socket(httpd.socket, server_side=True)
    print('running server !!')
    httpd.serve_forever()


if __name__ == '__main__':
    main()
