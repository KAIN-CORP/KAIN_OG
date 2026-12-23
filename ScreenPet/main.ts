import {app,BrowserWindow,screen,Menu,Tray,nativeImage,ipcMain} from 'electron'
import {join} from 'node:path'
const test=process.argv.includes('--smoke')
if(test) app.setPath('userData',join(__dirname,'test-profile'))
if(!app.requestSingleInstanceLock()) app.quit()
let tray:Tray
app.whenReady().then(async()=>{
  const area=()=>screen.getPrimaryDisplay().workArea
  const win=new BrowserWindow({...area(),transparent:true,frame:false,show:false,
    alwaysOnTop:true,skipTaskbar:true,focusable:false,resizable:false,hasShadow:false,
    webPreferences:{preload:join(__dirname,'preload.js'),backgroundThrottling:false,sandbox:true,contextIsolation:true}})
  win.setIgnoreMouseEvents(true)
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  screen.on('display-metrics-changed',()=>win.setBounds(area()))
  const send=(...args:unknown[])=>win.webContents.send('pet',...args)
  const menu=Menu.buildFromTemplate([
    ...['Roam','Follow','Play','Sleep','Quiet'].map(label=>({label,click:()=>send(label)})),
    {type:'separator'}, {label:'Quit ScreenPet',click:()=>app.quit()}
  ])
  const pixels=Buffer.alloc(32*32*4)
  for(let y=0;y<32;y++) for(let x=0;x<32;x++){
    const d=(a:number,b:number)=>Math.hypot(Math.abs(x-15.5)-a,y-b)
    if(d(0,17)<14||d(10,7)<6)
      pixels.writeUInt32BE(d(6,15)<2||d(0,21)<3?0x242135ff:0x439effff,(32*y+x)*4)
  }
  tray=new Tray(nativeImage.createFromBitmap(pixels,{width:32,height:32}))
  tray.setToolTip('ScreenPet • Mochi')
  tray.setContextMenu(menu)
  tray.on('click',()=>tray.popUpContextMenu())
  ipcMain.on('menu',()=>tray.popUpContextMenu())
  let active=false
  ipcMain.on('interactive',(_,value)=>{active=value===true;win.setIgnoreMouseEvents(!active)})
  ipcMain.once('ready',()=>{
    win.showInactive()
    if(!test){
      const timer=setInterval(()=>{
        const p=screen.getCursorScreenPoint(), b=win.getBounds()
        send('cursor',p.x-b.x,p.y-b.y)
      },24)
      win.on('closed',()=>clearInterval(timer))
    }
  })
  win.on('closed',()=>app.quit())
  if(test)setTimeout(()=>app.exit(1),15000)
  await win.loadFile(join(__dirname,'../index.html'))
  if(test){
    const wait=(ms:number)=>new Promise(r=>setTimeout(r,ms))
    const js=(s:string)=>win.webContents.executeJavaScript(s)
    const pos=()=>js("document.querySelector('svg').getBoundingClientRect().x")
    const check=(pass:boolean,title:string,detail='')=>{if(!pass)throw Error(detail?`${title} (${detail})`:title);console.log('PASS',title)}
    await wait(500)
    check(win.isVisible()&&win.isAlwaysOnTop()&&!active,'visible, topmost, click-through')
    const x=await pos()
    send('Follow');send('cursor',100,100)
    await wait(700)
    const x2=await pos()
    check(x2<x,'chases cursor',`before=${x}, after=${x2}`)
    send('Sleep');await wait(300)
    send('cursor',await pos()+72,win.getBounds().height-145)
    await wait(200)
    check(active,'speech bubble accepts input')
    send('cursor',0,0);await wait(180)
    check(!active,'transparent area ignores input')
    send('cursor',await pos()+65,win.getBounds().height-32)
    await wait(150)
    check(active,'dog accepts input')
    send('cursor',0,0);await wait(150)
    check(!active,'background releases input')
    await js(`const dog=document.querySelector('svg')
      function mouse(type,x,y){dog.dispatchEvent(new MouseEvent(type,{clientX:x,clientY:y,bubbles:true}))}
      mouse('mousedown',dog.getBoundingClientRect().x+65,innerHeight-32)
      mouse('mousemove',260,150);mouse('mouseup',260,150)`)
    await wait(100)
    check(await js("dog.getBoundingClientRect().bottom<innerHeight-100"),'picked up')
    await wait(2200)
    check(await js("Math.abs(dog.getBoundingClientRect().bottom-innerHeight)<2"),'landed')
    app.exit(0)
  }
}).catch(e=>{console.error(e);app.exit(1)})


