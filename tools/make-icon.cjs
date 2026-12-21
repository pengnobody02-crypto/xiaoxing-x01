// Original vector app icon. Run inside the packaged renderer during a local build.
const fs=require('node:fs'),path=require('node:path')
module.exports=async function exportIcon(wc){
  const data=await wc.executeJavaScript(`(()=>{
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">'+
    '<defs><linearGradient id="p" x2="0.3" y2="1"><stop stop-color="#ffffff"/><stop offset="1" stop-color="#b5d4ff"/></linearGradient>'+
    '<linearGradient id="b" x2=".5" y2="1"><stop stop-color="#497ef9"/><stop offset="1" stop-color="#1f53d8"/></linearGradient></defs>'+
    '<rect x="2" y="2" width="252" height="252" rx="64" fill="url(#b)"/>'+
    '<path d="M66 91Q35 71 69 21Q113 69 82 89M176 85Q197 49 234 74Q215 115 184 99" stroke="white" fill="#9cbfff" stroke-width="8" stroke-linejoin="round"/>'+
    '<path d="M130 91Q130 55 153 47" stroke="white" stroke-width="7" fill="none"/><circle cx="153" cy="47" r="11" fill="#afedff"/>'+
    '<rect x="24" y="73" width="208" height="149" rx="61" fill="url(#p)"/><rect x="35" y="83" width="186" height="126" rx="52" fill="#122342"/>'+
    '<g stroke="#8ce9ff" stroke-width="9" fill="none"><ellipse cx="86" cy="143" rx="18" ry="23"/><ellipse cx="170" cy="143" rx="18" ry="23"/></g>'+
    '<path d="M119 159Q128 171 137 159" stroke="#8ce9ff" stroke-linecap="round" stroke-width="6" fill="none"/>'+
    '<g fill="#ffffff"><path d="M92 128l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"/><path d="M176 128l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"/></g></svg>'
    return new Promise((ok,bad)=>{
      const img=new Image()
      img.onload=()=>{const c=document.createElement("canvas");c.width=c.height=256;c.getContext('2d').drawImage(img,0,0);ok(c.toDataURL())}
      img.onerror=()=>bad('icon svg error')
      img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
    })
  })()`)
  const dir=path.resolve(__dirname,'../app'),file=Buffer.from(data.split(',')[1],'base64')
  const b=Buffer.alloc(22);b.writeUInt16LE(1,2);b.writeUInt16LE(1,4);b.writeUInt16LE(1,10);b.writeUInt16LE(32,12)
  b.writeUInt32LE(file.length,14);b.writeUInt32LE(b.length,18)
  fs.writeFileSync(path.join(dir,'star.png'),file)
  fs.writeFileSync(path.join(dir,'star.ico'),Buffer.concat([b,file]))
}
