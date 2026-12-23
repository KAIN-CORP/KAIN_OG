// Minimal self-contained glTF fixture. Exercise the real Studio file input.
(()=>{
 const json=JSON.stringify({asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
 meshes:[{primitives:[{attributes:{POSITION:0}}]}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[-1,0,0],max:[1,2,0]}],
 buffers:[{byteLength:36}],bufferViews:[{buffer:0,byteLength:36}]})
 const bytes=new TextEncoder().encode(json.padEnd(Math.ceil(json.length/4)*4))
 const file=new ArrayBuffer(bytes.length+64)
 new Uint32Array(file,0,5).set([0x46546c67,2,file.byteLength,bytes.length,0x4e4f534a])
 new Uint8Array(file,20).set(bytes)
 new Uint32Array(file,20+bytes.length,2).set([36,0x004e4942])
 new Float32Array(file,28+bytes.length).set([-1,0,0,1,0,0,0,2,0])
 const dt=new DataTransfer()
 dt.items.add(new File([file],'sample.glb'))
 const el=document.querySelector('input[accept=".glb"]')
 el.files=dt.files
 el.dispatchEvent(new Event('change',{bubbles:true}))
})()
