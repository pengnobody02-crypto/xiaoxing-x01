"""Project-local llama.cpp Vulkan binaries, Windows x64."""
from model import ROOT, download
from zipfile import ZipFile
from pathlib import Path
from shutil import copyfileobj
VERSION="b13599"
NAME=f"llama-{VERSION}-bin-win-vulkan-x64.zip"
URL=f"https://github.com/ggml-org/llama.cpp/releases/download/{VERSION}/{NAME}"
DIGEST="bd631a954325dc606e0ef02b56497c867284f08fd46d03393036392dd19cb822"
def install():
    archive=download(ROOT,NAME,[URL],31132018,DIGEST,workers=5,step=2097152)
    dest=ROOT/"bin"
    dest.mkdir(exist_ok=True)
    with ZipFile(archive) as z:
        for item in z.namelist():
            filename=Path(item).name
            if not filename.lower().endswith(('.dll','.txt','.md')) and filename!='llama-server.exe':continue
            with z.open(item) as src, (dest/filename).open('wb') as out:
                copyfileobj(src,out)
    if not (dest/'llama-server.exe').exists():raise RuntimeError(z.namelist())
if __name__=="__main__": install()
