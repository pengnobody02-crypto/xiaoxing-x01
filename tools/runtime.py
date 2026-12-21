"""Install a checksum-verified, private Windows desktop runtime for X-01."""
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile
import hashlib
import shutil
from tempfile import TemporaryDirectory
import sys
ROOT = Path(__file__).resolve().parents[1]
def install(version):
    target = ROOT / 'runtime'
    if target.exists():
        raise SystemExit('runtime folder already present')
    base = f'https://github.com/electron/electron/releases/download/v{version}/'
    artifact = f'electron-v{version}-win32-x64.zip'
    print('Downloading', artifact, flush=True)
    # From electron's published npm package/checksums.json, for win32-x64 only.
    match = {'45.8.2':'995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3',
             '42.1.0':'0b03582d0a68dce8473fcc090114dabef7eaafd52b6d8cd2c85b000358c6af31',
             '39.2.7':'3464537fa4be6b7b073f1c9b694ac2eb1f632d6ec36f6eeac9e00d8a279f188c'}[version]
    with TemporaryDirectory(dir=ROOT / 'tools') as td:
        path = Path(td)/artifact
        for prefix in (base, f'https://npmmirror.com/mirrors/electron/{version}/'):
            try:
                with urlopen(prefix+artifact,timeout=35) as remote,path.open('wb') as output:
                    shutil.copyfileobj(remote,output,1024*1024)
                break
            except OSError as exc:
                print(str(exc), flush=True)
        else:
            raise SystemExit('Unable to retrieve runtime')
        with path.open('rb') as f:
            digest = hashlib.file_digest(f, 'sha256').hexdigest()
        if digest != match:
            raise ValueError('Archive SHA-256 mismatch')
        print('Verified',digest,flush=True)
        with ZipFile(path) as z:
            z.extractall(Path(td)/'runtime')
        (Path(td)/'runtime').rename(target)
if __name__=='__main__':
    install(sys.argv[1] if len(sys.argv)>1 else '45.8.2')
