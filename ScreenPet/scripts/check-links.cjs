const {app,safeStorage}=require('electron')
const path=require('path')
const {DatabaseSync}=require('node:sqlite')
const dir=path.join(process.env.APPDATA,'screenpet')
app.setPath('userData',dir)
app.whenReady().then(async()=>{
 const db=new DatabaseSync(path.join(dir,'screenpet.sqlite'),{readOnly:true})
 const rows=db.prepare('SELECT provider,default_model,base_url,encrypted_key FROM api_keys WHERE enabled=1').all()
 const hosts={openai:'https://api.openai.com/v1',openrouter:'https://openrouter.ai/api/v1',ollama:'http://127.0.0.1:11434',anthropic:'https://api.anthropic.com/v1',gemini:'https://generativelanguage.googleapis.com/v1beta',elevenlabs:'https://api.elevenlabs.io/v1'}
 await Promise.all(Object.entries(hosts).map(async([provider,base])=>{
 try{
 const row=rows.find(r=>r.provider===provider&&r.base_url===base)
 const key=row?.encrypted_key?.startsWith('dpapi:')?safeStorage.decryptString(Buffer.from(row.encrypted_key.slice(6),'base64')):''
 const headers=key?provider==='elevenlabs'?{'xi-api-key':key}:provider==='gemini'?{'x-goog-api-key':key}:provider==='anthropic'?{'x-api-key':key,'anthropic-version':'2023-06-01'}:{Authorization:'Bearer '+key}:{}
 const get=(p,opts={})=>fetch(base+p,{signal:AbortSignal.timeout(30000),redirect:'error',headers,...opts})
 const local=provider==='ollama'
 const res=await get(local?'/api/tags':provider==='openrouter'&&key?'/key':'/models')
 console.log(provider,key?'authenticated request':'no key',res.status)
 if(!res.ok)return
 const data=provider==='openrouter'?(await (await get('/models')).json()):await res.json()
 const ids=(data.models||data.data||(Array.isArray(data)?data:[])).map(m=>m.id||m.name||m.model_id)
 if(row)console.log(provider,'saved model listed',ids.includes(row.default_model))
 if(local&&ids.includes('qwen2.5:1.5b')){
 const response=await get('/api/chat',{method:'POST',body:JSON.stringify({model:'qwen2.5:1.5b',messages:[{role:'user',content:'Reply with OK.'}],stream:false,options:{num_predict:8}})})
 console.log('local chat',response.status,!!(await response.json()).message?.content)
 }
 }catch(e){console.log(provider,e.name,e.cause?.code||'check failed')}
 }))
 db.close();app.quit()
})
