import {contextBridge,ipcRenderer} from 'electron'
contextBridge.exposeInMainWorld('pet',{
  listen:(fn:Function)=>ipcRenderer.on('pet',(_, ...args)=>fn(...args)),
  interactive:(value:boolean)=>ipcRenderer.send('interactive',value),
  menu:()=>ipcRenderer.send('menu'),
  ready:()=>ipcRenderer.send('ready')
})
