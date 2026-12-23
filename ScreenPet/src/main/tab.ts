import {spawn} from 'node:child_process'
import {screen,BrowserWindow} from 'electron'
import {createInterface} from 'node:readline'
import {isBlockedWindow} from './safety'
import type {AppSettings} from '../shared/types'

import koffi from 'koffi'
const user32=koffi.load('user32.dll')
const foreground=user32.func('uintptr_t __stdcall GetForegroundWindow()')
export const activateWindow=user32.func('int __stdcall SetForegroundWindow(uintptr_t hwnd)')
let previous=0
export function rememberWindow(win:BrowserWindow){
  const handle=Number(foreground())
  if(handle&&handle!==win.getNativeWindowHandle().readUInt32LE())previous=handle
}

// Keep the original UIA elements alive while the resident moves. Never send a global shortcut.
const script=String.raw`
$ErrorActionPreference='Stop'
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Active {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
}
"@
function fail($reason){ [Console]::WriteLine("FAIL "+$reason);exit 1 }
$hwnd=[Active]::GetForegroundWindow()
if($env:TEST_TAB_PID -and (Get-Process -Id ([int]$env:TEST_TAB_PID)).ProcessName -eq 'powershell'){$hwnd=(Get-Process -Id ([int]$env:TEST_TAB_PID)).MainWindowHandle}
if(!$env:TEST_TAB_PID -and $hwnd.ToInt64() -ne [int64]$env:TENANT_TARGET){fail 'Window changed. Cancelled.'}
$root=[Windows.Automation.AutomationElement]::FromHandle($hwnd)
$processId=$root.Current.ProcessId
$name=(Get-Process -Id $processId).ProcessName
if($env:TEST_TAB_PID){
  if($processId -ne [int]$env:TEST_TAB_PID){fail ('Test window lost focus. Foreground process '+$name)}
}elseif($name -notin @('msedge','chrome','brave','firefox')){fail 'Focus a supported browser first.'}
$title=$root.Current.Name
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
[Console]::WriteLine((@{title=$title;app=$name}|ConvertTo-Json -Compress))
if([Console]::ReadLine() -ne 'locate'){exit}
function controls($parent,$type){
  $cond=[Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::ControlTypeProperty,$type)
  $parent.FindAll([Windows.Automation.TreeScope]::Descendants,$cond)
}
$walker=[Windows.Automation.TreeWalker]::ControlViewWalker
$button=$null
$selection=$null
if($env:TENANT_BUTTON -ne 'close'){
  $pattern=@{new='^New tab( |$)';reload='^(Refresh|Reload)( |$)';back='^Back( |$)';forward='^Forward( |$)'}[$env:TENANT_BUTTON]
  foreach($b in (controls $root ([Windows.Automation.ControlType]::Button))){
    if($b.Current.Name -notmatch $pattern -or !$b.Current.IsEnabled -or $b.Current.IsOffscreen){continue}
    $p=$walker.GetParent($b)
    while($p -and !$p.Equals($root) -and $p.Current.ControlType -ne [Windows.Automation.ControlType]::Document){$p=$walker.GetParent($p)}
    if(!$p -or !$p.Equals($root)){continue}
    if($button){fail 'Several buttons matched. Cancelled.'}
    $button=$b
  }
  if(!$button){fail 'No matching enabled toolbar button.'}
}else{
foreach($tab in (controls $root ([Windows.Automation.ControlType]::TabItem))){
  $p=$walker.GetParent($tab)
  while($p -and !$p.Equals($root) -and $p.Current.ControlType -ne [Windows.Automation.ControlType]::Document){$p=$walker.GetParent($p)}
  if(!$p -or !$p.Equals($root)){continue}
  $sel=$null
  if(!$tab.TryGetCurrentPattern([Windows.Automation.SelectionItemPattern]::Pattern,[ref]$sel) -or !$sel.Current.IsSelected){continue}
  foreach($b in (controls $tab ([Windows.Automation.ControlType]::Button))){
    if($b.Current.Name -match '^Close( tab)?( \(Ctrl\+W\))?$' -and !$b.Current.IsOffscreen -and $b.Current.IsEnabled){
      if($button){fail 'Ambiguous tab controls.'}
      $button=$b;$selection=$sel
    }
  }
}
}
if(!$button){fail 'The selected tab has no accessible close button.'}
for($attempt=0;$attempt -lt 3;$attempt++){
$rect=$button.Current.BoundingRectangle
if($rect.IsEmpty){fail 'Tab is hidden.'}
$invoke=$button.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern)
[Console]::WriteLine((@{x=[int]($rect.X+$rect.Width/2);y=[int]($rect.Y+$rect.Height/2)}|ConvertTo-Json -Compress))
if([Console]::ReadLine() -ne 'invoke'){exit}
if(($name -ne 'powershell' -and [Active]::GetForegroundWindow() -ne $hwnd) -or $root.Current.Name -ne $title -or ($selection -and !$selection.Current.IsSelected) -or $button.Current.IsOffscreen -or !$button.Current.IsEnabled){fail 'Target changed. Cancelled.'}
if(!$rect.Equals($button.Current.BoundingRectangle)){continue}
$invoke.Invoke()
if($env:TEST_TAB_PID -and $name -eq 'msedge' -and $env:TENANT_BUTTON -eq 'close'){
  Start-Sleep -Milliseconds 500
  if($root.Current.Name -eq $title -or $root.Current.Name -notmatch 'Tenant (First|Second)'){fail 'Expected the other disposable tab.'}
}
[Console]::WriteLine('INVOKED')
exit
}
fail 'Button kept moving.'
`
export async function tabAction(win:BrowserWindow,permissions:()=>AppSettings['permissions'],signal:AbortSignal,fixture?:number,preview=false,action="close"){
  const allowed=()=>permissions().windowControl&&permissions().mouse
  if(!allowed())throw Error('Enable Mouse and Window management in Permissions first.')
  rememberWindow(win)
  const target=previous
  if(win.isFocused()&&target)activateWindow(target)
  await new Promise(r=>setTimeout(r,260))
  signal.throwIfAborted()
  const child=spawn('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{
    windowsHide:true,env:{...process.env,TENANT_TARGET:String(target),TENANT_BUTTON:action,TEST_TAB_PID:fixture?String(fixture):''}
  })
  const stop=()=>{child.kill()}
  signal.addEventListener('abort',stop)
  const timeout=setTimeout(stop,16000)
  child.stderr.resume()
  child.stdin.on('error',()=>{})
  let title='',app=''
  try{
    for await(const line of createInterface({input:child.stdout})){
      signal.throwIfAborted()
      if(line.startsWith('FAIL '))throw Error(line.slice(5))
      if(line==='INVOKED')return action!=='close'?'Pressed the '+action+' button.':'Pressed the selected tab’s close button.'
      const data=JSON.parse(line)
      if(data.app){title=data.title;app=data.app}
      if(isBlockedWindow(title,app,permissions().blocklist))throw Error('That window is blocked.')
      if(data.app){child.stdin.write('locate\n');continue}
      const pt=screen.screenToDipPoint(data),bounds=win.getBounds()
      const x=pt.x-bounds.x,y=pt.y-bounds.y
      if(x<0||y<0||x>=bounds.width||y>=bounds.height||!win.isVisible())throw Error('Move the browser to the main display and show the tenant.')
      win.webContents.send('pet-event','climbAndClick',{x,y})
      await new Promise(r=>setTimeout(r,1320))
      signal.throwIfAborted()
      if(preview)return 'Pointed at the selected tab’s close button.'
      if(!allowed()||isBlockedWindow(title,app,permissions().blocklist))throw Error('Permissions changed.')
      child.stdin.write('invoke\n')
    }
    throw Error('Could not verify the tab. No shortcut was sent.')
  }finally{
    clearTimeout(timeout);signal.removeEventListener('abort',stop);stop()
  }

}
