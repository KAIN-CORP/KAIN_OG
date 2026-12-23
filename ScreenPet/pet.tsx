import {useEffect,useRef} from 'react'
import {createRoot} from 'react-dom/client'
declare global {interface Window {pet:{
  listen(fn:(command:string,x:number,y:number)=>void):void
  interactive(active:boolean):void
  menu():void
  ready():void
}}}

function Mochi(){
  const ref=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const el=ref.current!, bubble=el.querySelector('button')!
    const floor=()=>innerHeight-120, edge=()=>innerWidth-144
    const clamp=(n:number,max:number)=>Math.max(0,Math.min(n,max))
    let x=edge()*.72,y=floor(),vx=0,vy=0,mx=-1,my=-1,dx=0,dy=0
    let mode='Roam',pose='walk',target=edge()*.3,dir=-1
    let drag=false,moved=false,air=false,active=false
    let last=performance.now(),sample=last,until=0,hide=0,rest=0
    let energy=85,mood=65,curiosity=60
    function say(line:string){
      bubble.textContent=line
      bubble.hidden=mode==='Quiet'
      hide=performance.now()+2800
    }
    function react(){
      mood=Math.min(100,mood+15)
      until=performance.now()+1700
      pose='happy'
      say(mood>85?'Best friends!':'More pats, please!')
    }
    bubble.onclick=()=>{bubble.hidden=true}
    el.oncontextmenu=e=>{e.preventDefault();window.pet.menu()}
    el.onmousedown=e=>{
      if(e.button!==0||bubble.contains(e.target as Node))return
      drag=true;moved=air=false
      dx=e.clientX-x;dy=e.clientY-y;vx=vy=0
      sample=performance.now();bubble.hidden=true
    }
    window.onmousemove=e=>{
      if(!drag)return
      const nx=clamp(e.clientX-dx,edge()),ny=clamp(e.clientY-dy,floor())
      if(!moved&&Math.hypot(nx-x,ny-y)<4)return
      moved=true
      const now=performance.now(),dt=Math.max(.012,(now-sample)/1000)
      vx=(nx-x)/dt;vy=(ny-y)/dt;sample=now
      x=nx;y=ny
    }
    function release(){
      if(!drag)return
      drag=false
      if(!moved&&y===floor()){react();return}
      if(performance.now()-sample>90)vx=vy=0
      vx=Math.max(-750,Math.min(750,vx));vy=Math.max(-600,Math.min(600,vy))
      air=true
    }
    window.onmouseup=release
    window.onblur=release
    window.pet.listen((cmd,a,b)=>{
      if(cmd==='cursor'){
        if(Math.hypot(a-mx,b-my)>12)curiosity=Math.min(100,curiosity+1)
        mx=a;my=b;return
      }
      mode=cmd;rest=until=0
      target=x>edge()/2?30:edge()-30
      say(({Roam:'Time for a stroll!',Follow:'Lead the way!',Sleep:'Zzz…',Play:'Zoomies!'} as Record<string,string>)[mode]||'')
    })
    say('Hi, I’m Mochi!')
    function frame(now:number){
      const dt=Math.min(.05,(now-last)/1000)
      last=now
      if(now>hide)bubble.hidden=true
      const night=new Date().getHours()<7||new Date().getHours()>=22
      energy=clamp(energy+dt*(pose==='sleep'?3:pose==='run'?-1:night?-.45:-.18),100)
      mood=Math.max(40,mood-dt*.09)
      curiosity=Math.max(10,curiosity-dt*.6)
      if(drag)pose='held'
      else if(air){
        pose='held';vy+=2100*dt;x+=vx*dt;y+=vy*dt
        if(x<0||x>edge())vx*=-.5
        if(y<0)vy=Math.abs(vy)
        if(y>=floor()){
          vy*=-.29;vx*=.6
          if(Math.abs(vy)<95){air=false;until=now+900;pose='sit'}
        }
      }else{
        y=floor()
        if(now>=until){
          if(mode==='Quiet'||mode==='Sleep')pose=mode==='Sleep'?'sleep':'sit'
          else if(mode==='Roam'&&energy<15){pose='sleep';until=now+22000}
          else{
            const follow=mode==='Follow'
            if(follow)target=clamp(mx-72,edge())
            const distance=target-x
            if(Math.abs(distance)<(follow?45:5)){
              pose='sit'
              if(follow)dir=mx>x+72?1:-1
              else if(mode==='Play'){target=x>edge()/2?10:edge()-10;pose='happy';until=now+450}
              else if(!rest)rest=now+2400+Math.random()*3500
              else if(now>rest){
                rest=0;pose='stretch';until=now+1000
                target=curiosity>80?clamp(mx-72,edge()):Math.random()*edge()
                curiosity*=.55
              }
            }else{
              rest=0;dir=Math.sign(distance)
              pose=mode==='Play'||follow&&Math.abs(distance)>240?'run':'walk'
              x+=dir*Math.min(Math.abs(distance),dt*(pose==='run'?345:58+mood*.33))
            }
          }
        }
      }
      x=clamp(x,edge());y=clamp(y,floor())
      el.style.transform='translate('+x+'px,'+y+'px)'
      el.dataset.pose=pose
      el.style.setProperty('--face',String(dir))
      el.style.setProperty('--wag',mode==='Quiet'?'0s':mood>80?'.18s':'.36s')
      const hit=drag||el.contains(document.elementFromPoint(mx,my))
      if(hit!==active){active=hit;window.pet.interactive(hit)}
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
    window.pet.ready()
  },[])
  return <div ref={ref} className="pet">
    <button hidden/>
    <svg width="144" height="120" viewBox="0 0 144 120" aria-label="Mochi" fill="#ed963f" stroke="#492e2b" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round">
      <ellipse className="shadow" cx="72" cy="114" rx="53" ry="5" fill="#281932" opacity=".2" stroke="none"/>
      <g className="dog">
        <g className="rear">
          <path className="tail" fill="#fff4db" d="M44 86C7 87 0 48 24 46C44 44 43 69 29 65Q25 63 26 59Q21 69 43 68Z"/>
          <path className="leg b" fill="#bd642d" d="M47 85v24q1 6 17 4l-1-28"/>
          <path className="leg a" fill="#bd642d" d="M92 85v24q1 6 16 4l-2-30"/>
          <path d="M108 68Q97 56 55 62C19 65 24 104 53 104H89Q112 104 108 68Z"/>
          <path fill="#fff3da" stroke="none" d="M49 94Q79 94 96 74L104 78Q105 105 64 102Z"/>
          <path className="leg a" d="M36 90l1 18q0 8 18 5q4-4-2-9l2-9"/>
          <path className="leg b" d="M77 91v18q0 7 18 4q4-4-2-9l2-13"/>
        </g>
        <path fill="#148d88" d="M68 64L82 93L111 71Z"/>
        <circle cx="85" cy="80" r="3" fill="#ffe08b" stroke="none"/>
        <g className="head">
          <path d="M61 39Q54 24 62 6Q66 1 86 20Q96 17 108 20Q126 1 130 10L131 40C151 86 46 89 58 46Z"/>
          <path fill="#a94e31" stroke="none" d="M66 31L65 14L78 24ZM116 24L125 15L126 32Z"/>
          <path fill="#fff3da" stroke="none" d="M59 50Q69 57 84 54Q98 39 112 53Q122 57 133 49C141 80 54 81 59 50"/>
          <path stroke="#fff3da" strokeWidth="5" d="M77 34l4-1m33 0 4 1"/>
          <g className="eyes" fill="#31232a"><ellipse cx="80" cy="45" rx="3" ry="4"/><ellipse cx="116" cy="45" rx="3" ry="4"/></g>
          <path className="closed" fill="none" d="M75 45q5 6 10 0m26 0q5 6 10 0"/>
          <path fill="#30212a" d="M93 51Q98 49 103 51Q99 59 93 51"/>
          <path className="tongue" fill="#ff8581" d="M93 60q5 16 11 0Z"/>
          <path fill="none" strokeWidth="2.6" d="M88 58q5 6 10-1q5 7 11 0"/>
        </g>
      </g>
    </svg>
  </div>
}
createRoot(document.getElementById('root')!).render(<Mochi/>)
