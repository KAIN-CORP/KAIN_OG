import {useEffect,useRef,useState} from 'react'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {modelFile,parseModel} from './model'

type Props={room?:boolean,action:string,model?:string,theme?:string,coat?:string,glasses?:boolean,light?:number}
const walnut=0x87533e, ink=0x253147, ivory=0xfff3dc, skin=0xc97e56
function block(parent:T.Object3D,c:number,x:number,y:number,z:number,w:number,h:number,d:number,r=.035){
  const obj=new T.Mesh(r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color:c}))
  obj.position.set(x,y,z);obj.castShadow=obj.receiveShadow=true;parent.add(obj);return obj
}
function node(parent:T.Object3D,x=0,y=0,z=0){
  const n=new T.Group();parent.add(n);n.position.set(x,y,z);return n
}
function oval(parent:T.Object3D,c:number,x:number,y:number,z:number,w:number,h:number,d:number){
  const o=new T.Mesh(new T.SphereGeometry(1,24,16),new T.MeshStandardMaterial({color:c,roughness:.72}))
  o.scale.set(w,h,d);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;parent.add(o);return o
}
function human(root:T.Group,props:Props){
  const hip=node(root,0,.87)
  const coat=new T.Color(props.coat||'#2376ea').getHex()
  const hair=0x211a24,face=0xe7a373
  block(hip,ink,0,.01,0,.44,.2,.3,.095)
  block(hip,coat,0,.25,0,.56,.57,.42,.16)
  oval(hip,coat,0,.47,-.12,.33,.16,.21)
  block(hip,coat,0,.08,.182,.33,.16,.09,.04)
  block(hip,ivory,0,.25,.214,.15,.025,.012).rotation.z=.38
  for(const s of [-1,1])block(hip,ivory,s*.09,.39,.206,.014,.14,.016).rotation.z=s*.11
  const head=node(hip,0,.743)
  oval(head,face,0,0,.01,.364,.34,.345)
  oval(head,hair,0,.10,-.09,.398,.345,.343)
  for(let i=-3;i<=3;i++){
    const y=.31-.019*i*i
    oval(head,hair,i*.097,y,.178-.014*i*i,.152,.115+.01*Math.sin(i*3),.19).rotation.z=.4*Math.cos(i)
  }
  oval(head,hair,-.095,.394,0,.215,.087,.17).rotation.z=.24
  oval(head,0xcd7856,0,-.07,.352,.033,.025,.025)
  const mouth=oval(head,0x702f31,0,-.145,.32,.064,.015,.016)
  const frames=node(head,0,0,.36)
  if(props.glasses!==false)block(frames,hair,0,.012,0,.1,.024,.024)
  const limbs=[-1,1].map(s=>{
    oval(head,face,s*.35,-.045,0,.064,.081,.059)
    oval(head,0xe38a71,s*.2,-.103,.284,.061,.025,.018)
    const eye=node(head,s*.143,.006,.327)
    oval(eye,0x211827,0,0,0,.042,.066,.027)
    oval(eye,0xffffff,.012,.021,.026,.014,.016,.009)
    block(head,hair,s*.142,.129,.303,.109,.023,.023,.01).rotation.z=-s*.1
    if(props.glasses!==false){
      const rim=new T.Mesh(new T.TorusGeometry(.123,.016,10,36),new T.MeshStandardMaterial({color:ink}))
      rim.position.x=s*.154;frames.add(rim)
      block(head,ink,s*.298,.011,.19,.025,.028,.35).rotation.y=-s*.12
    }
    const arm=node(hip,s*.305,.45),elbow=node(arm,0,-.31)
    block(arm,coat,0,-.135,0,.158,.37,.19,.07)
    block(elbow,coat,0,-.1,0,.14,.27,.15,.06)
    oval(elbow,face,0,-.27,0,.078,.093,.073)
    const thigh=node(hip,s*.119),knee=node(thigh,0,-.4)
    block(thigh,ink,0,-.2,0,.213,.52,.245,.07)
    block(knee,ink,0,-.19,0,.18,.45,.21,.065)
    block(knee,ivory,0,-.40,.05,.21,.14,.32,.055)
    return {eye,s,arm,elbow,thigh,knee}
  })
  return (pose:string,t:number,seat:number)=>{
    hip.position.y=.87-.24*seat+.009*Math.sin(t*3)
    hip.rotation.z=pose==='happy'?.22*Math.sin(t*7):0
    hip.rotation.x=pose==='stretch'?-.2:0
    if(pose==='happy')hip.position.y+=.14*Math.abs(Math.sin(t*7))
    const walk=/walk|run|climb/.test(pose),wave=pose==='wave'||pose==='happy'
    const asleep=pose==='sleep',talk=pose==='talk'
    head.rotation.y=asleep?0:.13*Math.sin(t*.91)
    head.rotation.z=wave?.105:Math.sin(t*.87)*.038
    head.rotation.x=asleep?.08:talk?.1*Math.sin(t*7):.04*Math.sin(t*2)
    mouth.scale.y=talk?.025+.023*Math.sin(t*19):.014
    if(walk)hip.position.y+=.04*Math.abs(Math.cos(t*8))
    for(const {eye,s,arm,elbow,thigh,knee} of limbs){
      eye.scale.y=asleep?.06:1-.95*Math.pow(Math.max(0,Math.sin(t*1.45)),140)
      const phase=t*(pose==='run'?13:8)
      const swing=walk?s*Math.sin(phase)*.56:0
      thigh.rotation.x=-seat*1.56-swing
      knee.rotation.x=seat*1.56+(walk?Math.max(0,-s*Math.cos(phase))*.83:0)
      arm.rotation.x=swing-seat*.44
      arm.rotation.z=s*.08
      elbow.rotation.x=-.19-seat*(1.04+.14*Math.sin(t*13+s))
      if(pose==='stretch'){arm.rotation.z=s*2.85;elbow.rotation.x=0}
      if(pose==='happy')arm.rotation.z=s*(1.6+.7*Math.sin(t*7))
      if(s===1&&wave){arm.rotation.z=2.35+.25*Math.sin(t*8);elbow.rotation.x=-.4}
      if(pose==='climb'){arm.rotation.z=s*1.37;knee.rotation.x=.8}
      if(s===1&&pose==='point'){arm.rotation.z=2.1;arm.rotation.x=0;elbow.rotation.x=0}
    }
  }
}
function apartment(scene:T.Scene,theme:string){
  const accent=theme==='Rose'?0xbc5b69:theme==='Dusk'?0x475694:0x257c77
  const wall=theme==='Dusk'?0x717799:theme==='Rose'?0xf5c8ba:0xbdd9c7
  for(let i=0;i<16;i++)block(scene,i%2?0xcd9466:0xdca676,-2.81+i*.375,-.09,0,.371,.18,4.2,.01)
  block(scene,wall,0,1.56,-2.1,6,3.12,.14)
  block(scene,ivory,-3,1.56,0,.12,3.12,4.22)
  block(scene,walnut,0,.09,-2,6,.17,.09)
  block(scene,ivory,-1.45,1.99,-1.98,2.26,1.55,.1)
  for(const i of [-1,1])for(const j of [-1,1])
    block(scene,theme==='Dusk'?0x384476:0x98d5ef,-1.45+i*.53,1.99+j*.36,-1.91,1,.66,.04)
  block(scene,walnut,-1.45,1.22,-1.86,2.49,.09,.34)
  block(scene,accent,-.47,.018,.43,3.4,.036,2.65)
  for(const i of [-1,1])block(scene,ivory,-.47,.04,.43+i*1.17,3.25,.01,.045)
  block(scene,walnut,-1.45,.85,-1.44,2.3,.13,.92)
  for(const x of [-2.42,-.48])for(const z of [-1.77,-1.1])block(scene,ink,x,.41,z,.085,.82,.085)
  block(scene,ink,-1.4,1.33,-1.56,1.05,.7,.09)
  block(scene,0x274764,-1.4,1.33,-1.505,.97,.61,.03)
  for(let j=0;j<5;j++)block(scene,j%2?0xffba72:0x63dfcb,-1.55+j*.03,1.53-j*.095,-1.48,.45-j%3*.1,.026,.01)
  block(scene,ivory,-1.4,.94,-1.125,.74,.05,.23)
  block(scene,walnut,1.83,.245,-.48,1.78,.46,2.92,.09)
  block(scene,walnut,1.83,.73,-1.9,1.8,1.43,.16)
  block(scene,ivory,1.83,.555,-.45,1.74,.25,2.76,.1)
  block(scene,0xffffff,1.83,.76,-1.42,1.16,.18,.56,.085)
  const quilt=block(scene,accent,1.83,.73,.06,1.81,.21,1.91,.1)
  const fold=block(scene,ivory,1.83,.83,-.78,1.83,.14,.25)
  block(scene,walnut,1.76,2.22,-1.96,1.31,1.05,.1)
  block(scene,ivory,1.76,2.22,-1.89,1.18,.92,.05)
  block(scene,0xff9951,1.76,2.25,-1.85,.59,.59,.055,.27)
  block(scene,walnut,.41,.37,-1.54,.59,.74,.6)
  block(scene,ink,.41,1,-1.54,.055,.52,.055)
  block(scene,0xffca73,.41,1.31,-1.54,.43,.36,.43,.1).material.emissive.setHex(0xff9034)
  const light=new T.PointLight(0xffb568,3,3);light.position.set(.41,1.28,-1.24);scene.add(light)
  block(scene,0xd57546,-2.51,.32,1.46,.52,.64,.52,.12)
  for(let i=-2;i<=2;i++)block(scene,i%2?0x439974:0x266958,-2.51+i*.13,.89,1.46,.18,.91-Math.abs(i)*.13,.19,.09).rotation.z=-i*.39
  const chair=node(scene,-1.4,0,-.45)
  block(chair,ink,0,.48,0,.74,.16,.68,.08)
  block(chair,ink,0,.92,.33,.72,.9,.15,.07)
  block(chair,accent,0,.97,.42,.62,.63,.07)
  block(chair,ink,0,.24,0,.11,.46,.11)
  for(let i=0;i<4;i++)block(node(chair),ink,0,.085,.17,.08,.09,.43).parent!.rotation.y=i*Math.PI/2
  return {chair,quilt,fold}
}

