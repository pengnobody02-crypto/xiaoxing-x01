"""Download checksum-verified files for X-01. No account or global installation."""
from pathlib import Path
import concurrent.futures as cf
import hashlib
import math
import time
import urllib.request as http

ROOT = Path(__file__).resolve().parents[1] / "local-ai"
FILENAME = 'Qwen3-4B-Instruct-2507-Q4_K_M.gguf'
SIZE = 2497281120
DIGEST = '3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597'
SOURCES = [
    'https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/main/Qwen3-4B-Instruct-2507-Q4_K_M.gguf',
    'https://modelscope.cn/models/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/master/Qwen3-4B-Instruct-2507-Q4_K_M.gguf',
]
def checksum(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f,"sha256").hexdigest()

def download(folder, name, sources, size, digest, workers=12, step=4194304):
    folder.mkdir(parents=True,exist_ok=True)
    dest=folder/name
    if dest.exists():
        if checksum(dest)!=digest: raise ValueError("Existing file differs: "+name)
        return dest
    staging=folder/(name+".chunks")
    staging.mkdir(exist_ok=True)
    def part(i):
        p=staging/str(i)
        start=i*step; end=min(start+step,size)-1
        want=end-start+1
        if p.is_file() and p.stat().st_size==want: return p
        for attempt in range(10):
            try:
                req=http.Request(sources[(i+attempt)%len(sources)],headers={'Range':f'bytes={start}-{end}','User-Agent':'X01Installer/0.5','Accept-Encoding':'identity'})
                with http.urlopen(req,timeout=38) as response:
                    if response.headers.get('Content-Range')!=f'bytes {start}-{end}/{size}':
                        raise ValueError("invalid range")
                    buf=response.read(want)
                    if len(buf)!=want:raise ValueError("incomplete range")
                p.write_bytes(buf)
                return p
            except Exception as err:
                if attempt>1: print("range",i,"retry",attempt,str(err)[:90],flush=True)
                time.sleep(min(4,attempt*.4))
        raise OSError(f'Failed range {i}, rerun to resume')
    n=math.ceil(size/step)
    with cf.ThreadPoolExecutor(workers) as pool:
        for i,future in enumerate(cf.as_completed([pool.submit(part,i) for i in range(n)])):
            future.result()
            if i%12==0: print(name,i+1,'/',n,flush=True)
    tmp=folder/(name+'.partial')
    with tmp.open('wb') as f:
        for i in range(n):f.write((staging/str(i)).read_bytes())
    if checksum(tmp)!=digest: raise ValueError("SHA-256 mismatch")
    tmp.rename(dest)
    for i in range(n):(staging/str(i)).unlink()
    staging.rmdir()
    print('verified',dest.name,digest,flush=True)
    return dest
if __name__=='__main__':
    download(ROOT,FILENAME,SOURCES,SIZE,DIGEST)
