"""Install local Windows x64 speech components. Python 3.11+; no global packages."""
from pathlib import Path
import argparse
import shutil
import tarfile
import urllib.request
from model import ROOT, download, checksum

VOICE = ROOT / 'voice'
VERSION = '2.0.4'
PACKAGES = {
    'sherpa-onnx-node': '0e843137db4beaf61519041dbb3e319055e1c5e6f89f89f47fe69f8f3a806c8a',
    'sherpa-onnx-win-x64': 'c06fd841b2b3c62b2c4f31b47a5262c4924d30872c2f4b6ba415f8cc40e44cee',
}
MODELS = [
    ('kws-models', 'sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20', 32885699,
     '68447f4fbc67e70eee3a93961f36e81e98f47aef73ce7e7ca00885c6cd3616a6'),
    ('asr-models', 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17', 163002883,
     '7d1efa2138a65b0b488df37f8b89e3d91a60676e416f515b952358d83dfd347e'),
    ('tts-models', 'kokoro-int8-multi-lang-v1_1', 147052523,
     '259c9c8bc906d6078e4e0570421885dabb68b539c2f970fcbb890a58eeaf3e9c'),
]

def extract(archive, top, dest):
    with tarfile.open(archive, 'r|*') as tar:
        for m in tar:
            if not m.isfile():
                continue
            rel = Path(m.name).relative_to(top)
            file = (dest / rel).resolve()
            if not file.is_relative_to(dest.resolve()):
                raise ValueError(m.name)
            file.parent.mkdir(exist_ok=True, parents=True)
            with tar.extractfile(m) as src, file.open('wb') as out:
                shutil.copyfileobj(src, out)

def install(wake_only=False):
    VOICE.mkdir(exist_ok=True, parents=True)
    for name, digest in (() if wake_only else PACKAGES.items()):
        filename = f'{name}-{VERSION}.tgz'
        archive = VOICE / filename
        if not archive.exists():
            url = f'https://registry.npmjs.org/{name}/-/{filename}'
            tmp = archive.with_suffix('.partial')
            with urllib.request.urlopen(url, timeout=75) as src, tmp.open('wb') as out:
                shutil.copyfileobj(src, out)
            if checksum(tmp) != digest:
                raise ValueError(filename)
            tmp.rename(archive)
        if checksum(archive) != digest:
            raise ValueError(filename)
        extract(archive, 'package', VOICE / 'node_modules' / name)
        print('installed', name)
    for tag, name, size, digest in MODELS:
        if wake_only and tag != 'kws-models':
            continue
        filename = name + '.tar.bz2'
        url = f'https://github.com/k2-fsa/sherpa-onnx/releases/download/{tag}/{filename}'
        archive = download(VOICE, filename, [url], size, digest, workers=6)
        extract(archive, name, VOICE / name)
        print('installed', name)

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--wake-only', action='store_true', help='Only add the keyword model to V0.7.')
    install(parser.parse_args().wake_only)
