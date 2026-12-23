const {contextBridge,ipcRenderer}=require('electron')
const commands=['open-chat','focus-finished','open-study','mode','quit','minimize','fullscreen','save','passthrough','move-start','move-end','ready','menu','pet-size','pin','error','benchmark']
contextBridge.exposeInMainWorld('star',{
  study:(action,data)=>ipcRenderer.invoke('study',action,data),
  chat:(action,data)=>ipcRenderer.invoke('chat',action,data),
  voice:(action,data)=>ipcRenderer.invoke('voice',action,data),
  audio:on=>ipcRenderer.invoke('audio',on===true),
  wake:on=>ipcRenderer.invoke('wake-access',on===true),
  keyword:(samples,reset)=>ipcRenderer.invoke('keyword',samples,reset===true),
  presence:personal=>ipcRenderer.invoke('presence',personal===true),
  video:on=>ipcRenderer.invoke('video',on===true),
  load:()=>ipcRenderer.invoke('load'),
  send:(action,value)=>{if(commands.includes(action)) ipcRenderer.send('control',action,value)},
  listen:fn=>ipcRenderer.on('desktop',(_evt,action,value)=>fn(action,value))
})