export function Loft(props:Props){
  const ref=useRef<HTMLCanvasElement>(null),live=useRef(props)
  const [error,setError]=useState('')
  live.current=props
  useEffect(()=>{
    const canvas=ref.current!,room=props.room
    let renderer:T.WebGLRenderer
    try{renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})}
    catch{setError('WebGL unavailable. Choose illustrated mode.');return}
    const scene=new T.Scene(),h=room?6.65:2.06,w=h*(room?1.24:1)
    const cam=new T.OrthographicCamera(-w/2,w/2,h/2,-h/2,.01,60)
    cam.position.set(room?4:0,room?7.8:1,13);cam.lookAt(0,room?1.17:1,0)
    renderer.setSize(room?620:256,room?500:256,false)
    renderer.shadowMap.enabled=!!room
    scene.add(new T.HemisphereLight(0xfffaff,0xffdac1,1.7))
    const sun=new T.DirectionalLight(0xffefd3,2.2);sun.position.set(4,7,4);sun.castShadow=true
    sun.shadow.mapSize.set(1024,1024);scene.add(sun)
    const flat=room?apartment(scene,props.theme||'') : null
    const actor=node(scene),body=node(actor),base=node(body)
    const animate=human(base,props)
    let disposed=false,mixer:T.AnimationMixer|undefined,clips:T.AnimationClip[]=[],playing:T.AnimationClip|undefined
    if(props.model)modelFile().then(parseModel).then(asset=>{
      if(disposed)return
      base.visible=false;body.add(asset.group)
      mixer=new T.AnimationMixer(asset.group);clips=asset.clips
      canvas.dataset.loaded='true'
    }).catch(()=>setError('Could not open GLB. Using built-in tenant.'))
    const chair=flat?.chair
    const clamp=T.MathUtils.clamp
    function move(x:number,z:number){
      if(!chair)return
      chair.position.set(clamp(x,-2.26,.34),0,clamp(z,-.5,1.45))
      localStorage.setItem('chair',JSON.stringify(chair.position.toArray()))
    }
    const positionChair=(event:Event)=>{
      if(!chair)return
      const direction=(event as CustomEvent).detail
      move(direction==='left'?-2.1:direction==='right'?.22:-1.4,direction==='desk'?-.45:.96)
    }
    canvas.addEventListener('chair',positionChair)
    if(chair){
      const [x,,z]=JSON.parse(localStorage.getItem('chair')||'[-1.4,0,-0.45]')
      move(x,z)
      const ray=new T.Raycaster(),floor=new T.Plane(new T.Vector3(0,1,0),0)
      const point=(e:PointerEvent)=>{
        const b=canvas.getBoundingClientRect()
        ray.setFromCamera(new T.Vector2((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2),cam)
        return ray.ray.intersectPlane(floor,new T.Vector3())
      }
      const delta=new T.Vector3()
      canvas.onpointerdown=e=>{
        const p=point(e)
        if(p&&ray.intersectObject(chair,true).length){
          delta.copy(chair.position).sub(p);canvas.setPointerCapture(e.pointerId);canvas.dataset.drag='yes'
        }
      }
      canvas.onpointermove=e=>{
        if(canvas.hasPointerCapture(e.pointerId)){
          const p=point(e)?.add(delta);if(p)move(p.x,p.z)
        }
      }
      canvas.onlostpointercapture=()=>delete canvas.dataset.drag
    }
    let last=0,raf=0,seat=0,lie=0,previous='',goal=new T.Vector3(0,0,1.65)
    actor.position.copy(room?goal:new T.Vector3())
    function draw(now:number){
      raf=requestAnimationFrame(draw)
      if(now-last<32)return
      if(!room&&canvas.closest<HTMLElement>('.pet')?.style.visibility==='hidden')return
      if(room&&live.current.action==='out'&&previous==='out'&&!canvas.dataset.drag&&now-last<200)return
      const dt=Math.min(.08,(now-last)/1000),t=now/1000;last=now
      let pose=live.current.action
      if(flat&&chair){
        const sit=pose==='sit'||pose==='code',sleep=pose==='sleep'
        if(pose==='out') actor.position.set(.14,0,1.54)
        if(pose!==previous){
          if(pose==='code')move(-1.4,-.45)
          previous=pose
        }
        actor.visible=pose!=='out'
        if(sit)goal.copy(chair.position)
        else if(sleep)goal.set(1.83,0,.21)
        else goal.set(.14,0,1.54)
        const diff=goal.clone().sub(actor.position),dist=diff.length()
        const walking=dist>.04
        seat=T.MathUtils.damp(seat,sit&&!walking?1:0,7,dt)
        lie=T.MathUtils.damp(lie,sleep&&!walking?1:0,5,dt)
        if(walking){
          if(lie<.12&&seat<.15){
            actor.rotation.y=Math.atan2(diff.x,diff.z)
            actor.position.addScaledVector(diff,Math.min(1,dt*2.2/dist))
          }
          pose='walk'
        }else actor.rotation.y=sit?Math.PI:0
        body.rotation.x=-lie*Math.PI/2
        body.position.y=.89*lie
        flat.quilt.scale.y=1+lie*1.45
        flat.quilt.position.y=.73+lie*.16;flat.fold.position.y=.83+lie*.29
        canvas.dataset.chair=chair.position.toArray().join(',')
        canvas.dataset.state=walking?'walk':lie>.94?'asleep':seat>.94?'seated':pose
      }else{
        actor.rotation.y=/walk|run/.test(pose)?1.05:0
        seat=T.MathUtils.damp(seat,pose==='sit'||pose==='type'?1:0,7,dt)
      }
      animate(pose,t,seat)
      if(mixer){
        const key=pose==='code'?'sit':pose==='run'?'walk':pose
        const next=clips.find(c=>c.name.toLowerCase().includes(key))||clips.find(c=>/idle/i.test(c.name))
        if(next!==playing){
          if(playing)mixer.clipAction(playing).fadeOut(.2)
          if(next)mixer.clipAction(next).reset().fadeIn(.2).play()
          playing=next
        }
        mixer.update(dt)
        if(room&&playing&&/sleep/i.test(playing.name))body.rotation.x=0
      }
      renderer.render(scene,cam)
    }
    raf=requestAnimationFrame(draw)
    return ()=>{
      canvas.removeEventListener('chair',positionChair)
      disposed=true;cancelAnimationFrame(raf)
      canvas.onpointerdown=canvas.onpointermove=canvas.onlostpointercapture=null
      scene.traverse(o=>{if(o instanceof T.Mesh){
        o.geometry.dispose()
        for(const m of [o.material].flat()){
          for(const v of Object.values(m))if(v instanceof T.Texture)v.dispose()
          m.dispose()
        }
      }})
      renderer.dispose()
    }
  },[props.room,props.theme,props.model,props.coat,props.glasses,props.light])
  return <><canvas ref={ref} className={props.room?'loft':'resident'}/>{error&&<small>{error}</small>}</>
}
