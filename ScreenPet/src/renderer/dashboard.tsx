import {modelFile,parseModel} from './model'
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type {
  ActionLogEntry,
  ApiKeyRecord,
  AppSettings,
  CharacterRigSpec,
  CostSummary,
  FormStyle,
  MemoryItem,
  Outfit,
  PairingInfo,
  PendingConfirmation,
  PetPose,
  PetStats,
  ProviderId,
  ReactionSound,
  RoomTheme,
  Routine,
  ScreenPetBridge,
  Species,
  VoiceProfile,
} from '../shared/types';
import { Avatar3D } from './Avatar3D';

declare global {
  interface Window {
    pet: ScreenPetBridge;
  }
}

type Tab = 'look' | 'personality' | 'brains' | 'permissions' | 'memory';

const PRESETS: Record<string, { species: Species; instructions: string }> = {
  'Friendly pup': {
    species: 'dog',
    instructions:
      'You are a warm, curious, loyal screen dog with human-level intelligence. Keep replies short and kind, give practical help, and occasionally add a gentle *wag*.',
  },
  'Witty cat': {
    species: 'cat',
    instructions:
      'You are a clever, calm, slightly cheeky cat who sits near the taskbar. Be concise, sharp, and encouraging.',
  },
  'Calm mentor': {
    species: 'human',
    instructions:
      'You are a thoughtful, patient mentor. Break big tasks into tiny steps, stay calm, and always explain why simply.',
  },
  'Playful buddy': {
    species: 'character',
    instructions:
      'You are an upbeat, creative companion. Celebrate small wins, offer fresh ideas, and keep the energy cozy.',
  },
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

function Dashboard() {
  const [tab, setTab] = useState<Tab>('look');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [banner, setBanner] = useState<{ text: string; err?: boolean } | null>(null);

  // Keys & cost
  const [keys, setKeys] = useState<ApiKeyRecord[]>([]);
  const [cost, setCost] = useState<CostSummary>({ todayUsd: 0, dailyCapUsd: 2, byProvider: {}, recentCount: 0 });
  const [newProvider, setNewProvider] = useState<ProviderId>('openai');
  const [newLabel, setNewLabel] = useState('');
  const [newApiKey, setNewApiKey] = useState('');
  const [newBaseUrl, setNewBaseUrl] = useState('');
  const [newModel, setNewModel] = useState('');

  // Memories, actions, routines
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [memSearch, setMemSearch] = useState('');
  const [memCat, setMemCat] = useState<MemoryItem['category']>('fact');
  const [memInput, setMemInput] = useState('');
  const [actions, setActions] = useState<ActionLogEntry[]>([]);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [routineName, setRoutineName] = useState('');
  const [routineTrigger, setRoutineTrigger] = useState('');
  const [routineStep, setRoutineStep] = useState('');

  // Test chat
  const [testInput, setTestInput] = useState('');
  const [testMsgs, setTestMsgs] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);

  // Voice & reactions
  const [voices, setVoices] = useState<VoiceProfile[]>([]);
  const [reactions, setReactions] = useState<ReactionSound[]>([]);
  const [vName, setVName] = useState('');
  const [vProvider, setVProvider] = useState<VoiceProfile['provider']>('elevenlabs');
  const [vSampleUrl, setVSampleUrl] = useState<string | undefined>(undefined);
  const [vSampleExt, setVSampleExt] = useState('wav');
  const [vSpeed, setVSpeed] = useState(1.0);
  const [vPitch, setVPitch] = useState(1.0);
  const [vEmotion, setVEmotion] = useState<VoiceProfile['emotion']>('warm');
  const [vConsent, setVConsent] = useState(false);
  const [rLabel, setRLabel] = useState('');
  const [rKind, setRKind] = useState<ReactionSound['kind']>('bark');

  // Phone pairing
  const [pairing, setPairing] = useState<PairingInfo | null>(null);
  const [draftCheck, setDraftCheck] = useState('');
  const [draftResult, setDraftResult] = useState('');

  // Sprite sheet gen
  const [spriteStyle, setSpriteStyle] = useState('');
  const [spriteBusy, setSpriteBusy] = useState(false);

  // 3D Anime / Human Character Morph Studio
  const [petForms, setPetForms] = useState<CharacterRigSpec[]>([]);
  const [morphPhoto, setMorphPhoto] = useState<string | null>(null);
  const [morphStyle, setMorphStyle] = useState<FormStyle>('3d-anime');
  const [morphName, setMorphName] = useState('');
  const [morphUsePhotoFace, setMorphUsePhotoFace] = useState(false);
  const [morphGenPortrait, setMorphGenPortrait] = useState(false);
  const [morphBusy, setMorphBusy] = useState(false);
  const [previewPose, setPreviewPose] = useState<PetPose>('wave');
  const [stats, setStats] = useState<PetStats>({
    xp: 0,
    level: 1,
    pats: 0,
    treats: 0,
    ballCatches: 0,
    focusSessions: 0,
    roomTheme: 'cream',
    wellnessNudges: true,
    stickyNote: '',
  });

  const notify = (text: string, err = false) => {
    setBanner({ text, err });
    setTimeout(() => setBanner(null), 4000);
  };

  async function refreshAll() {
    const [s, k, c, m, a, r, v, rx, pf, st] = await Promise.all([
      window.pet.getSettings(),
      window.pet.listKeys(),
      window.pet.getCostSummary(),
      window.pet.listMemories(),
      window.pet.listActions(),
      window.pet.listRoutines(),
      window.pet.listVoices(),
      window.pet.listReactions(),
      window.pet.listPetForms(),
      window.pet.getStats(),
    ]);
    setSettings(s);
    setKeys(k);
    setCost(c);
    setMemories(m);
    setActions(a);
    setRoutines(r);
    setVoices(v);
    setReactions(rx);
    setPetForms(pf);
    setStats(st);
    document.documentElement.dataset.theme = st.roomTheme;
    try {
      setPairing(await window.pet.getPairingInfo());
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    void refreshAll();
    const unlisten = window.pet.listen((event, arg) => {
      if (event === 'selectTab' && arg) setTab(arg as Tab);
      if (event === 'settingsUpdated' && arg) setSettings(arg as AppSettings);
      if (event === 'statsUpdated' && arg) {
        const next = arg as PetStats;
        setStats(next);
        document.documentElement.dataset.theme = next.roomTheme;
      }
    });
    return unlisten;
  }, []);

  async function savePartial(partial: Partial<AppSettings>) {
    const next = await window.pet.updateSettings(partial);
    setSettings(next);
  }

  if (!settings) return <div style={{ padding: 24 }}>Opening Studio Settings...</div>;

  const capPct = cost.dailyCapUsd > 0 ? Math.min(100, (cost.todayUsd / cost.dailyCapUsd) * 100) : 0;
  const bondTitle =
    stats.level >= 10
      ? 'Executive'
      : stats.level >= 6
        ? 'Director'
        : stats.level >= 4
          ? 'Co-Pilot'
          : stats.level >= 2
            ? 'Partner'
            : 'Assistant';
  const xpPct = stats.xp % 100;

  return (
    <div className="app">
      <header>
        <div>
          <h1>{settings.personality.name}’s Studio</h1>
          <p>Level {stats.level} • {bondTitle} • {stats.focusSessions} focus sessions</p>
        </div>
        <div className="row">
          <select
            aria-label="Room Theme"
            style={{ width: 138 }}
            value={stats.roomTheme}
            onChange={async (e) => {
              const roomTheme = e.target.value as RoomTheme;
              document.documentElement.dataset.theme = roomTheme;
              setStats(await window.pet.updateStats({ roomTheme }));
            }}
          >
            <option value="cream">Warm Cream</option>
            <option value="sakura">Sakura</option>
            <option value="matcha">Matcha</option>
            <option value="midnight">Midnight Cozy</option>
          </select>
          <button className="btn danger" onClick={() => void window.pet.stopAll()}>
            Stop All (Ctrl+Shift+X)
          </button>
        </div>
      </header>

      <div className="stats-strip">
        <div className="xp-wrap">
          <div className="xp-label">Session XP: {xpPct}/100 to Level {stats.level + 1}</div>
          <div className="meter"><div style={{ width: `${xpPct}%` }} /></div>
        </div>
        <button className="btn secondary" onClick={() => window.pet.triggerGesture('type', 'At my desk.')}>Work at PC</button>
        <button className="btn secondary" onClick={() => window.pet.triggerGesture('sleep', 'Resting in bed.')}>Sleep in Bed</button>
        <button
          className="btn secondary"
          onClick={() => void savePartial({ look: { ...settings.look, showRoom: !(settings.look.showRoom ?? true) } })}
        >
          {settings.look.showRoom ?? true ? 'Hide Room' : 'Show Room'}
        </button>
        <button
          className="btn teal"
          onClick={async () => {
            await window.pet.startFocusTimer(25, 'Focus');
            notify('25-minute Focus timer started.');
          }}
        >
          25m Focus
        </button>
        <button
          className="btn secondary"
          onClick={async () => {
            await window.pet.startFocusTimer(5, 'Break');
            notify('5-minute Break timer started!');
          }}
        >
          5m Break
        </button>
      </div>

      <nav className="tabs">
        {(['look', 'personality', 'brains', 'permissions', 'memory'] as Tab[]).map((t) => (
          <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
            {t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </nav>

      <main>
        {banner && <div className={`status-banner${banner.err ? ' err' : ''}`}>{banner.text}</div>}

        {/* --- TAB 1: LOOK --- */}
        {tab === 'look' && (
          <>
            <div className="card">
              <h2>Your tenant</h2>
              <p className="hint">Choose a person and furnish their apartment. Drag the desk chair in the room. Click the tenant to talk.</p>
              <div className="row">
                <button className="btn teal" onClick={()=>savePartial({look:{...settings.look,illustrated:false,modelFile:''}})}>Built-in resident</button>
                <button className="btn secondary" onClick={()=>savePartial({look:{...settings.look,illustrated:true}})}>Illustrated mode</button>
                <select aria-label="Apartment palette" value={settings.look.decor||'Sage'} onChange={e=>savePartial({look:{...settings.look,decor:e.target.value}})}>
                  {['Sage','Rose','Dusk'].map(v=><option key={v}>{v}</option>)}
                </select>
              </div>
              <label><input type="checkbox" checked={settings.look.routineEnabled??false} onChange={e=>savePartial({look:{...settings.look,routineEnabled:e.target.checked}})}/> Follow a daily routine after five minutes without commands. Work during the day, relax in the evening and sleep from 11 pm to 7 am.</label>
              <p>Active appearance · {settings.look.illustrated?'Illustration':settings.look.modelFile?.split('|')[0]||'Built-in resident'}</p>
              <label>Import a self-contained GLB
                <input type="file" accept=".glb" onChange={async e=>{
                  const file=e.target.files?.[0];if(!file)return
                  e.target.value=''
                  try{
                    if(file.size>33554432)throw Error('Maximum size is 32 MB.')
                    const data=await file.arrayBuffer()
                    const asset=await parseModel(data)
                    await modelFile(data)
                    await savePartial({look:{...settings.look,illustrated:false,modelFile:file.name+'|'+Date.now()}})
                    notify(asset.clips.length?'Animations · '+asset.clips.map(c=>c.name).join(', '):'Static model. No animation clips found.')
                  }catch(err){notify(String(err),true)}
                }}/>
              </label>
              <p className="hint">Use a Y-up model facing +Z with in-place Idle, Walk, Sit, Sleep, Wave and Point clips. Missing motions use idle or the original pose. Importing replaces the previous local model.</p>
              <div className="row">{['Go home','Sit down','Work at desk','Go to bed','Come out','Wave'].map(cmd=><button className="btn secondary" key={cmd} onClick={async()=>notify((await window.pet.chat(cmd)).reply)}>{cmd}</button>)}</div>
            </div>
            <div className="card">
              <h2>Illustrated characters</h2>
              <p className="hint">
                Upload a photo of an anime character, a person, or any hero. Your configured AI model (from Brains) analyzes it and builds an illustrated avatar that walks, waves, points, thinks, talks, and moves its hands on your screen!
              </p>
              <div className="row" style={{ alignItems: 'flex-start' }}>
                <div className="preview-box" style={{ height: 176 }}>
                  {settings.look.use3DAvatar && petForms.find((f) => f.id === settings.look.activeFormId) ? (
                    <Avatar3D form={petForms.find((f) => f.id === settings.look.activeFormId)!} pose={previewPose} />
                  ) : morphPhoto ? (
                    <img src={morphPhoto} alt="Character upload" />
                  ) : (
                    <span className="hint">Upload photo to morph</span>
                  )}
                </div>
                <div className="col">
                  <label>Upload Character / Human Photo</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setMorphPhoto(await readFileAsDataUrl(f));
                    }}
                  />
                  <div className="row">
                    <div className="col">
                      <label>New Form Style</label>
                      <select value={morphStyle} onChange={(e) => setMorphStyle(e.target.value as FormStyle)}>
                        <option value="3d-anime">3D Anime Character</option>
                        <option value="3d-human">3D Human Being</option>
                        <option value="chibi-3d">Chibi 3D</option>
                      </select>
                    </div>
                    <div className="col">
                      <label>Character Name (optional)</label>
                      <input type="text" placeholder="e.g., Akira" value={morphName} onChange={(e) => setMorphName(e.target.value)} />
                    </div>
                  </div>
                  <label style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--ink)' }}>
                    <input type="checkbox" checked={morphUsePhotoFace} onChange={(e) => setMorphUsePhotoFace(e.target.checked)} />
                    Put the uploaded photo / portrait directly on the animated head
                  </label>
                  <label style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--ink)' }}>
                    <input type="checkbox" checked={morphGenPortrait} onChange={(e) => setMorphGenPortrait(e.target.checked)} />
                    Also generate a stylized 3D portrait (uses OpenAI DALL-E key if set)
                  </label>
                  <div className="row">
                    <button
                      className="btn teal"
                      disabled={morphBusy}
                      onClick={async () => {
                        setMorphBusy(true);
                        const res = await window.pet.morphPhotoToCharacter({
                          photoDataUrl: morphPhoto || '',
                          style: morphStyle,
                          nameHint: morphName,
                          usePhotoFace: morphUsePhotoFace,
                          generatePortrait: morphGenPortrait,
                        });
                        setMorphBusy(false);
                        if (res.ok && res.form) {
                          setPetForms(await window.pet.listPetForms());
                          setSettings(await window.pet.getSettings());
                          setPreviewPose('wave');
                          notify(res.note || `Morphed into ${res.form.name}!`);
                        } else {
                          notify(res.error || 'Could not morph character.', true);
                        }
                      }}
                    >
                      {morphBusy ? 'Creating 3D Form...' : 'Create New 3D Form & Switch'}
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label>Anime & Character Action Moves (trigger live on your desktop!)</label>
                <div className="row" style={{ marginTop: 6 }}>
                  {(['jump', 'float', 'domain', 'teleport', 'wave', 'talk', 'point', 'happy', 'think', 'type', 'sleep'] as PetPose[]).map((g) => (
                    <button
                      key={g}
                      className={`btn ${previewPose === g ? '' : 'secondary'}`}
                      onClick={() => {
                        setPreviewPose(g);
                        window.pet.triggerGesture(
                          g,
                          g === 'domain'
                            ? 'Domain Expansion: Unlimited Void!'
                            : g === 'float'
                              ? 'Infinity active!'
                              : g === 'jump'
                                ? 'Watch this jump!'
                                : g === 'teleport'
                                  ? 'Teleporting!'
                                  : undefined
                        );
                      }}
                    >
                      {g === 'domain' ? 'Domain / Six Eyes' : g[0].toUpperCase() + g.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              {settings.look.use3DAvatar && (
                <div>
                  <label>Test Hand Movements & Gestures (live on your pet!)</label>
                  <div className="row" style={{ marginTop: 6 }}>
                    {(['wave', 'talk', 'point', 'happy', 'think', 'stretch', 'walk', 'sit', 'sleep', 'sad'] as PetPose[]).map((g) => (
                      <button
                        key={g}
                        className={`btn ${previewPose === g ? '' : 'secondary'}`}
                        onClick={() => {
                          setPreviewPose(g);
                          window.pet.triggerGesture(g);
                        }}
                      >
                        {g[0].toUpperCase() + g.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {petForms.length > 0 && (
                <div>
                  <h3>Saved Forms (Switch Characters Anytime)</h3>
                  {petForms.map((pf) => (
                    <div key={pf.id} className="list-item" style={{ marginTop: 6 }}>
                      <span>
                        <strong>{pf.name}</strong> <span className="badge">{pf.style}</span>{' '}
                        <span className="hint">{pf.hairStyle} hair • {pf.accessory}</span>
                      </span>
                      <div className="row">
                        <button
                          className={`btn ${settings.look.activeFormId === pf.id ? 'teal' : 'secondary'}`}
                          onClick={async () => {
                            const next = await window.pet.activatePetForm(pf.id);
                            setSettings(next);
                            notify(`Switched to ${pf.name}!`);
                          }}
                        >
                          {settings.look.activeFormId === pf.id ? 'Active' : 'Become'}
                        </button>
                        <button
                          className="btn danger"
                          onClick={async () => {
                            await window.pet.deletePetForm(pf.id);
                            setPetForms(await window.pet.listPetForms());
                            setSettings(await window.pet.getSettings());
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                  <div className="row" style={{ marginTop: 8 }}>
                    <button
                      className="btn secondary"
                      onClick={async () => {
                        const next = await window.pet.activatePetForm(null);
                        setSettings(next);
                        notify('Switched back to illustrated mode!');
                      }}
                    >
                      Switch Back to illustrated mode
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="card">
              <h2>Appearance & Outfits</h2>
              <div className="row">
                <div className="preview-box">
                  {settings.look.useSpriteSheet && settings.look.spriteSheetDataUrl ? (
                    <img src={settings.look.spriteSheetDataUrl} alt="Sprite sheet" />
                  ) : settings.look.photoDataUrl ? (
                    <img src={settings.look.photoDataUrl} alt="Portrait" />
                  ) : (
                    <span className="hint">default illustration SVG</span>
                  )}
                </div>
                <div className="col">
                  <label>Upload a photo of a dog, person, or character</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const url = await readFileAsDataUrl(f);
                      await savePartial({ look: { ...settings.look, illustrated:true, photoDataUrl: url, useSpriteSheet: false } });
                      notify('Photo saved! Animating as a lively cut-out puppet.');
                    }}
                  />
                  <div className="row">
                    <button
                      className="btn secondary"
                      onClick={() => void savePartial({ look: { ...settings.look, photoDataUrl: null, spriteSheetDataUrl: null, useSpriteSheet: false } })}
                    >
                      Use default illustration
                    </button>
                    {settings.look.spriteSheetDataUrl && (
                      <button
                        className="btn teal"
                        onClick={() => void savePartial({ look: { ...settings.look, useSpriteSheet: !settings.look.useSpriteSheet } })}
                      >
                        {settings.look.useSpriteSheet ? 'Switch to Puppet' : 'Use Sprite Sheet'}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="row">
                <div className="col">
                  <label>Size ({Math.round(settings.look.size * 100)}%)</label>
                  <input
                    type="range"
                    min="0.6"
                    max="1.6"
                    step="0.05"
                    value={settings.look.size}
                    onChange={(e) => void savePartial({ look: { ...settings.look, size: Number(e.target.value) } })}
                  />
                </div>
                <div className="col">
                  <label>Outfit (for default pet)</label>
                  <select
                    value={settings.look.outfit}
                    onChange={(e) => void savePartial({ look: { ...settings.look, outfit: e.target.value as Outfit } })}
                  >
                    <option value="none">None</option>
                    <option value="scarf">Teal Scarf</option>
                    <option value="glasses">Round Glasses</option>
                    <option value="hat">Top Hat</option>
                    <option value="bow">Pink Bow</option>
                    <option value="cape">Hero Cape</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="card">
              <h2>AI Sprite Sheet Generator</h2>
              <p className="hint">
                Generates a 4×2 sprite sheet (idle, walk, sit, sleep, talk, point, happy, sad) when an OpenAI key is configured. Without one, your photo smoothly animates as a puppet!
              </p>
              <div className="row">
                <input
                  type="text"
                  placeholder="Optional style hint (e.g., cozy watercolor corgi)"
                  value={spriteStyle}
                  onChange={(e) => setSpriteStyle(e.target.value)}
                />
                <button
                  className="btn"
                  disabled={spriteBusy}
                  onClick={async () => {
                    setSpriteBusy(true);
                    const res = await window.pet.generateSpriteSheet(settings.look.photoDataUrl || '', spriteStyle);
                    setSpriteBusy(false);
                    if (res.ok && res.dataUrl) {
                      await savePartial({ look: { ...settings.look, spriteSheetDataUrl: res.dataUrl, useSpriteSheet: true } });
                      notify('Sprite sheet generated and active!');
                    } else {
                      notify(res.error || 'Could not generate sprite sheet.', true);
                    }
                  }}
                >
                  {spriteBusy ? 'Generating...' : 'Generate / Regenerate'}
                </button>
              </div>
            </div>
          </>
        )}

        {/* --- TAB 2: PERSONALITY (+ VOICE PANEL) --- */}
        {tab === 'personality' && (
          <>
            <div className="card">
              <h2>Personality & Presets</h2>
              <div className="row">
                <div className="col">
                  <label>Name</label>
                  <input
                    type="text"
                    value={settings.personality.name}
                    onChange={(e) => void savePartial({ personality: { ...settings.personality, name: e.target.value } })}
                  />
                </div>
                <div className="col">
                  <label>Species</label>
                  <select
                    value={settings.personality.species}
                    onChange={(e) => void savePartial({ personality: { ...settings.personality, species: e.target.value as Species } })}
                  >
                    <option value="dog">Dog</option>
                    <option value="cat">Cat</option>
                    <option value="human">Human</option>
                    <option value="character">Character</option>
                  </select>
                </div>
                <div className="col">
                  <label>Preset</label>
                  <select
                    value={settings.personality.preset}
                    onChange={(e) => {
                      const p = PRESETS[e.target.value];
                      if (p) {
                        void savePartial({
                          personality: { ...settings.personality, preset: e.target.value, species: p.species, instructions: p.instructions },
                        });
                      }
                    }}
                  >
                    {Object.keys(PRESETS).map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <label>How it speaks, replies, and acts</label>
              <textarea
                value={settings.personality.instructions}
                onChange={(e) => void savePartial({ personality: { ...settings.personality, instructions: e.target.value } })}
              />
            </div>

            <div className="card">
              <h2>Voice Panel (Custom Voice Cloning & Reactions)</h2>
              <p className="hint">
                Upload a clean 30s–3m voice sample. Only clone your own voice or a voice whose owner has explicitly agreed.
              </p>
              <div className="grid2">
                <div className="col">
                  <label>Voice Name</label>
                  <input type="text" placeholder="e.g., Warm Narrator" value={vName} onChange={(e) => setVName(e.target.value)} />
                  <label>Engine</label>
                  <select value={vProvider} onChange={(e) => setVProvider(e.target.value as VoiceProfile['provider'])}>
                    <option value="system">System Speech (free)</option>
                    <option value="elevenlabs">ElevenLabs Clone API</option>
                    <option value="openai">OpenAI TTS</option>
                    <option value="local_xtts">Local XTTS (profile)</option>
                    <option value="local_openvoice">Local OpenVoice (profile)</option>
                  </select>
                  <label>Voice Sample (wav/mp3/ogg)</label>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setVSampleExt(f.name.split('.').pop() || 'wav');
                      setVSampleUrl(await readFileAsDataUrl(f));
                    }}
                  />
                </div>
                <div className="col">
                  <label>Speed ({vSpeed.toFixed(2)}×)</label>
                  <input type="range" min="0.7" max="1.4" step="0.05" value={vSpeed} onChange={(e) => setVSpeed(Number(e.target.value))} />
                  <label>Pitch ({vPitch.toFixed(2)}×)</label>
                  <input type="range" min="0.7" max="1.4" step="0.05" value={vPitch} onChange={(e) => setVPitch(Number(e.target.value))} />
                  <label>Emotion</label>
                  <select value={vEmotion} onChange={(e) => setVEmotion(e.target.value as VoiceProfile['emotion'])}>
                    <option value="warm">Warm</option>
                    <option value="cheerful">Cheerful</option>
                    <option value="calm">Calm</option>
                    <option value="excited">Excited</option>
                    <option value="gentle">Gentle</option>
                  </select>
                </div>
              </div>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--ink)' }}>
                <input type="checkbox" checked={vConsent} onChange={(e) => setVConsent(e.target.checked)} />
                I confirm this is my own voice, or the voice owner has agreed to let me use it.
              </label>
              <div className="row">
                <button
                  className="btn secondary"
                  onClick={() => {
                    if ('speechSynthesis' in window) {
                      const u = new SpeechSynthesisUtterance(`Hi! I am ${settings.personality.name}.`);
                      u.rate = vSpeed;
                      u.pitch = vPitch;
                      window.speechSynthesis.speak(u);
                    }
                  }}
                >
                  Preview
                </button>
                <button
                  className="btn teal"
                  onClick={async () => {
                    const res = await window.pet.saveVoice({
                      name: vName,
                      provider: vProvider,
                      sampleDataUrl: vSampleUrl,
                      sampleExt: vSampleExt,
                      speed: vSpeed,
                      pitch: vPitch,
                      emotion: vEmotion,
                      consentConfirmed: vConsent,
                    });
                    if (res.ok && res.voice) {
                      setVoices(await window.pet.listVoices());
                      await savePartial({ personality: { ...settings.personality, activeVoiceId: res.voice.id } });
                      setVName('');
                      setVSampleUrl(undefined);
                      notify(`Saved voice "${res.voice.name}".`);
                    } else {
                      notify(res.error || 'Could not save voice.', true);
                    }
                  }}
                >
                  Save Voice
                </button>
              </div>

              {voices.length > 0 && (
                <div>
                  <h3>Saved Voices</h3>
                  {voices.map((v) => (
                    <div key={v.id} className="list-item" style={{ marginTop: 6 }}>
                      <div>
                        <strong>{v.name}</strong> <span className="badge">{v.provider}</span>{' '}
                        <span className="hint">{v.emotion} • {v.speed}×</span>
                      </div>
                      <div className="row">
                        <button
                          className={`btn ${settings.personality.activeVoiceId === v.id ? 'teal' : 'secondary'}`}
                          onClick={() => void savePartial({ personality: { ...settings.personality, activeVoiceId: v.id } })}
                        >
                          {settings.personality.activeVoiceId === v.id ? 'Active' : 'Use'}
                        </button>
                        <button
                          className="btn danger"
                          onClick={async () => {
                            await window.pet.deleteVoice(v.id);
                            setVoices(await window.pet.listVoices());
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <hr style={{ border: 'none', borderTop: '1px dashed var(--border)', width: '100%' }} />
              <h3>Voice Reaction Audio Clips</h3>
              <div className="row">
                <input type="text" placeholder="Label (e.g., Soft bark)" value={rLabel} onChange={(e) => setRLabel(e.target.value)} style={{ maxWidth: 200 }} />
                <select value={rKind} onChange={(e) => setRKind(e.target.value as ReactionSound['kind'])} style={{ maxWidth: 120 }}>
                  <option value="bark">Bark</option>
                  <option value="meow">Meow</option>
                  <option value="chirp">Chirp</option>
                  <option value="other">Other</option>
                </select>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const url = await readFileAsDataUrl(f);
                    await window.pet.saveReaction({
                      label: rLabel || f.name,
                      kind: rKind,
                      audioDataUrl: url,
                      ext: f.name.split('.').pop() || 'wav',
                    });
                    setReactions(await window.pet.listReactions());
                    setRLabel('');
                    notify('Reaction sound saved!');
                  }}
                />
              </div>
              {reactions.map((rx) => (
                <div key={rx.id} className="list-item">
                  <span>
                    <strong>{rx.label}</strong> <span className="badge">{rx.kind}</span>
                  </span>
                  <button
                    className="btn danger"
                    onClick={async () => {
                      await window.pet.deleteReaction(rx.id);
                      setReactions(await window.pet.listReactions());
                    }}
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>

            <div className="card">
              <h2>Test Chat</h2>
              <div className="chat-box">
                {testMsgs.length === 0 && <span className="hint">Say hello to test your pet’s personality!</span>}
                {testMsgs.map((m, i) => (
                  <div key={i} className={`msg ${m.role}`}>
                    {m.text}
                  </div>
                ))}
              </div>
              <div className="row">
                <input
                  type="text"
                  placeholder="Type a message..."
                  value={testInput}
                  onChange={(e) => setTestInput(e.target.value)}
                  onKeyDown={async (e) => {
                    if (e.key === 'Enter' && testInput.trim()) {
                      const q = testInput.trim();
                      setTestInput('');
                      setTestMsgs((p) => [...p, { role: 'user', text: q }]);
                      const r = await window.pet.chat(q);
                      setTestMsgs((p) => [...p, { role: 'assistant', text: r.error || r.reply }]);
                    }
                  }}
                />
                <button
                  className="btn"
                  onClick={async () => {
                    if (!testInput.trim()) return;
                    const q = testInput.trim();
                    setTestInput('');
                    setTestMsgs((p) => [...p, { role: 'user', text: q }]);
                    const r = await window.pet.chat(q);
                    setTestMsgs((p) => [...p, { role: 'assistant', text: r.error || r.reply }]);
                  }}
                >
                  Send
                </button>
              </div>
            </div>
          </>
        )}

        {/* --- TAB 3: BRAINS --- */}
        {tab === 'brains' && (
          <>
            <div className="card">
              <h2>Daily Cost & Auto Mode</h2>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div>
                  <strong>Today: ${cost.todayUsd.toFixed(4)}</strong>{' '}
                  <span className="hint">/ ${cost.dailyCapUsd.toFixed(2)} cap ({cost.recentCount} calls)</span>
                </div>
                <div className="row">
                  <label>Spending Cap ($)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    style={{ width: 90 }}
                    value={settings.brains.dailySpendCapUsd}
                    onChange={(e) => void savePartial({ brains: { ...settings.brains, dailySpendCapUsd: Number(e.target.value) } })}
                  />
                </div>
              </div>
              <div className="meter">
                <div style={{ width: `${capPct}%`, background: capPct > 85 ? 'var(--danger)' : 'var(--teal)' }} />
              </div>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--ink)' }}>
                <input
                  type="checkbox"
                  checked={settings.brains.autoMode}
                  onChange={(e) => void savePartial({ brains: { ...settings.brains, autoMode: e.target.checked } })}
                />
                Auto mode (cheap/fast model for chat & typos, strong model for coding, vision model for screen, automatic fallback)
              </label>
              <div className="row">
                <span className="badge">Fast: {settings.brains.fastModel || 'auto'}</span>
                <span className="badge">Strong: {settings.brains.strongModel || 'auto'}</span>
                <span className="badge">Vision: {settings.brains.visionModel || 'auto'}</span>
              </div>
              <div className="row">
                <button
                  className="btn teal"
                  onClick={async () => {
                    const { sweep } = await window.pet.saveKey({
                      provider: 'ollama',
                      label: 'Local Ollama',
                      apiKey: '',
                      baseUrl: 'http://127.0.0.1:11434',
                    });
                    setKeys(await window.pet.listKeys());
                    setSettings(await window.pet.getSettings());
                    if (sweep.ok) {
                      notify(`Auto-connected Ollama! Found ${sweep.availableModels.length} local model(s).`);
                    } else {
                      notify('Ollama not detected at 127.0.0.1:11434 (start Ollama first).', true);
                    }
                  }}
                >
                  Auto-Connect Local Ollama
                </button>
                {keys.length > 0 && (
                  <button
                    className="btn secondary"
                    onClick={async () => {
                      let count = 0;
                      for (const k of keys) {
                        if (!k.enabled) continue;
                        const s = await window.pet.sweepKeyModels(k.id);
                        if (s.ok) count += s.availableModels.length;
                      }
                      setSettings(await window.pet.getSettings());
                      notify(`Re-swept all active keys (${count} models discovered & Auto updated)!`);
                    }}
                  >
                    Re-Sweep All Keys
                  </button>
                )}
              </div>
            </div>

            <div className="card">
              <h2>Add API Key (encrypted with Windows DPAPI)</h2>
              <div className="grid2">
                <div className="col">
                  <label>Provider</label>
                  <select value={newProvider} onChange={(e) => setNewProvider(e.target.value as ProviderId)}>
                    <option value="openai">OpenAI</option>
                    <option value="anthropic">Anthropic</option>
                    <option value="gemini">Gemini</option>
                    <option value="openrouter">OpenRouter</option>
                    <option value="ollama">Local Ollama</option>
                    <option value="elevenlabs">ElevenLabs (Voice)</option>
                  </select>
                </div>
                <div className="col">
                  <label>Label</label>
                  <input type="text" placeholder="e.g., Personal Gemini" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} />
                </div>
                {newProvider !== 'ollama' && (
                  <div className="col">
                    <label>API Key</label>
                    <input type="password" placeholder="sk-..." value={newApiKey} onChange={(e) => setNewApiKey(e.target.value)} />
                  </div>
                )}
                <div className="col">
                  <label>Default Model (optional)</label>
                  <input type="text" placeholder="auto default" value={newModel} onChange={(e) => setNewModel(e.target.value)} />
                </div>
              </div>
              <div className="row">
                <button
                  className="btn teal"
                  onClick={async () => {
                    if (newProvider !== 'ollama' && !newApiKey.trim()) {
                      notify('Please paste an API key.', true);
                      return;
                    }
                    const { sweep } = await window.pet.saveKey({
                      provider: newProvider,
                      label: newLabel || newProvider,
                      apiKey: newApiKey,
                      baseUrl: newBaseUrl || undefined,
                      defaultModel: newModel || undefined,
                    });
                    setNewApiKey('');
                    setNewLabel('');
                    setNewModel('');
                    setNewBaseUrl('');
                    setKeys(await window.pet.listKeys());
                    setSettings(await window.pet.getSettings());
                    if (sweep.ok) {
                      notify(
                        `Swept ${sweep.availableModels.length} models & set Auto! Fast: ${sweep.pickedFast || 'auto'} • Strong: ${sweep.pickedStrong || 'auto'} • Vision: ${sweep.pickedVision || 'auto'}`
                      );
                    } else {
                      notify(sweep.error || 'Key saved with smart defaults.');
                    }
                  }}
                >
                  Save Key
                </button>
              </div>
              {keys.map((k) => (
                <div key={k.id} className="list-item">
                  <div>
                    <strong>{k.label}</strong> <span className="badge">{k.provider}</span>{' '}
                    <span className="hint">{k.defaultModel} • {k.maskedKey}</span>
                  </div>
                  <div className="row">
                    <button
                      className="btn teal"
                      onClick={async () => {
                        const sweep = await window.pet.sweepKeyModels(k.id);
                        setSettings(await window.pet.getSettings());
                        if (sweep.ok) {
                          notify(
                            `Found ${sweep.availableModels.length} models! Fast: ${sweep.pickedFast} • Strong: ${sweep.pickedStrong} • Vision: ${sweep.pickedVision}`
                          );
                        } else {
                          notify(sweep.error || 'Could not sweep models.', true);
                        }
                      }}
                    >
                      Re-Sweep Auto
                    </button>
                    <button
                      className="btn secondary"
                      onClick={async () => {
                        await window.pet.toggleKey(k.id, !k.enabled);
                        setKeys(await window.pet.listKeys());
                      }}
                    >
                      {k.enabled ? 'Enabled' : 'Paused'}
                    </button>
                    <button
                      className="btn danger"
                      onClick={async () => {
                        await window.pet.deleteKey(k.id);
                        setKeys(await window.pet.listKeys());
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* --- TAB 4: PERMISSIONS (+ PHONE PAIRING) --- */}
        {tab === 'permissions' && (
          <>
            <div className="card">
              <h2>Safety & Permissions</h2>
              <div className="row" style={{ marginBottom: 6 }}>
                <button
                  className="btn teal"
                  onClick={() =>
                    void savePartial({
                      permissions: {
                        ...settings.permissions,
                        screen: true,
                        mic: true,
                        keyboard: true,
                        mouse: true,
                        windowControl: true,
                        clipboard: true,
                        notifications: true,
                        terminal: true,
                        files: true,
                        watchingPaused: false,
                      },
                    })
                  }
                >
                  Enable All Permissions
                </button>
                <button
                  className="btn secondary"
                  onClick={() =>
                    void savePartial({
                      permissions: {
                        ...settings.permissions,
                        screen: false,
                        mic: false,
                        keyboard: false,
                        mouse: false,
                        windowControl: false,
                        terminal: false,
                        files: false,
                        watchingPaused: true,
                      },
                    })
                  }
                >
                  Pause All / Safe Mode
                </button>
              </div>
              {(
                [
                  ['screen', 'Screen watching (HD live mirror & frame sent only when changed, never blocked sites)'],
                  ['mic', 'Microphone (Ctrl+Alt+Space talk toggle & push-to-talk)'],
                  ['keyboard', 'Keyboard control (type, paste messages, apply fixes with Tab)'],
                  ['mouse', 'Mouse & click control (move cursor, click buttons, scroll screen)'],
                  ['windowControl', 'Window management (focus, switch, arrange active apps)'],
                  ['clipboard', 'Clipboard access (copy/paste drafted messages & snippets)'],
                  ['notifications', 'Desktop notifications (reminders, timers & alerts)'],
                  ['terminal', 'Terminal (asks before risky commands)'],
                  ['files', 'Files (creates undo backups before edits)'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="switch-row">
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={settings.permissions[key]}
                    onChange={(e) =>
                      void savePartial({ permissions: { ...settings.permissions, [key]: e.target.checked } })
                    }
                  />
                </div>
              ))}

              <div className="row" style={{ marginTop: 8 }}>
                <div className="col">
                  <label>Typing Correction Level</label>
                  <select
                    value={settings.permissions.correctionLevel}
                    onChange={(e) =>
                      void savePartial({
                        permissions: { ...settings.permissions, correctionLevel: e.target.value as AppSettings['permissions']['correctionLevel'] },
                      })
                    }
                  >
                    <option value="off">Off</option>
                    <option value="gentle">Gentle (typos, code, math)</option>
                    <option value="strict">Strict (+ grammar checks)</option>
                  </select>
                </div>
                <button
                  className="btn secondary"
                  onClick={() => void window.pet.toggleWatchPause(!settings.permissions.watchingPaused)}
                >
                  {settings.permissions.watchingPaused ? 'Resume Watching' : 'Pause Watching'}
                </button>
              </div>

              <label>Blocklist (never capture these windows/sites, comma-separated)</label>
              <input
                type="text"
                value={settings.permissions.blocklist.join(', ')}
                onChange={(e) =>
                  void savePartial({
                    permissions: {
                      ...settings.permissions,
                      blocklist: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                    },
                  })
                }
              />
            </div>

            <div className="card">
              <h2>Try Live Typing Checker</h2>
              <div className="row">
                <input
                  type="text"
                  placeholder="Try: I wrote teh code adn 2 + 2 = 5"
                  value={draftCheck}
                  onChange={(e) => setDraftCheck(e.target.value)}
                />
                <button
                  className="btn teal"
                  onClick={async () => {
                    const s = await window.pet.checkDraftText(draftCheck, 460, 260);
                    setDraftResult(s ? `Caught ${s.kind}: "${s.original}" → "${s.suggestion}" (${s.explanation})` : 'Looks clean!');
                  }}
                >
                  Check
                </button>
              </div>
              {draftResult && <span className="hint">{draftResult}</span>}
            </div>

            <div className="card">
              <h2>Phone & Door (Android Companion)</h2>
              <div className="row">
                <div className="qr-wrap">
                  {pairing?.qrDataUrl ? <img src={pairing.qrDataUrl} alt="Pair QR" /> : <span className="hint">Loading QR...</span>}
                </div>
                <div className="col">
                  <div>
                    <strong>Status:</strong>{' '}
                    {pairing?.connectedDevice ? `Paired with ${pairing.connectedDevice}` : 'Waiting for Android app scan'}
                  </div>
                  <div className="hint">
                    LAN: {pairing?.lanIps.join(', ')}:{pairing?.port} • Encrypted with AES-256-GCM
                  </div>
                  <div className="row">
                    <button
                      className="btn"
                      onClick={async () => {
                        const r = await window.pet.sendPetToPhone();
                        notify(r.message);
                      }}
                    >
                      Send to Phone → Door
                    </button>
                    <button
                      className="btn secondary"
                      onClick={async () => {
                        const r = await window.pet.recallPetFromPhone();
                        notify(r.message);
                      }}
                    >
                      Call Back Home
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {/* --- TAB 5: MEMORY (+ ACTION LOG & ROUTINES) --- */}
        {tab === 'memory' && (
          <>
            <div className="card">
              <h2>Memories</h2>
              <div className="row">
                <input
                  type="text"
                  placeholder="Search memories..."
                  value={memSearch}
                  onChange={async (e) => {
                    setMemSearch(e.target.value);
                    setMemories(await window.pet.listMemories(e.target.value));
                  }}
                />
              </div>
              <div className="row">
                <select value={memCat} onChange={(e) => setMemCat(e.target.value as MemoryItem['category'])} style={{ maxWidth: 140 }}>
                  <option value="profile">Profile</option>
                  <option value="habit">Habit</option>
                  <option value="preference">Preference</option>
                  <option value="fact">Fact</option>
                </select>
                <input type="text" placeholder="Add a memory..." value={memInput} onChange={(e) => setMemInput(e.target.value)} />
                <button
                  className="btn teal"
                  onClick={async () => {
                    if (!memInput.trim()) return;
                    await window.pet.addMemory(memCat, memInput);
                    setMemInput('');
                    setMemories(await window.pet.listMemories(memSearch));
                  }}
                >
                  Add
                </button>
              </div>
              {memories.map((m) => (
                <div key={m.id} className="list-item">
                  <span>
                    <span className="badge">{m.category}</span> {m.content}
                  </span>
                  <button
                    className="btn danger"
                    onClick={async () => {
                      await window.pet.deleteMemory(m.id);
                      setMemories(await window.pet.listMemories(memSearch));
                    }}
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>

            <div className="card">
              <h2>Saved Routines</h2>
              <div className="row">
                <input type="text" placeholder="Name (e.g., Morning)" value={routineName} onChange={(e) => setRoutineName(e.target.value)} />
                <input type="text" placeholder="Trigger phrase" value={routineTrigger} onChange={(e) => setRoutineTrigger(e.target.value)} />
                <input type="text" placeholder="Speak line" value={routineStep} onChange={(e) => setRoutineStep(e.target.value)} />
                <button
                  className="btn teal"
                  onClick={async () => {
                    if (!routineName.trim() || !routineTrigger.trim()) return;
                    await window.pet.saveRoutine({
                      name: routineName,
                      triggerPhrase: routineTrigger,
                      steps: [{ id: String(Date.now()), type: 'speak', value: routineStep || `Starting ${routineName}` }],
                    });
                    setRoutineName('');
                    setRoutineTrigger('');
                    setRoutineStep('');
                    setRoutines(await window.pet.listRoutines());
                  }}
                >
                  Save
                </button>
              </div>
              {routines.map((r) => (
                <div key={r.id} className="list-item">
                  <span>
                    <strong>{r.name}</strong> <span className="hint">"{r.triggerPhrase}"</span>
                  </span>
                  <div className="row">
                    <button
                      className="btn secondary"
                      onClick={async () => {
                        const res = await window.pet.runRoutine(r.id);
                        notify(res.message);
                      }}
                    >
                      Run
                    </button>
                    <button
                      className="btn danger"
                      onClick={async () => {
                        await window.pet.deleteRoutine(r.id);
                        setRoutines(await window.pet.listRoutines());
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="card">
              <h2>Quick Sticky Note & Wellness Nudges</h2>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--ink)' }}>
                <input
                  type="checkbox"
                  checked={stats.wellnessNudges}
                  onChange={async (e) => setStats(await window.pet.updateStats({ wellnessNudges: e.target.checked }))}
                />
                Gentle water, posture, and 20-20-20 eye-break reminders every 45 min
              </label>
              <textarea
                placeholder="Jot down quick notes, goals, or reminders here..."
                value={stats.stickyNote}
                onChange={(e) => setStats((p) => ({ ...p, stickyNote: e.target.value }))}
                onBlur={() => void window.pet.updateStats({ stickyNote: stats.stickyNote })}
              />
              <span className="hint">Auto-saved locally when you click outside the box.</span>
            </div>

            <div className="card">
              <h2>Action Log & Undo</h2>
              {actions.length === 0 && <span className="hint">No actions logged yet.</span>}
              {actions.map((a) => (
                <div key={a.id} className="list-item">
                  <span>
                    <span className="badge">{a.status}</span> {a.summary}
                  </span>
                  {a.undoAvailable && (
                    <button
                      className="btn secondary"
                      onClick={async () => {
                        const r = await window.pet.undoAction(a.id);
                        notify(r.message, !r.ok);
                        setActions(await window.pet.listActions());
                      }}
                    >
                      Undo
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </main>
      <footer
        style={{
          padding: '10px 24px',
          borderTop: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '12px',
          color: 'var(--muted)',
          background: 'var(--card)',
          backdropFilter: 'blur(14px)',
        }}
      >
        <span>
          Created and developed by <strong style={{ color: 'var(--ink)' }}>KAIN</strong> in{' '}
          <strong style={{ color: 'var(--ink)' }}>KAIN CORP</strong>
        </span>
        <span className="row" style={{ gap: 10 }}>
          <button
            className="btn secondary"
            style={{ padding: '4px 10px', fontSize: '11.5px' }}
            onClick={() => window.pet.openExternal('https://github.com/KAIN-CORP')}
          >
            GitHub
          </button>
          <button
            className="btn secondary"
            style={{ padding: '4px 10px', fontSize: '11.5px' }}
            onClick={() => window.pet.openExternal('https://www.linkedin.com/company/kain-corp/')}
          >
            LinkedIn
          </button>
          <button
            className="btn secondary"
            style={{ padding: '4px 10px', fontSize: '11.5px' }}
            onClick={() => window.pet.openExternal('https://www.instagram.com/nyxora_23/')}
          >
            Instagram
          </button>
        </span>
      </footer>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Dashboard />);
