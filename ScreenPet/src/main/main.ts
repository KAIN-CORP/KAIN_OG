import {tabAction,rememberWindow,activateWindow} from './tab'
import { app, BrowserWindow, clipboard, globalShortcut, ipcMain, Menu, nativeImage, screen, shell, Tray } from 'electron';
import { existsSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AppSettings, PendingConfirmation, TaskTier, TypingSuggestion } from '../shared/types';
import { LocalActions } from './actions';
import { AIRouter } from './ai';
import { ScreenPetDB } from './db';
import { PhonePairingServer } from './pairing';
import { detectRiskyIntent, frameUntrustedData } from './safety';
import { VoiceManager } from './voice';
import { ScreenWatcher } from './watcher';

const isSmoke = process.argv.includes('--smoke');
const openDashboardOnLaunch = process.argv.includes('--open-dashboard');
(app as unknown as { isQuitting?: boolean }).isQuitting = false;
app.on('before-quit', () => {
  (app as unknown as { isQuitting?: boolean }).isQuitting = true;
});
if (isSmoke) app.setPath('userData', join(__dirname, 'test-profile'));
if (!isSmoke && !app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => {
  openDashboard('look');
});

let tray: Tray | null = null;
let overlayWin: BrowserWindow | null = null;
let dashboardWin: BrowserWindow | null = null;
let currentAbort: AbortController | null = null;
const pendingConfirmations = new Map<
  string,
  {
    confirm: PendingConfirmation;
    originalText: string;
    meta?:
      | { kind: 'whatsapp'; contact: string; message: string }
      | { kind: 'email'; to: string; subject: string; body: string };
  }
>();

function emitAll(event: string, ...args: unknown[]) {
  if (overlayWin && !overlayWin.isDestroyed()) overlayWin.webContents.send('pet-event', event, ...args);
  if (dashboardWin && !dashboardWin.isDestroyed()) dashboardWin.webContents.send('pet-event', event, ...args);
}

function getAppIconPath(): string {
  const ico = join(__dirname, '../assets/icon.ico');
  const png = join(__dirname, '../assets/icon.png');
  return existsSync(ico) ? ico : png;
}

function createTrayIcon(): Electron.NativeImage {
  const p = getAppIconPath();
  if (existsSync(p)) {
    const img = nativeImage.createFromPath(p);
    if (!img.isEmpty()) return img.resize({ width: 32, height: 32 });
  }
  const pixels = Buffer.alloc(32 * 32 * 4);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const d = (a: number, b: number) => Math.hypot(Math.abs(x - 15.5) - a, y - b);
      if (d(0, 17) < 14 || d(10, 7) < 6) {
        pixels.writeUInt32BE(d(6, 15) < 2 || d(0, 21) < 3 ? 0x242135ff : 0x439effff, (32 * y + x) * 4);
      }
    }
  }
  return nativeImage.createFromBitmap(pixels, { width: 32, height: 32 });
}

function openDashboard(tab?: string) {
  if (dashboardWin && !dashboardWin.isDestroyed()) {
    dashboardWin.show();
    dashboardWin.focus();
    if (tab) dashboardWin.webContents.send('pet-event', 'selectTab', tab);
    return;
  }
  dashboardWin = new BrowserWindow({
    width: 980,
    height: 700,
    minWidth: 760,
    minHeight: 540,
    title: 'Assistant Studio',
    icon: getAppIconPath(),
    transparent: false,
    opacity: 0.94,
    backgroundColor: '#f6efe4',
    ...(process.platform === 'win32' ? { backgroundMaterial: 'acrylic' as const } : {}),
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      sandbox: true,
      contextIsolation: true,
    },
  });
  dashboardWin.setMenuBarVisibility(false);
  dashboardWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  dashboardWin.on('close', (e) => {
    // Keep app running quietly in the background / system tray when Settings window is closed
    if (!(app as unknown as { isQuitting?: boolean }).isQuitting && dashboardWin && !dashboardWin.isDestroyed()) {
      e.preventDefault();
      dashboardWin.hide();
    }
  });
  dashboardWin.on('closed', () => {
    dashboardWin = null;
  });
  void dashboardWin.loadFile(join(__dirname, '../dashboard.html')).then(() => {
    if (tab && dashboardWin && !dashboardWin.isDestroyed()) {
      dashboardWin.webContents.send('pet-event', 'selectTab', tab);
    }
  });
}

