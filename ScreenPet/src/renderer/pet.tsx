import {Loft} from './Loft'
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Avatar3D } from './Avatar3D';
import { BipedalDog } from './BipedalDog';

import type {
  Annotation,
  AppSettings,
  CharacterRigSpec,
  PendingConfirmation,
  PetPose,
  ScreenPetBridge,
  TypingSuggestion,
} from '../shared/types';

declare global {
  interface Window {
    pet: ScreenPetBridge;
  }
}

const POSE_CELL: Record<string, [number, number]> = {
  idle: [0, 0],
  walk: [1, 0],
  run: [1, 0],
  sit: [2, 0],
  sleep: [3, 0],
  talk: [0, 1],
  point: [1, 1],
  happy: [2, 1],
  sad: [3, 1],
};

function playAudioUrl(url: string, volume = 0.85): Promise<void> {
  return new Promise((resolve) => {
    const a = new Audio(url);
    a.volume = volume;
    a.onended = () => resolve();
    a.onerror = () => resolve();
    void a.play().catch(() => resolve());
  });
}

function TenantOverlay() {
  const petRef = useRef<HTMLDivElement>(null);
  const watchRef = useRef<HTMLDivElement>(null);
  const chatRef = useRef<HTMLDivElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  const suggRef = useRef<HTMLDivElement>(null);
  const doorRef = useRef<HTMLDivElement>(null);
  const focusRef = useRef<HTMLDivElement>(null);
  const ballRef = useRef<HTMLDivElement>(null);
  const [activity,setActivity]=useState('out')
  const modern=useRef(true)
  const roomRef = useRef<HTMLDivElement>(null);

  const [settings, setSettings] = useState<AppSettings | null>(null);
  const lastRequest=useRef(Date.now())
  useEffect(()=>{
    if(!settings?.look.routineEnabled||settings.look.illustrated||!settings.look.showRoom)return
    const timer=setInterval(()=>{
      if(Date.now()-lastRequest.current<300000)return
      const now=new Date(),hour=now.getHours()
      setActivity(hour>=23||hour<7?'sleep':hour>=18?'sit':now.getMinutes()<48?'code':'home')
    },30000)
    return ()=>clearInterval(timer)
  },[settings?.look.routineEnabled,settings?.look.illustrated,settings?.look.showRoom])
  const [roomPcStatus, setRoomPcStatus] = useState('LINKED • READY');
  const [roomBusy, setRoomBusy] = useState(false);
  const [mirrorUrl, setMirrorUrl] = useState<string | null>(null);
  const [roomApp, setRoomApp] = useState<{ app: string; title: string; detail: string } | null>(null);
  const [ladderRungs, setLadderRungs] = useState<Array<{ id: number; x: number; y: number }>>([]);
  const [clickRipple, setClickRipple] = useState<{ x: number; y: number; id: number } | null>(null);
  const [bedStage, setBedStage] = useState<'none' | 'lifted' | 'tucked'>('none');
  const [roomDoorOpen, setRoomDoorOpen] = useState(false);
  const [chairPulled, setChairPulled] = useState(false);
  const [inChair, setInChair] = useState(false);
  const [osk, setOsk] = useState<{ typed: string; activeKey: string } | null>(null);
  const [scanning, setScanning] = useState(false);

  const pulseDoor = (durationMs = 1500) => {
    setRoomDoorOpen(true);
    setTimeout(() => setRoomDoorOpen(false), durationMs);
  };
  const [roomClock, setRoomClock] = useState(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );
  const hr = new Date().getHours();
  const daytime: 'day' | 'evening' | 'night' = hr >= 6 && hr < 17 ? 'day' : hr >= 17 && hr < 20 ? 'evening' : 'night';

  useEffect(() => {
    const id = setInterval(() => {
      setRoomClock(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }, 30_000);
    return () => clearInterval(id);
  }, []);
  const [activeForm, setActiveForm] = useState<CharacterRigSpec | null>(null);
  const [watchState, setWatchState] = useState({ watching: false, paused: false, blocked: false, fullscreen: false });
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [lastUserCaption, setLastUserCaption] = useState('');
  const [lastReplyCaption, setLastReplyCaption] = useState('');
  const [workInPcMode, setWorkInPcMode] = useState(false);
  const [confirm, setConfirm] = useState<PendingConfirmation | null>(null);
  const [suggestion, setSuggestion] = useState<TypingSuggestion | null>(null);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [doorVisible, setDoorVisible] = useState(false);
  const [awayOnPhone, setAwayOnPhone] = useState(false);
  const [poseName, setPoseName] = useState<PetPose>('walk');
  const [listening, setListening] = useState(false);
  const [particles, setParticles] = useState<Array<{ id: number; x: number; y: number; symbol: string; px: string }>>([]);
  const [focusEnd, setFocusEnd] = useState<{ endsAt: number; label: string } | null>(null);
  const [focusText, setFocusText] = useState('');

  const spawnBurst = (cx: number, cy: number, symbol: string, count = 4) => {
    const base = Date.now() + Math.random();
    const batch = Array.from({ length: count }, (_, i) => ({
      id: base + i,
      x: cx + (Math.random() - 0.5) * 44,
      y: cy - 16 + (Math.random() - 0.5) * 20,
      symbol,
      px: `${Math.round((Math.random() - 0.5) * 48)}px`,
    }));
    setParticles((p) => [...p.slice(-16), ...batch]);
    setTimeout(() => {
      const ids = new Set(batch.map((b) => b.id));
      setParticles((p) => p.filter((item) => !ids.has(item.id)));
    }, 1250);
  };

  useEffect(() => {
    if (!focusEnd) {
      setFocusText('');
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.round((focusEnd.endsAt - Date.now()) / 1000));
      const m = Math.floor(rem / 60);
      const s = String(rem % 60).padStart(2, '0');
      setFocusText(`${m}:${s}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [focusEnd]);

  const sayRef = useRef<(line: string) => void>(() => {});
  const poseRef = useRef<PetPose>('walk');
  const recRef = useRef<{ stop?: () => void } | null>(null);
  const talkActiveRef = useRef(false);
  const sendChatRef = useRef<(text: string) => Promise<void>>(async () => {});

  useEffect(() => {
    void window.pet.getSettings().then(async (s) => {
      setSettings(s);
      if (s.look.activeFormId) {
        const forms = await window.pet.listPetForms();
        setActiveForm(forms.find((f) => f.id === s.look.activeFormId) || null);
      }
    });
  }, []);

  // Speak helper with optional bark/meow reaction clip + voice API or browser TTS
  async function speakReply(text: string, s: AppSettings | null) {
    if (!s) return;
    if (s.personality.reactionEnabled) {
      const reactions = await window.pet.listReactions();
      if (reactions.length > 0) {
        const pick = reactions[Math.floor(Math.random() * reactions.length)];
        const url = await window.pet.getReactionAudio(pick.id);
        if (url) await playAudioUrl(url, 0.7);
      }
    }
    const res = await window.pet.speakText(text, s.personality.activeVoiceId);
    if (res.ok && res.audioDataUrl) {
      await playAudioUrl(res.audioDataUrl, 0.95);
    } else if (res.ok && res.useBrowserTts && 'speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(text);
      u.rate = res.speed ?? 1;
      u.pitch = res.pitch ?? 1;
      window.speechSynthesis.speak(u);
    }
  }

  // Main physics & hit-test loop
  useEffect(() => {
    const el = petRef.current!;
    const bubble = el.querySelector<HTMLButtonElement>('.bubble')!;
    const floor = () => innerHeight - 120;
    const edge = () => innerWidth - 144;
    const clamp = (n: number, max: number) => Math.max(0, Math.min(n, max));

    let x = edge() * 0.72;
    let y = floor();
    let vx = 0;
    let vy = 0;
    let mx = -1;
    let my = -1;
    let dx = 0;
    let dy = 0;
    let mode = 'Roam';
    let pose: PetPose = 'walk';
    let target = edge() * 0.3;
    let dir = -1;
    let flight:{x:number,y:number,fromX:number,fromY:number,start:number}|null=null
    let drag = false;
    let moved = false;
    let air = false;
    let active = false;
    let last = performance.now();
    let sample = last;
    let until = 0;
    let hide = 0;
    let rest = 0;
    let energy = 85;
    let mood = 65;
    let curiosity = 60;
    let ballActive = false;
    let bx = 200;
    let by = 80;
    let bvx = 280;
    let bvy = -120;

    function say(line: string) {
      if (!line) return;
      bubble.textContent = line;
      // Only show the floating caption cloud after activation (never spam random bubbles!)
      bubble.hidden = true;
      setLastReplyCaption(line);
      hide = performance.now() + 4200;
    }
    sayRef.current = say;

    function react() {
      mood = Math.min(100, mood + 10);
      until = performance.now() + 1400;
      pose = 'wave';
      setChatOpen(true);
      setLastReplyCaption('Hey — what can I help you with?');
    }

    bubble.onclick = () => {
      bubble.hidden = true;
    };
    el.oncontextmenu = (e) => {
      e.preventDefault();
      window.pet.menu();
    };
    el.onmousedown = (e) => {
      if (e.button !== 0 || bubble.contains(e.target as Node)) return;
      setBedStage('none');
      setInChair(false);
      setChairPulled(false);
      drag = true;
      moved = false;
      air = false;
      dx = e.clientX - x;
      dy = e.clientY - y;
      vx = vy = 0;
      sample = performance.now();
      bubble.hidden = true;
    };
    window.onmousemove = (e) => {
      if (!drag) return;
      const nx = clamp(e.clientX - dx, edge());
      const ny = clamp(e.clientY - dy, floor());
      if (!moved && Math.hypot(nx - x, ny - y) < 4) return;
      moved = true;
      const now = performance.now();
      const dt = Math.max(0.012, (now - sample) / 1000);
      vx = (nx - x) / dt;
      vy = (ny - y) / dt;
      sample = now;
      x = nx;
      y = ny;
    };
    function release() {
      if (!drag) return;
      drag = false;
      if (!moved && y === floor()) {
        react();
        return;
      }
      if (performance.now() - sample > 90) vx = vy = 0;
      vx = Math.max(-750, Math.min(750, vx));
      vy = Math.max(-600, Math.min(600, vy));
      air = true;
    }
    window.onmouseup = release;
    window.onblur = release;

    const unlisten = window.pet.listen((event, a, b) => {
      if (event === 'cursor') {
        const cx = Number(a);
        const cy = Number(b);
        if (Math.hypot(cx - mx, cy - my) > 12) curiosity = Math.min(100, curiosity + 1);
        mx = cx;
        my = cy;
        if (roomRef.current && !modern.current) {
          const rx = ((cy / Math.max(1, innerHeight)) - 0.5) * -3.5;
          const ry = ((cx / Math.max(1, innerWidth)) - 0.5) * 4.5;
          roomRef.current.style.transform = `perspective(720px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
        }
        return;
      }
      if(['mode','roomTask','gesture','climbAndClick','moveChair','cancelFlight'].includes(event))lastRequest.current=Date.now()
      if(event==='moveChair'){
        roomRef.current?.querySelector('canvas')?.dispatchEvent(new CustomEvent('chair',{detail:a}))
        return
      }
      if(modern.current && (event==='roomTask'||event==='mode'||event==='gesture'||event==='climbAndClick')){
        const task=event==='roomTask'?(a as {kind:string}).kind:event==='mode'&&a==='Sleep'?'sleep':'out'
        setActivity(task)
        if(event==='roomTask'||event==='mode'){
          mode=event==='mode'?String(a):'Roam'
          until=rest=0
          target=clamp(innerWidth-490,edge())
          if(event==='mode')say(mode==='Sleep'?'Good night.':mode)
          return
        }
      }
      if (event === 'mode') {
        mode = String(a);
        rest = until = 0;
        if (mode === 'Sleep') {
          // 1. Open door -> 2. Walk to bed -> 3. Close door -> 4. Lift duvet -> 5. Tuck under blanket!
          pulseDoor(1600);
          setChairPulled(false);
          target = clamp(innerWidth - 118, edge());
          setBedStage('lifted');
          setTimeout(() => {
            if (mode === 'Sleep') setBedStage('tucked');
          }, 950);
          say('Going to bed…');
        } else if (mode === 'Roam' || mode === 'Follow' || mode === 'Play') {
          pulseDoor(1400);
          setBedStage('none');
          setChairPulled(false);
          // Come out of the room onto the main screen!
          target = clamp(innerWidth - 430 - Math.random() * 160, edge());
        } else {
          setBedStage('none');
          setChairPulled(false);
        }
        return;
      }
      if (event === 'roomTask') {
        const info = a as { kind: 'code' | 'sleep' | 'out'; label?: string };
        if (info.kind === 'code') {
          setBedStage('none');
          setInChair(false);
          mode = 'Roam';
          // 1. Open door -> 2. Pull chair out -> 3. Smoothly walk/jog straight into chair -> 4. Sit in back-view & type!
          pulseDoor(2200);
          setChairPulled(true);
          target = clamp(innerWidth - 262, edge());
          // Place him neatly near the doorway if he's very far away so entry feels snappy & natural
          if (Math.abs(x - target) > 420) {
            x = clamp(innerWidth - 430, edge());
          }
          until = 0;
          pose = 'walk';
          setRoomBusy(true);
          setRoomPcStatus(info.label || 'WORKING…');
          const sitCheck = setInterval(() => {
            if (Math.abs(x - target) < 22) {
              clearInterval(sitCheck);
              x = target;
              setChairPulled(false);
              setInChair(true);
              pose = 'type';
              until = performance.now() + 60000;
            }
          }, 40);
          setTimeout(() => clearInterval(sitCheck), 12000);
        } else if (info.kind === 'sleep') {
          mode = 'Sleep';
          setInChair(false);
          pulseDoor(2200);
          setChairPulled(false);
          target = clamp(innerWidth - 148, edge());
          if (Math.abs(x - target) > 420) {
            x = clamp(innerWidth - 430, edge());
          }
          setBedStage('lifted');
          pose = 'walk';
          until = 0;
          const bedCheck = setInterval(() => {
            if (Math.abs(x - target) < 22) {
              clearInterval(bedCheck);
              x = target;
              if (mode === 'Sleep') {
                pose = 'sleep';
                setBedStage('tucked');
              }
            }
          }, 40);
          setTimeout(() => clearInterval(bedCheck), 12000);
          setRoomBusy(false);
          setRoomPcStatus('SLEEPING');
        } else {
          mode = 'Roam';
          setInChair(false);
          pulseDoor(1400);
          setBedStage('none');
          setChairPulled(false);
          target = clamp(innerWidth - 460, edge());
          pose = 'walk';
          until = 0;
          setRoomBusy(false);
          setRoomApp(null);
          setRoomPcStatus('LINKED • READY');
        }
        return;
      }
      if (event === 'roomApp') {
        setRoomApp(a as { app: string; title: string; detail: string } | null);
        return;
      }
      if (event === 'screenScan') {
        setScanning(true);
        pose = 'think';
        until = performance.now() + 1500;
        setTimeout(() => setScanning(false), 1400);
        return;
      }
      if (event === 'coffeeBurst') {
        spawnBurst(innerWidth - 208, innerHeight - 102, '☕', 4);
        return;
      }
      if (event === 'partyBurst') {
        spawnBurst(x + 72, y + 32, '✦', 8);
        return;
      }
      if (event === 'physicalKeyboardOpen') {
        const { text } = a as { text: string };
        setBedStage('none');
        setInChair(false);
        mode = 'Roam';
        pulseDoor(1300);
        // Walk to center right in front of the on-screen keyboard!
        target = clamp(innerWidth / 2 - 72, edge());
        if (Math.abs(x - target) > 480) x = clamp(innerWidth / 2 + 120, edge());
        until = 0;
        pose = 'walk';
        setOsk({ typed: '', activeKey: '' });

        setTimeout(() => {
          x = target;
          pose = 'type';
          until = performance.now() + text.length * 160 + 900;
          let idx = 0;
          const typer = setInterval(() => {
            if (idx < text.length) {
              const ch = text[idx++];
              setOsk({ typed: text.slice(0, idx), activeKey: ch === ' ' ? 'SPACE' : ch.toUpperCase() });
            } else {
              clearInterval(typer);
              setOsk({ typed: text, activeKey: 'ENTER' });
              setTimeout(() => {
                setOsk(null);
                pose = 'happy';
                until = performance.now() + 900;
              }, 520);
            }
          }, 140);
        }, 900);
        return;
      }
      if(event==='cancelFlight'){flight=null;air=true;setClickRipple(null);return}
      if(event==='climbAndClick'){
        const info=a as {x:number,y:number}
        drag=air=false
        setInChair(false);setBedStage('none')
        flight={...info,fromX:x,fromY:y,start:performance.now()}
        return
      }
      if (event === 'say') {
        pose = 'talk';
        until = performance.now() + 2600;
        say(String(a));
        return;
      }
      if (event === 'toggleChat') {
        if(a===true)setTimeout(()=>chatRef.current?.querySelector('input')?.focus(),70)
        setChatOpen((v) => (a === true ? true : !v));
        return;
      }
      if (event === 'toggleTalk') {
        if (talkActiveRef.current) {
          // Second press: stop listening, stop speech & AI request, close bar
          talkActiveRef.current = false;
          setListening(false);
          try { recRef.current?.stop?.(); } catch { /* ignore */ }
          recRef.current = null;
          if ('speechSynthesis' in window) window.speechSynthesis.cancel();
          void window.pet.stopAll();
          setChatOpen(false);
          say('Stopped.');
        } else {
          // First press: open chat bar, focus, and start voice listening
          talkActiveRef.current = true;
          setChatOpen(true);
          pose = 'talk';
          until = performance.now() + 2600;
          say('Listening… press Ctrl+Alt+Space again to stop.');
          const SR =
            (window as unknown as { SpeechRecognition?: new () => any }).SpeechRecognition ||
            (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;
          if (SR) {
            try {
              const rec = new SR();
              rec.lang = 'en-US';
              rec.interimResults = false;
              recRef.current = rec;
              setListening(true);
              rec.onresult = (ev: any) => {
                const transcript = ev.results?.[0]?.[0]?.transcript || '';
                if (transcript) {
                  setChatInput(transcript);
                  void sendChatRef.current(transcript);
                }
              };
              rec.onend = () => {
                setListening(false);
                recRef.current = null;
              };
              rec.onerror = () => {
                setListening(false);
                recRef.current = null;
              };
              rec.start();
            } catch {
              setListening(false);
            }
          }
        }
        return;
      }
      if (event === 'settingsUpdated') {
        setSettings(a as AppSettings);
        return;
      }
      if (event === 'activeFormUpdated') {
        setActiveForm((a as CharacterRigSpec) || null);
        return;
      }
      if (event === 'gesture') {
        setBedStage('none');
        setInChair(false);
        pose = (a as PetPose) || 'wave';
        until = performance.now() + 2800;
        if (b) say(String(b));
        return;
      }
      if (event === 'tossBall') {
        ballActive = true;
        bx = x > innerWidth / 2 ? 120 : innerWidth - 160;
        by = 90;
        bvx = (x > innerWidth / 2 ? 1 : -1) * (240 + Math.random() * 140);
        bvy = -120;
        pose = 'run';
        say('Ooh, a ball!');
        return;
      }
      if (event === 'feedTreat') {
        energy = Math.min(100, energy + 25);
        mood = Math.min(100, mood + 20);
        pose = 'happy';
        until = performance.now() + 1900;
        spawnBurst(x + 72, y + 32, '★', 5);
        void window.pet.addXp(8, 'treat');
        say('Yummy! Thank you!');
        return;
      }
      if (event === 'focusStarted') {
        setFocusEnd(a as { endsAt: number; label: string });
        return;
      }
      if (event === 'focusEnded') {
        setFocusEnd(null);
        return;
      }
      if (event === 'roomMirror') {
        setMirrorUrl((a as string | null) || null);
        return;
      }
      if (event === 'watchState') {
        const ws = a as { watching: boolean; paused: boolean; blocked: boolean; fullscreen: boolean };
        setWatchState(ws);
        return;
      }
      if (event === 'suggestion') {
        const s = a as TypingSuggestion;
        setSuggestion(s);
        target = clamp(s.cursorX - 72, edge());
        pose = 'point';
        until = performance.now() + 2500;
        return;
      }
      if (event === 'clearSuggestion') {
        setSuggestion(null);
        return;
      }
      if (event === 'annotate') {
        const ann = a as Annotation;
        setAnnotations((prev) => [...prev, ann]);
        setTimeout(() => {
          setAnnotations((prev) => prev.filter((item) => item.id !== ann.id));
        }, Math.max(1000, ann.expiresAt - Date.now()));
        return;
      }
      if (event === 'clearAnnotations') {
        setAnnotations([]);
        return;
      }
      if (event === 'doorOut') {
        setDoorVisible(true);
        target = edge();
        pose = 'door_out';
        say('Off to your phone!');
        setTimeout(() => setAwayOnPhone(true), 700);
        setTimeout(() => setDoorVisible(false), 1800);
        return;
      }
      if (event === 'doorIn') {
        setDoorVisible(true);
        setAwayOnPhone(false);
        x = edge() - 10;
        pose = 'happy';
        say('I’m back on your laptop!');
        setTimeout(() => setDoorVisible(false), 1800);
        return;
      }
    });

    say('I’m home. What’s up?');

    let raf = 0;
    function frame(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (now > hide) bubble.hidden = true;
      const night = new Date().getHours() < 7 || new Date().getHours() >= 22;
      energy = clamp(energy + dt * (pose === 'sleep' ? 3 : pose === 'run' ? -1 : night ? -0.45 : -0.18), 100);
      mood = Math.max(40, mood - dt * 0.09);
      curiosity = Math.max(10, curiosity - dt * 0.6);

      if(flight){
        const f=flight,t=Math.min(1,(now-f.start)/1100),ease=t*t*(3-2*t)
        dir=f.x>140?1:-1
        const scale=Number(el.style.scale)||1
        x=f.fromX+(f.x-72-dir*57*scale-f.fromX)*ease
        y=f.fromY+(f.y-120+111*scale-f.fromY)*ease
        if(t===1&&pose!=='point')setClickRipple({x:f.x,y:f.y,id:Date.now()})
        pose=t<1?'climb':'point'
        if(now-f.start>1700){flight=null;air=true;vx=vy=0;setClickRipple(null)}
      }else if (drag) pose = 'held';
      else if (air) {
        pose = 'held';
        vy += 2100 * dt;
        x += vx * dt;
        y += vy * dt;
        if (x < 0 || x > edge()) vx *= -0.5;
        if (y < 0) vy = Math.abs(vy);
        if (y >= floor()) {
          vy *= -0.29;
          vx *= 0.6;
          if (Math.abs(vy) < 95) {
            air = false;
            until = now + 900;
            pose = 'sit';
          }
        }
      } else {
        y = floor();
        if (ballActive) {
          const bFloor = innerHeight - 30;
          bvy += 1200 * dt;
          bx += bvx * dt;
          by += bvy * dt;
          if (bx < 10 || bx > innerWidth - 38) bvx *= -0.78;
          if (by >= bFloor) {
            by = bFloor;
            bvy *= -0.68;
            bvx *= 0.92;
          }
          const ballEl = ballRef.current;
          if (ballEl) {
            ballEl.hidden = false;
            ballEl.style.transform = `translate(${bx}px, ${by}px)`;
          }
          target = clamp(bx - 60, edge());
          const dist = target - x;
          if (Math.abs(dist) < 30 && Math.abs(by - bFloor) < 90) {
            ballActive = false;
            if (ballEl) ballEl.hidden = true;
            pose = 'happy';
            until = now + 1500;
            mood = Math.min(100, mood + 14);
            spawnBurst(x + 72, y + 36, '✦', 5);
            void window.pet.addXp(10, 'ball');
            say('Caught it! +10 XP!');
          } else {
            dir = Math.sign(dist) || 1;
            pose = 'run';
            x += dir * Math.min(Math.abs(dist), dt * 360);
          }
        } else if (now >= until) {
          if (mode === 'Quiet' || mode === 'Sleep') pose = mode === 'Sleep' ? 'sleep' : 'sit';
          else if (mode === 'Roam' && energy < 15) {
            pose = 'sleep';
            until = now + 22000;
          } else {
            const follow = mode === 'Follow';
            if (follow) target = clamp(mx - 72, edge());
            const distance = target - x;
            if (Math.abs(distance) < (follow ? 45 : 5)) {
              pose = 'sit';
              if (follow) dir = mx > x + 72 ? 1 : -1;
              else if (mode === 'Play') {
                target = x > edge() / 2 ? 10 : edge() - 10;
                pose = 'happy';
                until = now + 450;
              } else if (!rest) rest = now + 2400 + Math.random() * 3500;
              else if (now > rest) {
                rest = 0;
                pose = 'stretch';
                until = now + 1000;
                target = curiosity > 80 ? clamp(mx - 72, edge()) : Math.random() * edge();
                curiosity *= 0.55;
              }
            } else {
              rest = 0;
              dir = Math.sign(distance);
              pose = mode === 'Play' || (follow && Math.abs(distance) > 240) ? 'run' : 'walk';
              x += dir * Math.min(Math.abs(distance), dt * (pose === 'run' ? 345 : 58 + mood * 0.33));
            }
          }
        }
      }

      if(!flight){x = clamp(x, edge()); y = clamp(y, floor());}
      el.style.transform = `translate(${x}px,${y}px)`;
      el.dataset.pose = pose;
      el.style.setProperty('--face', String(dir));
      el.style.setProperty('--wag', mode === 'Quiet' ? '0s' : mood > 80 ? '.18s' : '.36s');
      if (pose !== poseRef.current) {
        poseRef.current = pose;
        setPoseName(pose);
      }

      const targetEl = document.elementFromPoint(mx, my);
      const hit = !flight && (
        !!roomRef.current?.querySelector('[data-drag=yes]') || drag ||
        (!!targetEl &&
          (el.contains(targetEl) ||
            watchRef.current?.contains(targetEl) ||
            chatRef.current?.contains(targetEl) ||
            confirmRef.current?.contains(targetEl) ||
            suggRef.current?.contains(targetEl) ||
            doorRef.current?.contains(targetEl) ||
            focusRef.current?.contains(targetEl) ||
            roomRef.current?.contains(targetEl))));
      if (Boolean(hit) !== active) {
        active = Boolean(hit);
        window.pet.interactive(active);
      }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    window.pet.ready();

    return () => {
      cancelAnimationFrame(raf);
      unlisten();
    };
  }, []);

  // Tab applies suggestion; Esc dismisses
  useEffect(() => {
    if (!suggestion) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        void window.pet.applySuggestion(suggestion);
        setSuggestion(null);
      } else if (e.key === 'Escape') {
        window.pet.dismissSuggestion(suggestion.id);
        setSuggestion(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [suggestion]);

  async function sendChat(text: string) {
    const clean = text.trim();
    if (!clean || chatBusy) return;
    lastRequest.current=Date.now()
    setChatInput('');
    setLastUserCaption(clean);
    setLastReplyCaption(workInPcMode ? 'Working on my computer…' : 'Thinking…');
    setChatBusy(true);
    if (workInPcMode) {
      setRoomBusy(true);
      setRoomPcStatus('WORKING…');
    }
    try {
      const res = await window.pet.chat(clean, { inOwnPc: workInPcMode });
      if (res.needsConfirm) {
        setConfirm(res.needsConfirm);
        setLastReplyCaption(res.reply);
      } else if (res.error) {
        setLastReplyCaption(res.error);
      } else {
        setLastReplyCaption(res.reply);
        void speakReply(res.reply, settings);
      }
    } finally {
      setChatBusy(false);
      if (workInPcMode) {
        setRoomBusy(false);
        setRoomPcStatus('SYNCED ✓');
      }
    }
  }
  sendChatRef.current = sendChat;

  function startPushToTalk() {
    if(!settings?.permissions.mic){setLastReplyCaption('Enable Microphone under Permissions first.');return}
    const SR = (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any }).SpeechRecognition
      || (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;
    if (!SR) {
      sayRef.current('Voice input needs SpeechRecognition support.');
      return;
    }
    const rec = new SR();
    rec.lang = 'en-US';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (ev: any) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setChatInput(transcript);
        void sendChat(transcript);
      }
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.start();
  }

  const look = settings?.look;
  modern.current=!look?.illustrated
  const indoors=modern.current&&look?.showRoom!==false&&activity!=='out'
  const outfit = look?.outfit || 'scarf';
  const size = look?.size ?? 1.0;
  const cell = POSE_CELL[poseName] || [0, 0];

  return (
    <>
      {/* Annotation overlay (circles and arrows) */}
      {annotations.length > 0 && (
        <svg className="annotations" width="100%" height="100%">
          {annotations.map((a) =>
            a.kind === 'circle' ? (
              <g key={a.id}>
                <circle cx={a.x} cy={a.y} r={a.radius || 36} fill="none" stroke="#e05a47" strokeWidth="4" />
                {a.label && (
                  <text x={a.x} y={a.y - (a.radius || 36) - 8} fill="#e05a47" fontWeight="700" textAnchor="middle">
                    {a.label}
                  </text>
                )}
              </g>
            ) : (
              <g key={a.id}>
                <line
                  x1={a.x}
                  y1={a.y}
                  x2={a.x2 ?? a.x + 60}
                  y2={a.y2 ?? a.y + 60}
                  stroke="#e05a47"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                {a.label && (
                  <text x={a.x} y={a.y - 8} fill="#e05a47" fontWeight="700">
                    {a.label}
                  </text>
                )}
              </g>
            )
          )}
        </svg>
      )}

      {/* Live Focus / Pomodoro Pill */}
      {focusEnd && (
        <div ref={focusRef} className="focus-pill">
          <span>{focusEnd.label}: {focusText}</span>
          <button onClick={() => void window.pet.cancelFocusTimer()}>Stop</button>
        </div>
      )}

      {/* Bouncy Toy Ball */}
      <div ref={ballRef} className="toy-ball" hidden />

      {/* Word-Ladder Climb Rungs & Physical Click Ripple */}
      {ladderRungs.map((r) => (
        <div key={r.id} className="ladder-rung" style={{ left: r.x, top: r.y }} />
      ))}
      {clickRipple && (
        <div key={clickRipple.id} className="click-ripple" style={{ left: clickRipple.x, top: clickRipple.y }} />
      )}

      {/* Floating Heart & Sparkle Particles */}
      {particles.map((pt) => (
        <span
          key={pt.id}
          className="particle"
          style={{ left: pt.x, top: pt.y, ['--px' as string]: pt.px }}
        >
          {pt.symbol}
        </span>
      ))}

      {/* Visible "I am watching" sign + one-click pause */}
      {(watchState.watching || watchState.paused) && (
        <div ref={watchRef} className={`watch-pill${watchState.paused ? ' paused' : ''}`}>
          <span className="watch-dot" />
          <span>{watchState.paused ? 'Watching paused' : 'I am watching'}</span>
          <button onClick={() => void window.pet.toggleWatchPause(!watchState.paused)}>
            {watchState.paused ? 'Resume' : 'Pause'}
          </button>
        </div>
      )}

      {/* The Door for laptop <-> phone handoff */}
      {doorVisible && (
        <div ref={doorRef} className="door-frame" title="Phone Door">
          <div className="door-glow" />
        </div>
      )}

      {/* Realistic 3D Sunlit Open Home-Screen Room (Bed + Chair + Linked Computer) */}
      {modern.current&&look?.showRoom!==false&&<div ref={roomRef} className="apartment" hidden={awayOnPhone}>
        <Loft room action={activity} model={look?.modelFile} theme={look?.decor}/>
        <div className="apartment-bar">
          <button onClick={()=>window.pet.openDashboard('look')}>Studio</button>
          <button onClick={()=>setChatOpen(true)}>Talk</button>
          <button onClick={()=>{lastRequest.current=Date.now();setActivity(indoors?'out':'home')}}>{indoors?'Come out':'Go home'}</button>
        </div>
      </div>}
      {!modern.current&&(settings?.look.showRoom ?? true) && (
        <div
          ref={roomRef}
          className="open-room"
          data-daytime={daytime}
          title="Click room monitor to open Settings / Chat"
          onClick={() => window.pet.openDashboard('look')}
        >
          <div className="room-badge">
            <span className={`room-link-dot${roomBusy ? ' busy' : ''}`} />
            <span>{roomBusy ? 'SYNCING TO PC' : 'LINKED ROOM'}</span>
          </div>
          <div className="room-clock">{roomClock}</div>
          <div
            className={`room-door-3d${roomDoorOpen ? ' open' : ''}`}
            title="Click to open/close door"
            onClick={(e) => {
              e.stopPropagation();
              setRoomDoorOpen((v) => !v);
            }}
          />
          <svg className="room-svg" viewBox="0 0 348 178">
            <defs>
              <linearGradient id="r-back-wall" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={daytime === 'night' ? '#3a3b52' : daytime === 'evening' ? '#e8cbb4' : '#efe4d3'} />
                <stop offset="100%" stopColor={daytime === 'night' ? '#2a2b3d' : daytime === 'evening' ? '#caa58a' : '#dac7ad'} />
              </linearGradient>
              <linearGradient id="r-side-wall" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={daytime === 'night' ? '#2e3045' : daytime === 'evening' ? '#c8a388' : '#d4bea1'} />
                <stop offset="100%" stopColor={daytime === 'night' ? '#1f2030' : daytime === 'evening' ? '#ad876d' : '#bda280'} />
              </linearGradient>
              <linearGradient id="r-floor" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={daytime === 'night' ? '#5e493c' : '#c99562'} />
                <stop offset="55%" stopColor={daytime === 'night' ? '#4a382e' : '#b07c4b'} />
                <stop offset="100%" stopColor={daytime === 'night' ? '#352720' : '#8b5b33'} />
              </linearGradient>
              <linearGradient id="r-sky" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={daytime === 'night' ? '#141b3d' : daytime === 'evening' ? '#f59e6b' : '#8ec5ec'} />
                <stop offset="100%" stopColor={daytime === 'night' ? '#2e3c6b' : daytime === 'evening' ? '#fde6ba' : '#fcebd2'} />
              </linearGradient>
              <linearGradient id="r-sunbeam" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={daytime === 'night' ? '#a5b4fc' : daytime === 'evening' ? '#fed7aa' : '#fff8dc'} stopOpacity={daytime === 'night' ? '0.16' : '0.42'} />
                <stop offset="100%" stopColor="#fff8dc" stopOpacity="0.0" />
              </linearGradient>
              <radialGradient id="r-lamp-glow" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#ffd97d" stopOpacity="0.72" />
                <stop offset="60%" stopColor="#ffb85c" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#ffb85c" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="r-wood-top" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#c88d55" />
                <stop offset="100%" stopColor="#9f6737" />
              </linearGradient>
              <linearGradient id="r-blanket" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#e8896f" />
                <stop offset="100%" stopColor="#b85442" />
              </linearGradient>
              <radialGradient id="r-pc-bounce" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor={roomBusy ? '#2dd4bf' : '#60a5fa'} stopOpacity="0.32" />
                <stop offset="100%" stopColor="#000" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Enclosed 3-Wall + Ceiling + Floor 3D Cutaway Room (Open ONLY on front viewer side!) */}
            {/* Left Solid Wall with recessed doorway frame */}
            <path d="M4 12 L22 24 L22 128 L4 176 Z" fill="url(#r-side-wall)" stroke="#4f3a2c" strokeWidth="1" />
            {/* Right Solid Wall */}
            <path d="M322 24 L344 12 L344 176 L322 128 Z" fill="url(#r-side-wall)" stroke="#4f3a2c" strokeWidth="1" />
            {/* Solid Ceiling Slab */}
            <path d="M4 12 L344 12 L322 24 L22 24 Z" fill={daytime === 'night' ? '#2c2d40' : '#f5ece0'} stroke="#4f3a2c" strokeWidth="1" />
            {/* Back Solid Wall */}
            <path d="M22 24 L322 24 L322 128 L22 128 Z" fill="url(#r-back-wall)" />
            {/* Recessed Ceiling Pendant Light & soft cone */}
            <line x1="172" y1="16" x2="172" y2="28" stroke="#3c2f28" strokeWidth="1.5" />
            <ellipse cx="172" cy="29" rx="12" ry="3.5" fill="#fff7d6" stroke="#6b513e" strokeWidth="1" />
            <polygon points="160,30 184,30 230,130 114,130" fill="url(#r-lamp-glow)" opacity="0.28" />
            {/* Thick 3D Architectural Cutaway Outer Frame (Roof + Left + Right edges) */}
            <path d="M2 8 L346 8 L346 176 L342 176 L342 12 L6 12 L6 176 L2 176 Z" fill="#5b4333" stroke="#2f2119" strokeWidth="1" />
            {/* Hardwood Perspective Floor */}
            <path d="M4 176 L22 128 L322 128 L344 176 Z" fill="url(#r-floor)" />
            {/* Subtle Floor Plank Lines */}
            <g stroke="#704726" strokeOpacity="0.24" strokeWidth="1">
              <line x1="10" y1="142" x2="334" y2="142" />
              <line x1="7" y1="158" x2="339" y2="158" />
              <line x1="92" y1="128" x2="76" y2="176" />
              <line x1="172" y1="128" x2="168" y2="176" />
              <line x1="252" y1="128" x2="266" y2="176" />
            </g>
            {/* Baseboard trim & corner ambient occlusion */}
            <rect x="22" y="121" width="300" height="7" fill="#a88e72" />
            <path d="M22 24 L30 24 L30 128 L22 128 Z" fill="#000" opacity="0.09" />
            <path d="M314 24 L322 24 L322 128 L314 128 Z" fill="#000" opacity="0.09" />

            {/* Sunlit Window on back wall */}
            <g>
              <rect x="132" y="20" width="58" height="44" rx="3" fill="url(#r-sky)" stroke="#7a583d" strokeWidth="3" />
              <line x1="161" y1="20" x2="161" y2="64" stroke="#7a583d" strokeWidth="2" />
              <line x1="132" y1="42" x2="190" y2="42" stroke="#7a583d" strokeWidth="2" />
              <polygon points="132,64 190,64 238,176 92,176" fill="url(#r-sunbeam)" />
            </g>

            {/* Floating Wood Shelf + Tiny Books */}
            <g>
              <rect x="206" y="34" width="66" height="5" rx="2" fill="#8b5a34" />
              <rect x="212" y="21" width="7" height="13" fill="#4f7a68" />
              <rect x="220" y="23" width="6" height="11" fill="#c95e4c" />
              <rect x="227" y="19" width="8" height="15" fill="#4a6382" />
            </g>

            {/* Natural Potted Plant */}
            <g>
              <ellipse cx="300" cy="128" rx="10" ry="3" fill="#000" opacity="0.18" />
              <path d="M292 110 L308 110 L305 128 L295 128 Z" fill="#b86b4b" stroke="#5e3422" strokeWidth="1.2" />
              <path d="M300 110 Q288 94 282 96 Q292 104 300 110 Z" fill="#4b8b5c" />
              <path d="M300 110 Q296 86 300 84 Q306 94 300 110 Z" fill="#3a754c" />
              <path d="M300 110 Q312 92 318 96 Q308 106 300 110 Z" fill="#5da16d" />
            </g>

            {/* Soft Woven Rug under desk */}
            <ellipse cx="96" cy="152" rx="76" ry="15" fill="#e6d6be" opacity="0.82" stroke="#bda78a" strokeWidth="1.5" />

            {/* Warm Lamp Halo */}
            <circle cx="204" cy="88" r="46" fill="url(#r-lamp-glow)" />

            {/* 3D Cozy Bed (right side) */}
            <g>
              <ellipse cx="268" cy="152" rx="58" ry="8" fill="#000" opacity="0.22" />
              {/* Headboard */}
              <rect x="288" y="84" width="18" height="48" rx="4" fill="#6d4329" stroke="#3c2214" strokeWidth="1.6" />
              {/* Mattress Side + Top */}
              <polygon points="212,118 292,118 308,144 218,144" fill="#f7efe2" stroke="#5a3c2c" strokeWidth="1.5" />
              <rect x="218" y="138" width="90" height="12" rx="3" fill="#7c4e31" stroke="#3c2214" strokeWidth="1.4" />
              {/* Fluffy Pillows */}
              <ellipse cx="282" cy="116" rx="14" ry="8" fill="#ffffff" stroke="#c8bfb0" strokeWidth="1.4" />
              <ellipse cx="272" cy="119" rx="12" ry="7" fill="#ede7ff" stroke="#b9afd6" strokeWidth="1.2" />
              {/* Layered Duvet Blanket */}
              <path d="M210 120 Q242 110 272 118 L280 140 L216 140 Z" fill="url(#r-blanket)" stroke="#6d2d22" strokeWidth="1.4" />
              <path d="M226 122 Q248 118 266 124" fill="none" stroke="#ffd1c2" strokeOpacity="0.45" strokeWidth="2" strokeLinecap="round" />

              {/* Nightstand + Warm Bedside Lamp */}
              <rect x="190" y="106" width="24" height="28" rx="3" fill="#9e6d44" stroke="#4a2e1f" strokeWidth="1.5" />
              <line x1="202" y1="90" x2="202" y2="106" stroke="#4a2e1f" strokeWidth="2" />
              <path d="M192 92 L212 92 L208 79 L196 79 Z" fill="#ffe5a3" stroke="#8a6024" strokeWidth="1.4" />
            </g>

            {/* 3D Desk + Ergonomic Chair + Glowing Linked Computer */}
            <g>
              <ellipse cx="78" cy="152" rx="64" ry="8" fill="#000" opacity="0.2" />
              {/* Desk Legs */}
              <rect x="24" y="114" width="6" height="34" fill="#3a3d47" />
              <rect x="122" y="114" width="6" height="34" fill="#3a3d47" />
              {/* 3D Wood Desk Top */}
              <polygon points="16,106 134,106 140,115 22,115" fill="url(#r-wood-top)" stroke="#4a2e1f" strokeWidth="1.5" />
              <ellipse cx="74" cy="110" rx="52" ry="8" fill="url(#r-pc-bounce)" />

              {/* Ultra-Real 3D Brushed-Aluminum Laptop (HD Live Mirror of Your Device!) */}
              <defs>
                <linearGradient id="lp-lid" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#d4d8df" />
                  <stop offset="50%" stopColor="#9aa2ae" />
                  <stop offset="100%" stopColor="#6c7380" />
                </linearGradient>
                <linearGradient id="lp-deck" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#e6e9ef" />
                  <stop offset="70%" stopColor="#b8bec8" />
                  <stop offset="100%" stopColor="#7f8794" />
                </linearGradient>
                <clipPath id="lp-screen-clip">
                  <rect x="26" y="48" width="96" height="54" rx="2.2" />
                </clipPath>
              </defs>

              {/* Soft ambient shadow under laptop chassis */}
              <ellipse cx="75" cy="112" rx="54" ry="4.5" fill="#1a120d" opacity="0.32" />

              {/* Laptop Aluminum Outer Lid & Ultra-Thin Obsidian Bezel */}
              <rect x="22" y="44" width="104" height="61" rx="4.5" fill="url(#lp-lid)" stroke="#4f5663" strokeWidth="1.1" />
              <rect x="24" y="46" width="100" height="57" rx="3.2" fill="#0d1017" />
              {/* Tiny webcam lens dot */}
              <circle cx="74" cy="47.2" r="0.9" fill="#3a4559" />
              <circle cx="74" cy="47.2" r="0.35" fill="#7dd3fc" />

              {/* Razor-Sharp 16:9 Display Surface: shows HIS virtual mini-OS app when working in his computer, otherwise mirrors your desktop! */}
              <rect x="26" y="48" width="96" height="54" rx="2.2" fill={roomBusy ? '#0f172a' : '#101827'} />
              {roomApp ? (
                <g clipPath="url(#lp-screen-clip)">
                  {roomApp.app === 'whatsapp' ? (
                    <g>
                      <rect x="26" y="48" width="96" height="54" fill="#0b141a" />
                      <rect x="26" y="48" width="96" height="10" fill="#00a884" />
                      <text x="30" y="55.5" fill="#ffffff" fontSize="6" fontWeight="700">WhatsApp</text>
                      <rect x="26" y="58" width="28" height="44" fill="#111b21" />
                      <rect x="29" y="62" width="22" height="5" rx="1.5" fill="#202c33" />
                      <rect x="29" y="70" width="22" height="5" rx="1.5" fill="#2a3942" />
                      <rect x="29" y="78" width="22" height="5" rx="1.5" fill="#202c33" />
                      {/* Chat bubbles inside HIS WhatsApp */}
                      <rect x="59" y="64" width="38" height="9" rx="3" fill="#202c33" />
                      <rect x="74" y="76" width="42" height="10" rx="3" fill="#005c4b" />
                      <text x="77" y="83" fill="#e9edef" fontSize="4.6">
                        {roomApp.detail.slice(0, 14)}
                      </text>
                      <rect x="58" y="92" width="58" height="7" rx="3" fill="#2a3942" />
                    </g>
                  ) : roomApp.app === 'youtube' ? (
                    <g>
                      <rect x="26" y="48" width="96" height="54" fill="#0f0f0f" />
                      <rect x="30" y="52" width="88" height="36" rx="2" fill="#222222" />
                      <circle cx="74" cy="70" r="8" fill="#ff0000" />
                      <polygon points="71.5,66 79,70 71.5,74" fill="#ffffff" />
                      <rect x="30" y="91" width="88" height="2" fill="#444" />
                      <rect x="30" y="91" width="46" height="2" fill="#ff0000" />
                    </g>
                  ) : roomApp.app === 'notepad' ? (
                    <g>
                      <rect x="26" y="48" width="96" height="54" fill="#ffffff" />
                      <rect x="26" y="48" width="96" height="8" fill="#e2e8f0" />
                      <text x="30" y="54" fill="#334155" fontSize="5" fontWeight="700">Notepad</text>
                      <g stroke="#94a3b8" strokeWidth="1.2">
                        <line x1="30" y1="62" x2="96" y2="62" />
                        <line x1="30" y1="68" x2="112" y2="68" />
                        <line x1="30" y1="74" x2="84" y2="74" />
                      </g>
                    </g>
                  ) : (
                    <g>
                      <rect x="26" y="48" width="96" height="54" fill="#0d1117" />
                      <rect x="26" y="48" width="96" height="9" fill="#161b22" />
                      <circle cx="31" cy="52.5" r="1.4" fill="#ff5f56" />
                      <circle cx="35.5" cy="52.5" r="1.4" fill="#ffbd2e" />
                      <circle cx="40" cy="52.5" r="1.4" fill="#27c93f" />
                      <text x="45" y="54.2" fill="#c9d1d9" fontSize="5" fontWeight="700">{roomApp.title}</text>
                      <g strokeWidth="1.6" strokeLinecap="round">
                        <line x1="32" y1="64" x2="66" y2="64" stroke="#58a6ff" />
                        <line x1="32" y1="70" x2="88" y2="70" stroke="#3fb950" />
                        <line x1="32" y1="76" x2="72" y2="76" stroke="#d2a8ff" />
                        <line x1="32" y1="84" x2="98" y2="84" stroke="#ffa657" />
                      </g>
                    </g>
                  )}
                </g>
              ) : mirrorUrl ? (
                <image
                  href={mirrorUrl}
                  x="26"
                  y="48"
                  width="96"
                  height="54"
                  preserveAspectRatio="xMidYMid slice"
                  clipPath="url(#lp-screen-clip)"
                  style={{ imageRendering: 'auto' }}
                />
              ) : (
                <g opacity="0.6" strokeWidth="2" strokeLinecap="round">
                  <line x1="34" y1="60" x2="68" y2="60" stroke="#60a5fa" />
                  <line x1="34" y1="66" x2="88" y2="66" stroke="#34d399" />
                  <line x1="34" y1="72" x2="74" y2="72" stroke="#c084fc" />
                  <line x1="34" y1="90" x2="96" y2="90" stroke="#fbbf24" />
                </g>
              )}
              {/* Delicate diagonal anti-glare glass reflection */}
              <polygon points="26,48 64,48 40,102 26,102" fill="#ffffff" opacity="0.06" />

              {/* Hinge */}
              <rect x="34" y="103" width="80" height="2.4" rx="1" fill="#2c313b" />

              {/* Perspective Aluminum Keyboard Deck */}
              <polygon points="22,104.5 126,104.5 135,112 13,112" fill="url(#lp-deck)" stroke="#5c6370" strokeWidth="0.9" />
              {/* Front Chassis Lip & Thumb Notch */}
              <rect x="13" y="111.2" width="122" height="2.8" rx="1.2" fill="#6f7785" />
              <rect x="65" y="111.2" width="18" height="1.5" rx="0.7" fill="#3f4652" />
              {/* Chiclet Keyboard Rows */}
              <g fill="#232833" opacity="0.88">
                <polygon points="28,105.6 120,105.6 121.5,107 26.5,107" />
                <polygon points="26,107.6 122,107.6 123.5,109 24.5,109" />
              </g>
              {/* Centered Glass Trackpad */}
              <polygon points="62,109.6 86,109.6 87.5,111.2 60.5,111.2" fill="#a2aab8" stroke="#767f8e" strokeWidth="0.6" />

              {/* Steaming Coffee Mug beside Laptop */}
              <rect x="138" y="99" width="9" height="9.5" rx="2" fill="#fffaf0" stroke="#7c502d" strokeWidth="1.2" />
              <path className="steam-line" d="M141 96 Q143 92 141 88" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />

              {/* 3D Swivel Office Chair (pulls out when he sits to work!) */}
              <g className={`chair-3d${chairPulled ? ' pulled' : ''}`}>
                <ellipse cx="152" cy="150" rx="18" ry="3.5" fill="#000" opacity="0.22" />
                <line x1="152" y1="128" x2="152" y2="147" stroke="#64748b" strokeWidth="3" />
                <line x1="138" y1="147" x2="166" y2="147" stroke="#475569" strokeWidth="3" strokeLinecap="round" />
                <rect x="136" y="121" width="32" height="9" rx="4" fill="#365573" stroke="#1e2f42" strokeWidth="1.5" />
                <rect x="148" y="88" width="24" height="35" rx="7" fill="#466c91" stroke="#1e2f42" strokeWidth="1.6" />
                <path d="M153 94 L153 116" stroke="#fff" strokeOpacity="0.25" strokeWidth="2" strokeLinecap="round" />
              </g>
            </g>
          </svg>
          {!mirrorUrl && <div className="room-pc-status">{roomPcStatus}</div>}
        </div>
      )}

      {/* Full-screen Cyan Scanner Beam when reading/scanning the screen */}
      {scanning && <div className="scan-beam" />}

      {/* Cinematic On-Screen Search Bar & Keyboard */}
      {osk && (
        <div className="osk-overlay">
          <div className="osk-searchbar">
            <span>🔍</span>
            <span>{osk.typed}</span>
            <span className="osk-cursor" />
          </div>
          {['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'].map((row) => (
            <div key={row} className="osk-row">
              {row.split('').map((k) => (
                <div key={k} className={`osk-key${osk.activeKey === k ? ' hit' : ''}`}>
                  {k}
                </div>
              ))}
            </div>
          ))}
          <div className="osk-row">
            <div className={`osk-key wide${osk.activeKey === 'SPACE' ? ' hit' : ''}`}>SPACE</div>
            <div className={`osk-key enter${osk.activeKey === 'ENTER' ? ' hit' : ''}`}>ENTER</div>
          </div>
        </div>
      )}

      {/* Realistic Animated Bed Cover (layered ABOVE character when tucked in!) + floating Zzz */}
      {(settings?.look.showRoom ?? true) && bedStage !== 'none' && (
        <>
          <div className={`bed-blanket-overlay ${bedStage}`} />
          {bedStage === 'tucked' && <div className="zzz-float">Zzz</div>}
        </>
      )}

      {/* Living assistant */}
      <div
        ref={petRef}
        className={`pet${bedStage === 'tucked' ? ' in-bed' : ''}${inChair ? ' in-chair' : ''}`}
        style={{
          visibility: awayOnPhone || indoors ? 'hidden' : 'visible',
          scale: String(size),
        }}
      >
        <button className="bubble" hidden />
        <div className="pet-visual">
          {modern.current ? <Loft action={poseName} model={look?.modelFile}/> : look?.use3DAvatar && activeForm ? (
            <Avatar3D form={activeForm} pose={poseName} />
          ) : look?.useSpriteSheet && look.spriteSheetDataUrl ? (
            <div
              className="sprite-cell"
              style={{
                backgroundImage: `url(${look.spriteSheetDataUrl})`,
                backgroundPosition: `${-cell[0] * 120}px ${-cell[1] * 112}px`,
              }}
            />
          ) : look?.photoDataUrl ? (
            <div className="puppet-wrap">
              <img src={look.photoDataUrl} alt={settings?.personality.name || 'Pet'} />
            </div>
          ) : (
            <Loft action={poseName}/>
          )}
        </div>
      </div>

      {/* Unified Floating Caption Cloud (ONLY after Ctrl+Alt activation, sits cleanly above the room!) */}
      {chatOpen && (
        <div ref={chatRef} className="caption-cloud">
          <div className="caption-cloud-header">
            <span>
              <span className={`caption-live-dot${listening ? ' mic' : ''}`} />
              {listening ? 'LISTENING…' : chatBusy ? 'WORKING…' : `${settings?.personality.name || 'Assistant'} • Ready`}
            </span>
            <span style={{ opacity: 0.7 }}>Esc to close</span>
          </div>

          {(lastUserCaption || lastReplyCaption) && (
            <div className="caption-transcript">
              {lastUserCaption && <div className="cap-you">{lastUserCaption}</div>}
              {lastReplyCaption && <div className="cap-ai">{lastReplyCaption}</div>}
            </div>
          )}

          <div className="cloud-row">
            <input
              placeholder="Speak or type a command…"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void sendChat(chatInput);
                if (e.key === 'Escape') {
                  talkActiveRef.current = false;
                  setChatOpen(false);
                }
              }}
              autoFocus
            />
            <button onClick={() => void sendChat(chatInput)} disabled={chatBusy}>
              {chatBusy ? '…' : 'Send'}
            </button>
          </div>
          <div className="cloud-row">
            <button className={listening ? 'mic-on' : 'ghost'} onClick={startPushToTalk}>
              {listening ? 'Listening…' : 'Mic'}
            </button>
            <button
              className={workInPcMode ? 'pc-on' : 'ghost'}
              onClick={() => {
                const next = !workInPcMode;
                setWorkInPcMode(next);
                setRoomBusy(next);
                if (!next) setRoomApp(null);
                setRoomPcStatus(next ? 'PC MODE ON' : 'LINKED • READY');
                setLastReplyCaption(
                  next
                    ? 'Got it — I will do all tasks on my computer in the background.'
                    : 'Okay — I can step out onto your screen when needed.'
                );
              }}
            >
              {workInPcMode ? 'In My PC ✓' : 'Work in your computer'}
            </button>
            <button className="ghost" onClick={() => window.pet.openDashboard('look')}>
              Settings
            </button>
            <button
              className="ghost"
              onClick={() => {
                talkActiveRef.current = false;
                try { recRef.current?.stop?.(); } catch { /* ignore */ }
                setListening(false);
                setChatOpen(false);
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Risky action confirmation */}
      {confirm && (
        <div ref={confirmRef} className="confirm-card">
          <strong>{confirm.title}</strong>
          <div>{confirm.detail}</div>
          <div className="confirm-actions">
            <button
              className="yes"
              onClick={async () => {
                const r = await window.pet.confirmAction(confirm.id, true);
                sayRef.current(r.message);
                setConfirm(null);
              }}
            >
              Approve
            </button>
            <button
              className="no"
              onClick={async () => {
                const r = await window.pet.confirmAction(confirm.id, false);
                sayRef.current(r.message);
                setConfirm(null);
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Typing correction suggestion */}
      {suggestion && (
        <div
          ref={suggRef}
          className="suggestion-card"
          style={{
            left: Math.min(window.innerWidth - 280, Math.max(16, suggestion.cursorX)),
            top: Math.max(16, suggestion.cursorY - 96),
          }}
        >
          <div>
            <strong>{suggestion.kind}:</strong> "{suggestion.original}" →{' '}
            <span className="fix">"{suggestion.suggestion}"</span>
          </div>
          <div>{suggestion.explanation}</div>
          <div className="hint">Press Tab to fix • Esc to dismiss</div>
        </div>
      )}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<TenantOverlay />);
