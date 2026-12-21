const {contextBridge,ipcRenderer}=require('electron')
const commands=['mode','quit','minimize','fullscreen','save','passthrough','move-start','move-end','ready','menu','pet-size','pin','error','benchmark']
contextBridge.exposeInMainWorld('star',{
  video:on=>ipcRenderer.invoke('video',on===true),
  load:()=>ipcRenderer.invoke('load'),
  send:(action,value)=>{if(commands.includes(action)) ipcRenderer.send('control',action,value)},
  listen:fn=>ipcRenderer.on('desktop',(_evt,action,value)=>fn(action,value))
})