app.whenReady().then(async () => {
  const userData = app.getPath('userData');
  // Ensure windows.ps1 is beside dist/main.js
  const psSrc = join(__dirname, '../src/main/windows.ps1');
  const psDst = join(__dirname, 'windows.ps1');
  if (existsSync(psSrc) && !existsSync(psDst)) {
    try {
      copyFileSync(psSrc, psDst);
    } catch {
      // ignore
    }
  }

  const db = new ScreenPetDB(userData);
  if(isSmoke){
    const s=db.getSettings()
    db.updateSettings({permissions:{...s.permissions,mouse:false,windowControl:false},look:{...s.look,modelFile:'',illustrated:false,showRoom:true}})
  }
  const ai = new AIRouter(db);
  const voice = new VoiceManager(db, userData);
  const actions = new LocalActions(db, emitAll);
  const watcher = new ScreenWatcher(db, __dirname, emitAll);
  const pairing = new PhonePairingServer(db, emitAll);

  if (!isSmoke) {
    watcher.start();
    pairing.start();

  }

  const area = () => screen.getPrimaryDisplay().workArea;
  overlayWin = new BrowserWindow({
    ...area(),
    transparent: true,
    frame: false,
    show: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: true,
    resizable: false,
    hasShadow: false,
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      backgroundThrottling: false,
      sandbox: true,
      contextIsolation: true,
    },
  });
  let overlayHiddenByUser = false;
  const enforceTopmost = () => {
    if (!overlayWin || overlayWin.isDestroyed() || overlayHiddenByUser) return;
    if (overlayWin.isMinimized()) overlayWin.restore();
    if (!overlayWin.isVisible()) overlayWin.showInactive();
    overlayWin.setAlwaysOnTop(true, 'screen-saver');
    overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    overlayWin.moveTop();
  };

  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlayWin.setIgnoreMouseEvents(true);
  overlayWin.on('minimize', () => {
    if (!overlayHiddenByUser) {
      setTimeout(enforceTopmost, 60);
    }
  });
  overlayWin.on('blur', () => {
    if (!isSmoke) setTimeout(enforceTopmost, 120);
  });
  overlayWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  overlayWin.webContents.on('will-navigate', (e) => e.preventDefault());
  screen.on('display-metrics-changed', () => {
    if (overlayWin && !overlayWin.isDestroyed()) overlayWin.setBounds(area());
  });

  const buildMenu = () =>
    Menu.buildFromTemplate([
      ...(['Roam', 'Follow', 'Play', 'Sleep', 'Quiet'] as const).map((label) => ({
        label: label==='Play'?'Run':label,
        click: () => emitAll('mode', label),
      })),
      { type: 'separator' },
      { label: 'Go Code at PC', click: () => emitAll('roomTask', { kind: 'code', label: 'READY TO CODE' }) },
      { label: 'Sleep in Bed', click: () => emitAll('roomTask', { kind: 'sleep' }) },
      { label: 'Come Out to Screen', click: () => emitAll('roomTask', { kind: 'out' }) },
      { type: 'separator' },
      { label: 'Ask / Chat', click: () => emitAll('toggleChat') },
      { label: 'Open Studio Settings', click: () => openDashboard('look') },
      {
        label: 'Run in Background (Hide Overlay)',
        click: () => {
          overlayHiddenByUser = true;
          if (overlayWin && !overlayWin.isDestroyed()) overlayWin.hide();
        },
      },
      {
        label: 'Show Overlay',
        click: () => {
          overlayHiddenByUser = false;
          enforceTopmost();
        },
      },
      { label: 'Pause Watching', click: () => void togglePause(true) },
      { label: 'Send to Phone (Door)', click: () => pairing.sendPetToPhone() },
      { type: 'separator' },
      { label: 'Stop Everything (Ctrl+Shift+X)', click: () => stopAll() },
      { label: 'Quit Assistant', click: () => app.quit() },
    ]);

  let flight:AbortController|undefined
  let fixturePid:number|undefined
  const stopAll = () => {
    flight?.abort()
    emitAll('cancelFlight')
    if (currentAbort) {
      currentAbort.abort();
      currentAbort = null;
    }
    actions.stopAll();
    emitAll('say', 'Stopped everything!');
  };

  const togglePause = async (paused: boolean) => {
    const s = db.getSettings();
    const next = db.updateSettings({ permissions: { ...s.permissions, watchingPaused: paused } });
    emitAll('settingsUpdated', next);
    emitAll('watchState', { watching: next.permissions.screen && !paused, paused, blocked: false, fullscreen: false });
  };

  if (!isSmoke) {
    globalShortcut.register('CommandOrControl+Shift+X', stopAll);
    const toggleTalk = () => {
      if (overlayWin && !overlayWin.isDestroyed()) {
        overlayWin.show();
        overlayWin.focus();
      }
      if(!db.getSettings().permissions.mic){emitAll('toggleChat',true);emitAll('say','Enable Microphone under Permissions first.');return}
      emitAll('toggleTalk');
    };
    globalShortcut.register('Control+Alt+Space', toggleTalk);
    globalShortcut.register('Control+Alt+T', toggleTalk);

    globalShortcut.register("Control+Shift+Space",()=>{if(overlayWin)rememberWindow(overlayWin);overlayWin?.focus();emitAll("toggleChat",true)})
  }

  tray = new Tray(createTrayIcon());
  tray.setToolTip(`Tenant • ${db.getSettings().personality.name}`);
  tray.setContextMenu(buildMenu());
  tray.on('click', () => tray?.popUpContextMenu());
  ipcMain.on('menu', () => tray?.popUpContextMenu());
  ipcMain.on('open-dashboard', (_, tab?: string) => openDashboard(tab));
  ipcMain.on('open-external', (_, url: string) => {
    if (typeof url === 'string' && /^https:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
  });

  let active = false;
  ipcMain.on('interactive', (_, value) => {
    active = value === true;
    overlayWin?.setIgnoreMouseEvents(!active, active ? undefined : { forward: false });
  });

  ipcMain.once('ready', () => {
    overlayWin?.showInactive();
    if (!isSmoke) {
      const timer = setInterval(() => {
        if (!overlayWin || overlayWin.isDestroyed()) return;
        rememberWindow(overlayWin)
        const p = screen.getCursorScreenPoint();
        const b = overlayWin.getBounds();
        emitAll('cursor', p.x - b.x, p.y - b.y);
      }, 24);
      overlayWin?.on('closed', () => clearInterval(timer));
    }
  });

  // --- IPC Handlers ---
  ipcMain.handle('get-settings', () => db.getSettings());
  ipcMain.handle('update-settings', (_, partial: Partial<AppSettings>) => {
    const next = db.updateSettings(partial);
    tray?.setToolTip(`Tenant • ${next.personality.name}`);
    emitAll('settingsUpdated', next);
    return next;
  });

  ipcMain.handle('list-keys', () => db.listKeys());
  ipcMain.handle('save-key', async (_, input) => {
    const record = db.saveKey(input);
    const sweep = await ai.sweepModelsForKey(record.provider, input.apiKey || '', record.baseUrl);
    const nextSettings = db.getSettings();
    emitAll('settingsUpdated', nextSettings);
    return { record, sweep };
  });
  ipcMain.handle('sweep-key-models', async (_, id: string) => {
    const key = db.getDecryptedKeys().find((k) => k.id === id);
    if (!key) {
      return {
        ok: false,
        provider: 'openai' as const,
        availableModels: [],
        pickedFast: '',
        pickedStrong: '',
        pickedVision: '',
        error: 'Key not found or disabled.',
      };
    }
    const sweep = await ai.sweepModelsForKey(key.provider, key.apiKey, key.baseUrl);
    emitAll('settingsUpdated', db.getSettings());
    return sweep;
  });
  ipcMain.handle('delete-key', (_, id: string) => db.deleteKey(id));
  ipcMain.handle('toggle-key', (_, id: string, enabled: boolean) => db.toggleKey(id, enabled));
  ipcMain.handle('get-cost-summary', () => db.getCostSummary());

  ipcMain.handle('list-memories', (_, query?: string) => db.listMemories(query));
  ipcMain.handle('add-memory', (_, category, content: string) => db.addMemory(category, content));
  ipcMain.handle('update-memory', (_, id: string, content: string) => db.updateMemory(id, content));
  ipcMain.handle('delete-memory', (_, id: string) => db.deleteMemory(id));
  ipcMain.handle('get-chat-history', (_, limit?: number) => db.getChatHistory(limit));
  ipcMain.handle('clear-chat-history', () => db.clearChatHistory());

  ipcMain.handle('list-actions', (_, limit?: number) => db.listActions(limit));
  ipcMain.handle('undo-action', (_, id: string) => actions.undoAction(id));

  ipcMain.handle('list-routines', () => db.listRoutines());
  ipcMain.handle('save-routine', (_, r) => db.saveRoutine(r));
  ipcMain.handle('delete-routine', (_, id: string) => db.deleteRoutine(id));
  ipcMain.handle('run-routine', async (_, id: string) => {
    const r = db.listRoutines().find((x) => x.id === id);
    if (!r) return { ok: false, message: 'Routine not found.' };
    return actions.runRoutine(r);
  });

  ipcMain.handle('generate-sprite-sheet', (_, photo: string, style?: string) =>
    ai.generateSpriteSheet(photo, style)
  );
  ipcMain.handle('morph-photo-to-character', async (_, input) => {
    const res = await ai.morphPhotoToCharacter(input);
    if (res.ok && res.form) {
      const s = db.getSettings();
      const next = db.updateSettings({
        look: {
          ...s.look,
          activeFormId: res.form.id,
          use3DAvatar: true,
          useSpriteSheet: false,
          photoDataUrl: input.photoDataUrl || s.look.photoDataUrl,
        },
        personality: {
          ...s.personality,
          name: res.form.name,
          species: res.form.style === 'dog' ? 'dog' : res.form.style === '3d-human' ? 'human' : 'character',
          instructions: res.form.personalityHint || s.personality.instructions,
        },
      });
      tray?.setToolTip(`Tenant • ${next.personality.name}`);
      emitAll('settingsUpdated', next);
      emitAll('activeFormUpdated', res.form);
      emitAll('gesture', 'wave', `Hi! I'm ${res.form.name} in my new form!`);
    }
    return res;
  });
  ipcMain.handle('list-pet-forms', () => db.listPetForms());
  ipcMain.handle('save-pet-form', (_, form) => {
    const saved = db.savePetForm(form);
    const s = db.getSettings();
    if (s.look.activeFormId === saved.id) emitAll('activeFormUpdated', saved);
    return saved;
  });
  ipcMain.handle('delete-pet-form', (_, id: string) => {
    db.deletePetForm(id);
    const s = db.getSettings();
    emitAll('settingsUpdated', s);
    emitAll('activeFormUpdated', s.look.activeFormId ? db.getPetForm(s.look.activeFormId) : null);
  });
  ipcMain.handle('activate-pet-form', (_, id: string | null) => {
    const s = db.getSettings();
    if (!id) {
      const next = db.updateSettings({
        look: { ...s.look, activeFormId: null, use3DAvatar: false },
      });
      emitAll('settingsUpdated', next);
      emitAll('activeFormUpdated', null);
      emitAll('gesture', 'happy', 'Back to the original look.');
      return next;
    }
    const form = db.getPetForm(id);
    if (!form) return s;
    const next = db.updateSettings({
      look: { ...s.look, activeFormId: form.id, illustrated:true, use3DAvatar: true, useSpriteSheet: false },
      personality: {
        ...s.personality,
        name: form.name,
        species: form.style === 'dog' ? 'dog' : form.style === '3d-human' ? 'human' : 'character',
      },
    });
    tray?.setToolTip(`Tenant • ${next.personality.name}`);
    emitAll('settingsUpdated', next);
    emitAll('activeFormUpdated', form);
    emitAll('gesture', 'wave', `Hey! ${form.name} is here!`);
    return next;
  });
  ipcMain.on('trigger-gesture', (_, pose, line) => {
    emitAll('gesture', pose, line);
  });

  // --- Toys, Focus Timer, XP & Room Theme ---
  let focusTimer: NodeJS.Timeout | null = null;
  let wellnessTimer: NodeJS.Timeout | null = null;
  let mirrorTimer: NodeJS.Timeout | null = null;

  ipcMain.handle('get-stats', () => db.getStats());
  ipcMain.handle('update-stats', (_, partial) => {
    const next = db.updateStats(partial);
    emitAll('statsUpdated', next);
    return next;
  });
  ipcMain.handle('add-xp', (_, amount: number, reason: 'pat' | 'treat' | 'ball' | 'focus' | 'chat') => {
    const res = db.addXp(amount, reason);
    emitAll('statsUpdated', res.stats);
    if (res.leveledUp) {
      emitAll('gesture', 'happy', `Level up! Now Level ${res.stats.level}!`);
    }
    return res.stats;
  });
  ipcMain.on('toss-ball', () => emitAll('tossBall'));
  ipcMain.on('feed-treat', () => emitAll('feedTreat'));

  ipcMain.handle('start-focus-timer', (_, minutes: number, label?: string) => {
    if (focusTimer) clearTimeout(focusTimer);
    const ms = Math.max(10_000, minutes * 60_000);
    const endsAt = Date.now() + ms;
    emitAll('focusStarted', { endsAt, label: label || 'Focus time' });
    emitAll('mode', 'Quiet');
    focusTimer = setTimeout(() => {
      focusTimer = null;
      const res = db.addXp(35, 'focus');
      emitAll('statsUpdated', res.stats);
      emitAll('focusEnded');
      emitAll('gesture', 'happy', `Awesome ${minutes}m focus session! +35 XP!`);
    }, ms);
    return { ok: true, endsAt };
  });

  ipcMain.handle('cancel-focus-timer', () => {
    if (focusTimer) {
      clearTimeout(focusTimer);
      focusTimer = null;
    }
    emitAll('focusEnded');
  });

  if (!isSmoke) {
    // Gentle wellness reminder every 45 minutes if enabled
    wellnessTimer = setInterval(() => {
      if (db.getStats().wellnessNudges) {
        const nudges = [
          'Quick break! Drink a sip of water.',
          '20-20-20 eye break: look 20 feet away for 20 seconds!',
          'Relax your shoulders and stretch for a moment.',
        ];
        emitAll('gesture', 'stretch', nudges[Math.floor(Math.random() * nudges.length)]);
      }
    }, 45 * 60_000);

    // Lightweight guard so Show Desktop (3-finger swipe down / Win+D) never hides the assistant overlay
    const topmostTimer = setInterval(enforceTopmost, 1500);
    overlayWin.on('closed', () => clearInterval(topmostTimer));
    mirrorTimer = setInterval(async () => {
      if(!db.getSettings().look.illustrated)return
      const frame = await watcher.captureMiniMirror();
      emitAll('roomMirror', frame);
    }, 1000);
  }

  ipcMain.handle('list-voices', () => db.listVoices());
  ipcMain.handle('save-voice', (_, input) => voice.saveVoice(input));
  ipcMain.handle('delete-voice', (_, id: string) => voice.deleteVoice(id));
  ipcMain.handle('speak-text', (_, text: string, voiceId?: string | null) => voice.speakText(text, voiceId));
  ipcMain.handle('list-reactions', () => db.listReactions());
  ipcMain.handle('save-reaction', (_, input) => voice.saveReaction(input));
  ipcMain.handle('delete-reaction', (_, id: string) => voice.deleteReaction(id));
  ipcMain.handle('get-reaction-audio', (_, id: string) => voice.getReactionAudio(id));

  ipcMain.handle('toggle-watch-pause', (_, paused: boolean) => togglePause(paused));
  ipcMain.handle('get-active-window', () => watcher.getLastActiveWindow());

  ipcMain.handle('get-pairing-info', () => pairing.getPairingInfo());
  ipcMain.handle('send-pet-to-phone', () => pairing.sendPetToPhone());
  ipcMain.handle('recall-pet-from-phone', () => pairing.recallPetFromPhone());
  ipcMain.handle('send-phone-command', (_, cmd: string, payload?: Record<string, unknown>) =>
    pairing.sendPhoneCommand(cmd, payload)
  );

  ipcMain.handle('stop-all', () => stopAll());
  ipcMain.handle('check-draft-text', (_, text: string, cursorX?: number, cursorY?: number) =>
    watcher.checkDraftText(text, cursorX, cursorY)
  );
  ipcMain.handle('apply-suggestion', async (_, s: TypingSuggestion) => {
    const res = await watcher.replaceTextWithKeys(s.original.length, s.suggestion);
    if (res.ok) db.logAction('typing_fix', `Fixed "${s.original}" → "${s.suggestion}"`, 'done');
    return res;
  });
  ipcMain.on('dismiss-suggestion', () => emitAll('clearSuggestion'));
  ipcMain.on('clear-annotations', () => emitAll('clearAnnotations'));

  ipcMain.handle('confirm-action', async (_, id: string, approved: boolean) => {
    const item = pendingConfirmations.get(id);
    if (!item) return { ok: false, message: 'Confirmation expired.' };
    pendingConfirmations.delete(id);
    if (!approved) {
      db.logAction(item.confirm.kind, `User cancelled: ${item.originalText}`, 'blocked');
      return { ok: true, message: 'Cancelled. Nothing was changed.' };
    }
    if (item.confirm.kind === 'terminal') {
      const r = await actions.runTerminal(item.originalText, true);
      return { ok: r.ok, message: r.stdout || r.stderr || 'Command finished.' };
    }
    if (item.meta?.kind === 'whatsapp') {
      const { contact, message } = item.meta;
      clipboard.writeText(message);
      await shell.openExternal('whatsapp:');
      emitAll('roomTask', { kind: 'out' });
      // Safe Windows UIA flow: focuses WhatsApp search, picks contact, pastes message ready to review/send
      const safeContact = contact.replace(/['"`]/g, '').replace(/([+^%~(){}\[\]])/g, '{$1}');
      if (process.platform === 'win32' && db.getSettings().permissions.keyboard) {
        const { execFile } = await import('node:child_process');
        const ps = [
          'Start-Sleep -Milliseconds 1600',
          'Add-Type -AssemblyName System.Windows.Forms',
          "[System.Windows.Forms.SendKeys]::SendWait('^f')",
          'Start-Sleep -Milliseconds 400',
          `[System.Windows.Forms.SendKeys]::SendWait('${safeContact}')`,
          'Start-Sleep -Milliseconds 1000',
          "[System.Windows.Forms.SendKeys]::SendWait('{ENTER}')",
          'Start-Sleep -Milliseconds 450',
          "[System.Windows.Forms.SendKeys]::SendWait('^v')",
        ].join('; ');
        await new Promise<void>((resolve) => {
          execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], { timeout: 10000 }, () => resolve());
        });
      }
      db.logAction('whatsapp_draft', `Prepared WhatsApp message to ${contact}: "${message}"`, 'done');
      return { ok: true, message: `Opened WhatsApp for ${contact} with "${message}" ready — press Enter in WhatsApp to send!` };
    }
    if (item.meta?.kind === 'email') {
      const { to, subject, body } = item.meta;
      const mailto = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      await shell.openExternal(mailto);
      db.logAction('email_draft', `Opened email draft to ${to} ("${subject}")`, 'done');
      return { ok: true, message: `Opened email draft to ${to} — review and click Send!` };
    }
    db.logAction(item.confirm.kind, `User approved: ${item.originalText}`, 'done');
    return { ok: true, message: 'Approved!' };
  });

  ipcMain.handle('chat', async (_, text: string, opts?: { tier?: TaskTier; includeScreen?: boolean; inOwnPc?: boolean }) => {
    const clean = (text || '').trim();
    if (!clean) return { reply: '', error: 'Empty message.' };
    const phraseInOwnPc = /\b(?:in|on)\s+(?:your|his|the)\s+(?:computer|pc|laptop)\b/i.test(clean);
    const inOwnPcMode = Boolean(opts?.inOwnPc) || phraseInOwnPc;

    const cmd=clean.toLowerCase().replace(/^please\s+/,'').replace(/[.!?]+$/,'').trim()
    const button=/^(?:open (?:a )?)?new tab$/.test(cmd)?'new':/^(refresh|reload)( page)?$/.test(cmd)?'reload':/^(go )?back$/.test(cmd)?'back':/^(go )?forward$/.test(cmd)?'forward':'close'
    if(button!=='close'||/^(?:close (?:the |this |a |current |the current |active )?(?:browser )?tab|point (?:at|to) (?:the )?tab close button)$/.test(cmd)){
      if(inOwnPcMode)return {reply:'Switch off room computer mode to control the browser.'}
      if(flight)return {reply:'Already checking a tab.'}
      if(isSmoke&&!fixturePid&&db.getSettings().permissions.mouse)return {reply:'No test fixture.'}
      flight=new AbortController()
      try{
        const reply=await tabAction(overlayWin!,()=>db.getSettings().permissions,flight.signal,fixturePid,cmd.startsWith('point'),button)
        db.logAction('tab',reply,'done')
        return {reply}
      }catch(err){
        const reply=flight.signal.aborted?'Stopped.':(err as Error).message
        db.logAction('tab',reply,'blocked')
        return {reply}
      }finally{flight=undefined}
    }
    if(/^(close (?:this |the )?window|click (?:the )?(x|cross))$/.test(cmd))
      return {reply:'Specify “close tab” to close only the selected browser tab.'}
    const shift=cmd.match(/^(?:move|pull) (?:the |your )?chair (left|right|out|back|to the desk)$/)
    if(shift){
      emitAll('moveChair',/back|desk/.test(shift[1])?'desk':shift[1])
      return {reply:'Moved the chair.'}
    }
    const domestic:[RegExp,string,string][]=[
      [/^(go home|go inside|enter (?:your |the )?(?:room|apartment)|go to (?:your |the )?room|stand up|wake up)$/,'home','I’m home.'],
      [/^(sit|sit down|sit (?:in|on) (?:your |the |a )?chair)$/,'sit','Taking a seat.'],
      [/^(work at (?:your |the )?desk|go to (?:your |the )?(?:desk|computer)|start working|use (?:your |the )?computer)$/,'code','I’ll pull the chair up to my desk.'],
      [/^(sleep|go to (?:sleep|bed)|(?:lie down|sleep) (?:in|on) (?:your |the )?bed|lie down|good night)$/,'sleep','Turning in for the night.'],
      [/^(come out|come outside|come to (?:the |my )?(?:screen|desktop)|leave (?:your |the )?room)$/,'out','Back on the desktop.']
    ]
    for(const [pattern,kind,reply] of domestic)if(pattern.test(cmd)){
      const {look}=db.getSettings()
      if(!look.showRoom&&kind!=='out')emitAll('settingsUpdated',db.updateSettings({look:{...look,showRoom:true}}))
      emitAll('roomTask',{kind})
      return {reply,provider:'local',model:'apartment'}
    }
    if(/^(wave|wave at me|say hi|dance|stretch|follow me|walk|walk around|run|stay still)$/.test(cmd)){
      if(/^(wave|say|dance|stretch)/.test(cmd))emitAll('gesture',cmd==='stretch'?'stretch':cmd==='dance'?'happy':'wave')
      else emitAll('mode',cmd==='run'?'Play':cmd==='follow me'?'Follow':cmd==='stay still'?'Quiet':'Roam')
      return {reply:'Sure.'}
    }

    // 1. Check saved routines by trigger phrase
    const matchedRoutine = db.listRoutines().find((r) => clean.toLowerCase().includes(r.triggerPhrase));
    if (matchedRoutine) {
      const res = await actions.runRoutine(matchedRoutine);
      db.addChatMessage('user', clean);
      db.addChatMessage('assistant', res.message, 'local', 'routine');
      return { reply: res.message, provider: 'local', model: 'routine' };
    }

    // 2. Quick local memory ("remember that ...")
    const memMatch = clean.match(/^remember (?:that )?(.+)/i);
    if (memMatch) {
      db.addMemory('fact', memMatch[1]);
      const reply = `Got it! I'll remember: "${memMatch[1]}".`;
      db.addChatMessage('user', clean);
      db.addChatMessage('assistant', reply, 'local', 'memory');
      return { reply, provider: 'local', model: 'memory' };
    }

    // 3. Quick local reminder ("remind me in 5 minutes to ...")
    const remMatch = clean.match(/^remind me in (\d+)\s*(?:m|min|mins|minutes?) to (.+)/i);
    if (remMatch) {
      const res = actions.setReminder(Number(remMatch[1]), remMatch[2]);
      db.addChatMessage('user', clean);
      db.addChatMessage('assistant', res.message, 'local', 'reminder');
      return { reply: res.message, provider: 'local', model: 'reminder' };
    }

    // 3a. Cinematic PHYSICAL sequence: walks out, opens on-screen keyboard, types letter-by-letter, hits Enter, opens app!
    const physMatch = clean.match(/\bphysically\s+(?:open|launch|start|search|find|type)\s+(.+?)\s*$/i)
      || clean.match(/^(?:open|launch|search|type)\s+(.+?)\s+physically\s*$/i);
    if (physMatch) {
      const targetText = physMatch[1].trim();
      const lower = targetText.toLowerCase();
      emitAll('physicalKeyboardOpen', { text: targetText, mode: /\bsearch|find\b/i.test(clean) ? 'search' : /\btype\b/i.test(clean) ? 'type' : 'open' });

      const totalDelay = 1200 + targetText.length * 140 + 600;
      setTimeout(async () => {
        if (/\btype\b/i.test(clean)) {
          if (process.platform === 'win32' && db.getSettings().permissions.keyboard) {
            const escaped = targetText.replace(/['"`]/g, '').replace(/([+^%~(){}\[\]])/g, '{$1}');
            const { execFile } = await import('node:child_process');
            execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command',
              `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('${escaped}')`]);
          }
          return;
        }
        const map: Record<string, string> = {
          whatsapp: 'whatsapp:',
          watsapp: 'whatsapp:',
          whatapp: 'whatsapp:',
          notepad: 'notepad.exe',
          calculator: 'calc.exe',
          calc: 'calc.exe',
          youtube: 'https://www.youtube.com',
          gmail: 'https://mail.google.com',
          google: 'https://www.google.com',
          github: 'https://github.com',
          settings: 'ms-settings:',
          explorer: 'explorer.exe',
        };
        const mapped = map[lower];
        if (mapped) {
          if (/^(https?:|whatsapp:|ms-settings:)/i.test(mapped)) await shell.openExternal(mapped);
          else await actions.openAppOrUrl(mapped);
        } else if (/\bsearch|find\b/i.test(clean)) {
          await shell.openExternal(`https://www.google.com/search?q=${encodeURIComponent(targetText)}`);
        } else {
          await actions.openAppOrUrl(targetText);
        }
        db.logAction('physical_open', `Typed "${targetText}" on on-screen keyboard and opened it`, 'done');
      }, totalDelay);

      const reply = `Walking out to the keyboard to type "${targetText}" and open it!`;
      db.addChatMessage('user', clean);
      db.addChatMessage('assistant', reply, 'local', 'physical');
      return { reply, provider: 'local', model: 'physical' };
    }

    // 3b. Direct local app launcher ("open whatsapp", "open watsapp in your computer", "open notepad", etc.)
    const openMatch = clean.match(/^(?:please\s+|can you\s+)?(?:open|launch|start)\s+(.+?)\s*[.!?]*$/i);
    if (openMatch) {
      const rawApp = openMatch[1]
        .replace(/\s+(?:in|on)\s+(?:your|his|my|the)\s+(?:computer|pc|laptop|screen).*$/i, '')
        .replace(/\s+for me$/i, '')
        .trim()
        .toLowerCase();
      const map: Record<string, string> = {
        whatsapp: 'whatsapp:',
        whatapp: 'whatsapp:',
        watsapp: 'whatsapp:',
        notepad: 'notepad.exe',
        calculator: 'calc.exe',
        calc: 'calc.exe',
        explorer: 'explorer.exe',
        'file explorer': 'explorer.exe',
        files: 'explorer.exe',
        paint: 'mspaint.exe',
        cmd: 'cmd.exe',
        terminal: 'wt.exe',
        settings: 'ms-settings:',
        youtube: 'https://www.youtube.com',
        gmail: 'https://mail.google.com',
        google: 'https://www.google.com',
        github: 'https://github.com',
      };
      const target = map[rawApp] || (/^https?:\/\//i.test(rawApp) ? rawApp : null);
      if (target) {
        const displayName = rawApp === 'watsapp' || rawApp === 'whatapp' ? 'WhatsApp' : rawApp.charAt(0).toUpperCase() + rawApp.slice(1);
        const appId =
          rawApp === 'watsapp' || rawApp === 'whatapp' || rawApp === 'whatsapp'
            ? 'whatsapp'
            : rawApp.includes('youtube')
              ? 'youtube'
              : rawApp.includes('gmail')
                ? 'gmail'
                : rawApp.includes('calc')
                  ? 'calc'
                  : rawApp.includes('note')
                    ? 'notepad'
                    : rawApp.includes('term') || rawApp.includes('cmd')
                      ? 'terminal'
                      : 'browser';

        // If asked to open in HIS computer (or "In My PC" toggle is ON):
        // Do NOTHING on the user's real Windows PC! Walk him to his chair and open it ONLY inside his 3D laptop!
        if (inOwnPcMode) {
          emitAll('roomApp', { app: appId, title: displayName, detail: 'Running inside his computer' });
          emitAll('roomTask', { kind: 'code', label: `OPEN: ${displayName.toUpperCase()}` });
          db.logAction('room_app', `Opened ${displayName} inside his room laptop (your PC untouched)`, 'done');
          const reply = `I’m at my desk. The room computer is a simulation, so ${displayName} hasn’t launched on Windows.`;
          db.addChatMessage('user', clean);
          db.addChatMessage('assistant', reply, 'local', 'room-pc');
          return { reply, provider: 'local', model: 'room-pc' };
        }

        try {
          if (/^(https?:|whatsapp:|ms-settings:)/i.test(target)) {
            await shell.openExternal(target);
          } else {
            await actions.openAppOrUrl(target);
          }
          db.logAction('open_app', `Opened ${displayName}`, 'done');
          const reply = `Opening ${displayName} on your computer.`;
          db.addChatMessage('user', clean);
          db.addChatMessage('assistant', reply, 'local', 'launcher');
          emitAll('roomTask', { kind: 'out' });
          return { reply, provider: 'local', model: 'launcher' };
        } catch (err) {
          return { reply: '', error: `Could not open ${displayName}: ${err instanceof Error ? err.message : String(err)}` };
        }
      }
    }

    // 3c. WhatsApp message command (natural phrasings:
    // "message karan hi", "send hi to karan", "send message to karan hi",
    // "send a message in whatsapp to karan saying hi", "text karan hello in your computer")
    const waCleaned = clean
      .replace(/^(?:please\s+|can you\s+|could you\s+)/i, '')
      .replace(/\s+(?:in|on)\s+w?h?at?s?app\b/i, '')
      .replace(/\b(?:a\s+)?message\s+to\s+/i, 'message ')
      .replace(/^send\s+message\s+/i, 'message ')
      .trim();
    const msgMatch =
      waCleaned.match(/^(?:message|msg|text|whatsapp|send\s+(?:a\s+)?(?:message|msg)\s+to)\s+([a-zA-Z0-9_.]{1,24})\s+(?:saying\s+|that\s+|:\s*)?(.+?)\s*$/i) ||
      waCleaned.match(/^send\s+(.+?)\s+to\s+([a-zA-Z0-9_.]{1,24})\s*$/i);
    if (msgMatch) {
      const isSendFirst = /^send\s+(?!message\b|msg\b|a\s+message\b)/i.test(waCleaned);
      const rawContact = (isSendFirst ? msgMatch[2] : msgMatch[1]).trim();
      const rawMessage = (isSendFirst ? msgMatch[1] : msgMatch[2])
        .replace(/\s+(?:in|on)\s+(?:your|his|my|the)\s+(?:computer|pc|laptop|screen).*$/i, '')
        .trim()
        .replace(/^["']|["']$/g, '');
      const contact = rawContact.charAt(0).toUpperCase() + rawContact.slice(1);

      if (inOwnPcMode) {
        emitAll('roomApp', { app: 'whatsapp', title: 'WhatsApp', detail: `${contact}: ${rawMessage}` });
        emitAll('roomTask', { kind: 'code', label: `MSG: ${contact.toUpperCase()}` });
        db.logAction('room_whatsapp', `Drafted "${rawMessage}" to ${contact} inside his computer`, 'done');
        const reply = `Done — drafted "${rawMessage}" to ${contact} on my own WhatsApp. Nothing changed on your PC.`;
        db.addChatMessage('user', clean);
        db.addChatMessage('assistant', reply, 'local', 'room-pc');
        return { reply, provider: 'local', model: 'room-pc' };
      }

      const confirmCard: PendingConfirmation = {
        id: `wa_${Date.now()}`,
        title: `Send WhatsApp message to ${contact}?`,
        detail: `Message: "${rawMessage}" (opens WhatsApp, finds ${contact}, and pastes it so you can confirm sending).`,
        kind: 'send',
        createdAt: Date.now(),
      };
      pendingConfirmations.set(confirmCard.id, {
        confirm: confirmCard,
        originalText: clean,
        meta: { kind: 'whatsapp', contact, message: rawMessage },
      });
      db.logAction('send', `Asked confirmation: message ${contact} "${rawMessage}"`, 'pending');
      return {
        reply: `Ready to message ${contact}: "${rawMessage}". Approve to open WhatsApp!`,
        needsConfirm: confirmCard,
      };
    }

    // 3c-helper. Incomplete WhatsApp / email command -> give a friendly prompt instead of sending to Ollama!
    if (/^(?:send(?:\s+(?:a\s+)?message)?\s+(?:in|on)\s+w?h?at?s?app|send\s+(?:a\s+)?message|message\s+someone)$/i.test(clean)) {
      const reply = 'Who should I message, and what should I say? Try: "message karan hi"';
      db.addChatMessage('user', clean);
      db.addChatMessage('assistant', reply, 'local', 'assistant');
      return { reply, provider: 'local', model: 'assistant' };
    }
    if (/^(?:send\s+(?:an?\s+)?email|email\s+someone)$/i.test(clean)) {
      const reply = 'Who should I email? Try: "email name@example.com saying Hello"';
      db.addChatMessage('user', clean);
      db.addChatMessage('assistant', reply, 'local', 'assistant');
      return { reply, provider: 'local', model: 'assistant' };
    }

    // 3d. Email command ("send email to name@x.com subject Hi body Hello", "email name@x.com saying Hello")
    const emailMatch =
      clean.match(/^(?:please\s+|can you\s+)?(?:send\s+(?:an?\s+)?)?email\s+to\s+(\S+@\S+)\s*(?:subject\s+(.+?))?(?:\s+(?:body|saying|message)\s+(.+))?$/i);
    if (emailMatch) {
      const to = emailMatch[1].trim();
      const subject = (emailMatch[2] || 'Hello').trim();
      const body = (emailMatch[3] || '').trim();
      const confirmCard: PendingConfirmation = {
        id: `em_${Date.now()}`,
        title: `Open email draft to ${to}?`,
        detail: `Subject: "${subject}"${body ? ` • Body: "${body}"` : ''}`,
        kind: 'send',
        createdAt: Date.now(),
      };
      pendingConfirmations.set(confirmCard.id, {
        confirm: confirmCard,
        originalText: clean,
        meta: { kind: 'email', to, subject, body },
      });
      db.logAction('send', `Asked confirmation: email ${to} "${subject}"`, 'pending');
      return { reply: `Ready to draft email to ${to}. Approve to open your mail app!`, needsConfirm: confirmCard };
    }

    // 3e. Search Google / YouTube ("search google for ...", "google ...", "search youtube for ...", "play ... on youtube")
    const ytMatch = clean.match(/^(?:search youtube for|youtube|play)\s+(.+?)(?:\s+on youtube)?$/i);
    if (ytMatch && !inOwnPcMode) {
      const q = ytMatch[1].trim();
      await shell.openExternal(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`);
      db.logAction('youtube_search', `Searched YouTube for "${q}"`, 'done');
      return { reply: `Searching YouTube for "${q}".`, provider: 'local', model: 'browser' };
    }
    const gMatch = clean.match(/^(?:search(?: google)? for|google)\s+(.+?)$/i);
    if (gMatch && !inOwnPcMode) {
      const q = gMatch[1].trim();
      await shell.openExternal(`https://www.google.com/search?q=${encodeURIComponent(q)}`);
      db.logAction('web_search', `Searched Google for "${q}"`, 'done');
      return { reply: `Searching Google for "${q}".`, provider: 'local', model: 'browser' };
    }

    // 3f. Physical screen/window/scroll/volume/type actions
    const runPsQuick = async (ps: string) => {
      const { execFile } = await import('node:child_process');
      await new Promise<void>((resolve) => {
        execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], { timeout: 6000 }, () => resolve());
      });
    };
    const psScript = join(__dirname.replace('app.asar','app.asar.unpacked'), 'windows.ps1');

    if (/^(?:scroll down|page down)$/i.test(clean)) {
      if (process.platform === 'win32' && db.getSettings().permissions.mouse) {
        await runPsQuick(`& "${psScript}" -Action scroll -Delta -480`);
      }
      return { reply: 'Scrolled down.', provider: 'local', model: 'physical' };
    }
    if (/^(?:scroll up|page up)$/i.test(clean)) {
      if (process.platform === 'win32' && db.getSettings().permissions.mouse) {
        await runPsQuick(`& "${psScript}" -Action scroll -Delta 480`);
      }
      return { reply: 'Scrolled up.', provider: 'local', model: 'physical' };
    }
    if (/^(?:volume up|louder)$/i.test(clean)) {
      if (process.platform === 'win32') {
        await runPsQuick('$w=New-Object -ComObject WScript.Shell; 1..4 | ForEach-Object { $w.SendKeys([char]175) }');
      }
      return { reply: 'Turned volume up.', provider: 'local', model: 'physical' };
    }
    if (/^(?:volume down|quieter|lower volume)$/i.test(clean)) {
      if (process.platform === 'win32') {
        await runPsQuick('$w=New-Object -ComObject WScript.Shell; 1..4 | ForEach-Object { $w.SendKeys([char]174) }');
      }
      return { reply: 'Turned volume down.', provider: 'local', model: 'physical' };
    }
    if (/^(?:mute|unmute|mute volume)$/i.test(clean)) {
      if (process.platform === 'win32') {
        await runPsQuick('(New-Object -ComObject WScript.Shell).SendKeys([char]173)');
      }
      return { reply: 'Toggled mute.', provider: 'local', model: 'physical' };
    }
    if (/^(?:minimize(?: window)?)$/i.test(clean)) {
      if (process.platform === 'win32' && db.getSettings().permissions.keyboard) {
        await runPsQuick("Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('% n')");
      }
      return { reply: 'Minimized the active window.', provider: 'local', model: 'physical' };
    }
    if (/^(?:maximize(?: window)?)$/i.test(clean)) {
      if (process.platform === 'win32' && db.getSettings().permissions.keyboard) {
        await runPsQuick("Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('% x')");
      }
      return { reply: 'Maximized the active window.', provider: 'local', model: 'physical' };
    }
    const typeMatch = clean.match(/^(?:type|write)\s+(.+)$/i);
    if (typeMatch && !inOwnPcMode && db.getSettings().permissions.keyboard) {
      const textToType = typeMatch[1].trim().replace(/['"`]/g, '').replace(/([+^%~(){}\[\]])/g, '{$1}');
      if (process.platform === 'win32') {
        await runPsQuick(`Start-Sleep -Milliseconds 300; Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('${textToType}')`);
      }
      return { reply: `Typed: "${typeMatch[1].trim()}"`, provider: 'local', model: 'physical' };
    }

    // 3h. Extra Cinematic Physical Actions: screen scan, coffee break, tidy/clean up, dance!
    if (/\b(coffee|drink coffee|get coffee|espresso|tea)\b/i.test(clean)) {
      emitAll('roomTask', { kind: 'code', label: 'COFFEE BREAK' });
      emitAll('coffeeBurst');
      db.addChatMessage('user', clean);
      const reply = 'Walking over to my desk for a warm coffee break.';
      db.addChatMessage('assistant', reply, 'local', 'physical');
      return { reply, provider: 'local', model: 'physical' };
    }
    if (/\b(clean up|clear screen|tidy up|sweep)\b/i.test(clean)) {
      emitAll('clearAnnotations');
      emitAll('clearSuggestion');
      emitAll('roomTask', { kind: 'out' });
      emitAll('gesture', 'wave', 'Screen cleared and tidy!');
      return { reply: 'Cleared annotations and tidied up the screen.', provider: 'local', model: 'physical' };
    }
    if (/\b(dance|party|vibe|celebrate)\b/i.test(clean)) {
      emitAll('gesture', 'happy', 'Dancing!');
      emitAll('partyBurst');
      return { reply: 'Turning on celebration mode!', provider: 'local', model: 'physical' };
    }
    if (/\b(scan screen|read screen|what is on my screen|look at my screen)\b/i.test(clean)) {
      emitAll('screenScan');
    }

    // 3e. Instruction-driven anime / physical moves ("jump", "float", "domain", "hollow purple", "teleport", "wave", "think")
    const moveRules: Array<[RegExp, string, string]> = [
      [/\b(domain expansion|hollow purple|limitless|six eyes|unleash|power up)\b/i, 'domain', 'Domain Expansion: Unlimited Void!'],
      [/\b(float|levitate|infinity|hover|fly)\b/i, 'float', 'Infinity active — floating above gravity!'],
      [/\b(jump|leap|bounce|hop)\b/i, 'jump', 'Watch this jump!'],
      [/\b(teleport|blink|dash|warp)\b/i, 'teleport', 'Teleporting!'],
      [/\b(wave|say hi|hello there)\b/i, 'wave', 'Yo!'],
      [/\b(think|hmm|ponder)\b/i, 'think', 'Thinking...'],
    ];
    for (const [re, poseName, defaultLine] of moveRules) {
      if (re.test(clean) && clean.split(/\s+/).length <= 5) {
        emitAll('gesture', poseName, defaultLine);
        db.addChatMessage('user', clean);
        db.addChatMessage('assistant', defaultLine, 'local', 'action');
        return { reply: defaultLine, provider: 'local', model: 'action' };
      }
    }

    // 4. Risky action safety gate
    const confirm = detectRiskyIntent(clean);
    if (confirm) {
      pendingConfirmations.set(confirm.id, { confirm, originalText: clean });
      db.logAction(confirm.kind, `Asked confirmation: ${clean}`, 'pending');
      return {
        reply: `Before I do that, please confirm: ${confirm.title}`,
        needsConfirm: confirm,
      };
    }

    // 5. Auto-select tier + Smart Open-Room routing
    const looksStrong = /\b(code|bug|refactor|script|function|debug|architecture|plan|explain in detail|sql|typescript|python|file|terminal|command|build|fix error)\b/i.test(clean);
    const wantsInside = /\b(go inside|go home|go to (?:your )?room|enter (?:your )?room|work in (?:your )?(?:computer|pc|laptop)|sit (?:in|on) (?:your )?chair|go to (?:your )?(?:pc|laptop|computer|desk))\b/i.test(clean);
    const wantsSleep = /\b(go to bed|take a nap|sleep|good night)\b/i.test(clean);
    const wantsOut = /\b(come out|step out|walk on my screen|follow me|physical)\b/i.test(clean);
    if (wantsSleep) {
      emitAll('roomTask', { kind: 'sleep' });
      const reply = 'Opening the door and heading to bed.';
      db.addChatMessage('user', clean);
      db.addChatMessage('assistant', reply, 'local', 'room');
      return { reply, provider: 'local', model: 'room' };
    }
    if (wantsInside) {
      emitAll('roomTask', { kind: 'code', label: 'AT DESK ✓' });
      const reply = 'Opening the door, pulling out my chair, and sitting down at my computer.';
      db.addChatMessage('user', clean);
      db.addChatMessage('assistant', reply, 'local', 'room');
      return { reply, provider: 'local', model: 'room' };
    }
    if (wantsOut) {
      emitAll('roomTask', { kind: 'out' });
      const reply = 'Coming right out onto your screen!';
      db.addChatMessage('user', clean);
      db.addChatMessage('assistant', reply, 'local', 'room');
      return { reply, provider: 'local', model: 'room' };
    }
    if (looksStrong) {
      emitAll('roomTask', { kind: 'code', label: 'CODING…' });
    }
    const wantsScreen = opts?.includeScreen || /\b(on my screen|on screen|what am i looking at|summarise this|summarize this|where should i click)\b/i.test(clean);
    let tier: TaskTier = opts?.tier || (wantsScreen ? 'vision' : looksStrong ? 'strong' : 'fast');

    let imageDataUrl: string | null = null;
    let extraContext = '';
    if (wantsScreen) {
      imageDataUrl = await watcher.captureIfChanged(true);
      const win = watcher.getLastActiveWindow();
      if (win && !win.isBlocked) {
        extraContext = frameUntrustedData('active_window_title', `${win.processName}: ${win.title}`);
      } else if (win?.isBlocked) {
        return { reply: 'This window is on your block list, so I will not look at it.' };
      } else if (!imageDataUrl) {
        tier = looksStrong ? 'strong' : 'fast';
      }
    }

    db.addChatMessage('user', clean);
    currentAbort = new AbortController();
    try {
      const res = await ai.chat({ userText: clean, tier, imageDataUrl, extraContext }, currentAbort.signal);
      db.addChatMessage('assistant', res.reply, res.provider, res.model);
      if (looksStrong) {
        emitAll('roomTask', { kind: 'code', label: 'SYNCED ✓' });
      }
      return { reply: res.reply, provider: res.provider, model: res.model, costUsd: res.costUsd };
    } catch (err) {
      if (looksStrong) {
        emitAll('roomTask', { kind: 'code', label: 'ERROR' });
      }
      const msg = err instanceof Error ? err.message : String(err);
      return { reply: '', error: msg };
    } finally {
      currentAbort = null;
    }
  });

  overlayWin.on('closed', () => {
    if (focusTimer) clearTimeout(focusTimer);
    if (wellnessTimer) clearInterval(wellnessTimer);
    if (mirrorTimer) clearInterval(mirrorTimer);
    watcher.stop();
    pairing.stop();
    db.close();
    globalShortcut.unregisterAll();
    app.quit();
  });

  if (isSmoke) setTimeout(() => app.exit(1), 95000);
  await overlayWin.loadFile(join(__dirname, '../index.html'));
  if (!isSmoke && openDashboardOnLaunch) {
    openDashboard('look');
  }

  if (isSmoke) {
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const js = (s: string) => overlayWin!.webContents.executeJavaScript(s);
    const pos = () => js("document.querySelector('.resident').getBoundingClientRect().x");
    const check = (pass: boolean, title: string, detail = '') => {
      if (!pass) throw Error(detail ? `${title} (${detail})` : title);
      console.log('PASS', title);
    };
    await wait(1600);
    console.log(await js("document.querySelector('.apartment')?.innerText"))
    check(overlayWin.isVisible() && overlayWin.isAlwaysOnTop() && !active, 'visible, topmost, click-through', `vis=${overlayWin.isVisible()} top=${overlayWin.isAlwaysOnTop()} active=${active}`);
    if(!process.argv.includes('--tabs-only')){
    const x = await pos();
    emitAll('mode', 'Follow');
    emitAll('cursor', 100, 100);
    await wait(800);
    const x2 = await pos();
    check(x2 < x, 'chases cursor', `before=${x}, after=${x2}`);
    emitAll('mode','Quiet')
    await wait(320)
    emitAll('cursor',0,0)
    await wait(200)
    check(!active,'transparent area ignores input')
    emitAll('cursor', (await pos()) + 65, overlayWin.getBounds().height - 32);
    await wait(180);
    check(active, 'tenant accepts input');
    emitAll('cursor', 0, 0);
    await wait(180);
    check(!active, 'background releases input');
    await js(`const dog=document.querySelector('.resident');
      function mouse(type,x,y){dog.dispatchEvent(new MouseEvent(type,{clientX:x,clientY:y,bubbles:true}));}
      mouse('mousedown',dog.getBoundingClientRect().x+65,innerHeight-32);
      mouse('mousemove',260,150);mouse('mouseup',260,150);`);
    await wait(100);
    check(await js('dog.getBoundingClientRect().bottom < innerHeight - 100'), 'picked up');
    await wait(2400);
    const landedGap = await js('Math.abs(dog.getBoundingClientRect().bottom - innerHeight)');
    check(landedGap < 6, 'landed', `gap=${landedGap}`);
    // Verify SQLite & encrypted keys
    const mem = db.addMemory('profile', 'User likes coffee');
    check(db.listMemories('coffee').length >= 1, 'sqlite memory persisted');
    db.deleteMemory(mem.id);
    const sugg = watcher.checkDraftText('I wrote teh code');
    check(sugg?.suggestion === 'the', 'typing typo detector works');
    const mathSugg = watcher.checkDraftText('2 + 2 = 5');
    check(mathSugg?.suggestion === '4', 'typing math detector works');
    }
    const chat=(cmd:string)=>js('window.pet.chat('+JSON.stringify(cmd)+')')
    const state=()=>js("document.querySelector('.loft').dataset.state")
    for(const [cmd,expected] of process.argv.includes('--tabs-only')?[]:[['Go home','home'],['sit down','seated'],['work at desk','seated'],['go to bed','asleep'],['wake up','home'],['come out','out']]){
      await chat(cmd)
      for(let i=0;i<28&&await state()!==expected;i++)await wait(180)
      if(expected==='seated'||expected==='asleep'){
        const bounds=overlayWin.getBounds()
        const shot=await overlayWin.webContents.capturePage({x:bounds.width-510,y:bounds.height-430,width:510,height:430})
        writeFileSync(join(__dirname,expected+'.png'),shot.toPNG())
      }
      check(await state()===expected,cmd,String(await state()))
    }
    if(!process.argv.includes('--tabs-only')){
      for(const cmd of ['move chair left','move chair right','move chair back']){
        await chat(cmd); await wait(420)
        const coords=await js("document.querySelector('.loft').dataset.chair")
        check(coords.startsWith(cmd.endsWith('left')?'-2.1':cmd.endsWith('right')?'0.22':'-1.4'),cmd,coords)
      }
      for(const cmd of ['wave','dance','stretch']){
        await chat(cmd);await wait(260)
        check(await js("document.querySelector('.pet').dataset.pose")===(cmd==='dance'?'happy':cmd),cmd)
      }
      openDashboard('look')
      await wait(2100)
      await dashboardWin!.webContents.executeJavaScript(readFileSync(join(__dirname,'../scripts/import-test.js'),'utf8'))
      await wait(2000)
      check(await js("document.querySelectorAll('canvas[data-loaded=true]').length===2"),'GLB import in studio, apartment and desktop')
      dashboardWin!.hide()
      emitAll('settingsUpdated',db.updateSettings({look:{...db.getSettings().look,modelFile:''}}))
    }
    check((await chat('close tab')).reply.includes('Enable'),'permission gate')
    const {spawn}=await import('node:child_process')
    if(process.argv.includes('--edge-test')){
      const {pathToFileURL}=await import('node:url')
      const files=['First','Second'].map(name=>{
        const file=join(__dirname,name+'.html')
        writeFileSync(file,'<title>Tenant '+name+'</title>Disposable tab')
        return pathToFileURL(file).href
      })
      const edge=spawn(join(process.env['ProgramFiles(x86)']!,'Microsoft/Edge/Application/msedge.exe'),['--user-data-dir='+join(__dirname,'temporary-edge-'+Date.now()),'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-background-mode','--new-window',...files])
      const original=db.getSettings().permissions
      try{
        await wait(5100)
        fixturePid=edge.pid
        check(!!fixturePid&&!edge.killed&&edge.exitCode===null,'temporary Edge profile')
        db.updateSettings({permissions:{...original,windowControl:true,mouse:true}})
        const {execFileSync}=await import('node:child_process')
        const handle=Number(execFileSync('powershell.exe',['-NoProfile','-Command','(Get-Process -Id '+fixturePid+').MainWindowHandle'],{windowsHide:true,encoding:'utf8'}))
        overlayWin.focus();await wait(200)
        activateWindow(handle);await wait(400)
        rememberWindow(overlayWin)
        overlayWin.focus();emitAll('toggleChat',true);await wait(600)
        for(const cmd of ['point at the tab close button','refresh']){
          const res=await chat(cmd)
          check(/^(Pointed|Pressed)/.test(res.reply),cmd,res.reply)
          await wait(950)
        }
        const result=await chat('close tab')
        check(result.reply.includes('Pressed'),'Edge tab close',result.reply)
        await wait(1000)
        const opened=await chat('new tab')
        check(opened.reply.includes('Pressed'),'Edge new tab',opened.reply)
      }finally{edge.kill();db.updateSettings({permissions:original})}
      app.exit(0);return
    }
    const fixture=spawn('powershell.exe',['-STA','-NoProfile','-EncodedCommand',Buffer.from(readFileSync(join(__dirname,'../scripts/test-tabs.ps1'),'utf8'),'utf16le').toString('base64')],{windowsHide:true})
    let output=''
    fixture.stdout.on('data',chunk=>output+=chunk)
    fixture.stderr.resume()
    const original=db.getSettings().permissions
    try{
      for(let i=0;i<40&&!output.includes('READY');i++)await wait(200)
      check(output.includes('READY'),'disposable tab ready')
      fixturePid=fixture.pid
      db.updateSettings({permissions:{...original,windowControl:true,mouse:true}})
      const result=await chat('close tab')
      await wait(400)
      check(output.includes('CLOSED'),'UI Automation closed only disposable tab',result.reply)
    }finally{fixture.kill();db.updateSettings({permissions:original})}
    app.exit(0);
  }
}).catch((e) => {
  console.error(e);
  app.exit(1);
});
