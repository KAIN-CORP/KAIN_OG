import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

export async function modelFile(data?:ArrayBuffer){
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('studio',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('models')
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
  return new Promise<ArrayBuffer>((resolve,reject)=>{
    const tx=db.transaction('models',data?'readwrite':'readonly'), store=tx.objectStore('models')
    const req=data?store.put(data,'actor'):store.get('actor')
    tx.oncomplete=()=>{db.close();resolve(data||req.result)}
    tx.onabort=()=>{db.close();reject(tx.error)}
  })
}

export async function parseModel(data:ArrayBuffer){
  if(!data || data.byteLength>32*1024*1024 || new DataView(data).getUint32(0,true)!==0x46546c67)
    throw Error('Choose a binary .glb up to 32 MB.')
  const manager=new T.LoadingManager()
  manager.setURLModifier(url=>{
    if(!/^(blob:|data:)/.test(url)) throw Error('Embed textures and buffers inside the GLB.')
    return url
  })
  const gltf=await new GLTFLoader(manager).parseAsync(data,'')
  const box=new T.Box3().setFromObject(gltf.scene)
  const h=box.max.y-box.min.y
  if(!Number.isFinite(h)||h<=0)throw Error('No visible model in this file.')
  const center=box.getCenter(new T.Vector3())
  gltf.scene.position.sub(new T.Vector3(center.x,box.min.y,center.z))
  const group=new T.Group()
  group.scale.setScalar(1.82/h)
  group.add(gltf.scene)
  return {group,clips:gltf.animations}
}
