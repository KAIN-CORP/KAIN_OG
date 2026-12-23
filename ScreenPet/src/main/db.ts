import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type {
  ActionLogEntry,
  ApiKeyRecord,
  AppSettings,
  CharacterRigSpec,
  ChatMessage,
  CostSummary,
  MemoryItem,
  PetStats,
  ProviderId,
  ReactionSound,
  Routine,
  VoiceProfile,
} from '../shared/types';
import { decryptSecret, encryptSecret, generatePairingToken, maskSecret } from './crypto';

export const DEFAULT_SETTINGS: AppSettings = {
  look: {
    photoDataUrl: null,
    spriteSheetDataUrl: null,
    useSpriteSheet: false,
    size: 1.0,
    outfit: 'scarf',
    activeFormId: null,
    use3DAvatar: false,
    showRoom: true,
  },
  personality: {
    name: 'Kai',
    species: 'character',
    preset: 'Roommate',
    instructions:
      'You are a human tenant who lives in a small apartment on the user’s Windows screen. Speak clearly, concisely, and naturally. Speak as a considerate roommate. When asked to code, research, edit files, or run commands, work silently inside your linked computer in the background.',
    activeVoiceId: null,
    reactionEnabled: true,
  },
  brains: {
    autoMode: true,
    fastModel: '',
    strongModel: '',
    visionModel: '',
    dailySpendCapUsd: 2.0,
  },
  permissions: {
    screen: false,
    mic: false,
    keyboard: false,
    mouse: false,
    windowControl: false,
    clipboard: true,
    notifications: true,
    terminal: false,
    files: false,
    correctionLevel: 'gentle',
    blocklist: [
      'bank',
      'paypal',
      'stripe',
      '1password',
      'bitwarden',
      'keepass',
      'lastpass',
      'keychain',
      'incognito',
      'private',
      'chase',
      'wells fargo',
      'hdfc',
      'icici',
    ],
    focusAutoQuiet: true,
    watchingPaused: false,
    wakeWordEnabled: false,
    wakeWord: 'hey mochi',
  },
};

export interface DecryptedApiKey extends ApiKeyRecord {
  apiKey: string;
}

export class ScreenPetDB {
  private db: DatabaseSync;

  constructor(userDataPath: string) {
    const dbPath = join(userDataPath, 'screenpet.sqlite');
    mkdirSync(dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.init();
  }

  private init() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS api_keys (
        id TEXT PRIMARY KEY,
        provider TEXT NOT NULL,
        label TEXT NOT NULL,
        encrypted_key TEXT NOT NULL,
        base_url TEXT NOT NULL,
        default_model TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS memories (
        id TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS chat_history (
        id TEXT PRIMARY KEY,
        role TEXT NOT NULL,
        text TEXT NOT NULL,
        provider TEXT,
        model TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS actions (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        summary TEXT NOT NULL,
        status TEXT NOT NULL,
        undo_payload TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS routines (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        trigger_phrase TEXT NOT NULL,
        steps_json TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS voices (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        provider TEXT NOT NULL,
        external_voice_id TEXT NOT NULL,
        sample_path TEXT,
        speed REAL NOT NULL,
        pitch REAL NOT NULL,
        emotion TEXT NOT NULL,
        consent_confirmed INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS reactions (
        id TEXT PRIMARY KEY,
        label TEXT NOT NULL,
        kind TEXT NOT NULL,
        file_path TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS costs (
        id TEXT PRIMARY KEY,
        day TEXT NOT NULL,
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        cost_usd REAL NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS pet_forms (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        spec_json TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
    `);

    // Seed a helpful starter routine if empty
    const routineCount = (this.db.prepare('SELECT COUNT(*) as c FROM routines').get() as { c: number }).c;
    if (routineCount === 0) {
      this.saveRoutine({
        name: 'Study mode',
        triggerPhrase: 'start study mode',
        steps: [
          { id: randomUUID(), type: 'mode', value: 'Quiet' },
          { id: randomUUID(), type: 'speak', value: 'Study mode is on. I will stay quiet and watch over your notes.' },
        ],
      });
    }
  }

  getSettingRaw(key: string): string | null {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
    return row ? row.value : null;
  }

  setSettingRaw(key: string, value: string): void {
    this.db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
  }

  getSettings(): AppSettings {
    const raw = this.getSettingRaw('app_settings');
    if (!raw) return structuredClone(DEFAULT_SETTINGS);
    try {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        look: { ...DEFAULT_SETTINGS.look, ...(parsed.look || {}) },
        personality: { ...DEFAULT_SETTINGS.personality, ...(parsed.personality || {}) },
        brains: { ...DEFAULT_SETTINGS.brains, ...(parsed.brains || {}) },
        permissions: { ...DEFAULT_SETTINGS.permissions, ...(parsed.permissions || {}) },
      };
    } catch {
      return structuredClone(DEFAULT_SETTINGS);
    }
  }

  updateSettings(partial: Partial<AppSettings>): AppSettings {
    const cur = this.getSettings();
    const next: AppSettings = {
      look: { ...cur.look, ...(partial.look || {}) },
      personality: { ...cur.personality, ...(partial.personality || {}) },
      brains: { ...cur.brains, ...(partial.brains || {}) },
      permissions: { ...cur.permissions, ...(partial.permissions || {}) },
    };
    this.setSettingRaw('app_settings', JSON.stringify(next));
    return next;
  }

  getOrCreatePairingToken(): string {
    const stored = this.getSettingRaw('pairing_token');
    if (stored?.startsWith('dpapi:')) return decryptSecret(stored);
    const token = stored?.startsWith('plain:') ? decryptSecret(stored) : stored || generatePairingToken();
    this.setSettingRaw('pairing_token', encryptSecret(token));
    return token;
  }

  // --- API Keys (encrypted at rest) ---
  listKeys(): ApiKeyRecord[] {
    const rows = this.db.prepare('SELECT * FROM api_keys ORDER BY created_at DESC').all() as Array<{
      id: string;
      provider: ProviderId;
      label: string;
      encrypted_key: string;
      base_url: string;
      default_model: string;
      enabled: number;
      created_at: number;
    }>;
    return rows.map((r) => ({
      id: r.id,
      provider: r.provider,
      label: r.label,
      baseUrl: r.base_url,
      defaultModel: r.default_model,
      enabled: r.enabled === 1,
      maskedKey: r.provider === 'ollama' ? 'local' : maskSecret(decryptSecret(r.encrypted_key)),
      createdAt: r.created_at,
    }));
  }

  getDecryptedKeys(): DecryptedApiKey[] {
    const rows = this.db.prepare('SELECT * FROM api_keys WHERE enabled = 1 ORDER BY created_at DESC').all() as Array<{
      id: string;
      provider: ProviderId;
      label: string;
      encrypted_key: string;
      base_url: string;
      default_model: string;
      enabled: number;
      created_at: number;
    }>;
    return rows.map((r) => {
      const apiKey = decryptSecret(r.encrypted_key);
      return {
        id: r.id,
        provider: r.provider,
        label: r.label,
        baseUrl: r.base_url,
        defaultModel: r.default_model,
        enabled: r.enabled === 1,
        maskedKey: r.provider === 'ollama' ? 'local' : maskSecret(apiKey),
        apiKey,
        createdAt: r.created_at,
      };
    });
  }

  saveKey(input: {
    provider: ProviderId;
    label: string;
    apiKey: string;
    baseUrl?: string;
    defaultModel?: string;
  }): ApiKeyRecord {
    const id = randomUUID();
    const now = Date.now();
    const defaults: Record<ProviderId, { baseUrl: string; model: string }> = {
      openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
      anthropic: { baseUrl: 'https://api.anthropic.com/v1', model: 'claude-3-5-haiku-latest' },
      gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.0-flash' },
      openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'nvidia/nemotron-3-ultra:free' },
      ollama: { baseUrl: 'http://127.0.0.1:11434', model: 'qwen2.5:1.5b' },
      elevenlabs: { baseUrl: 'https://api.elevenlabs.io/v1', model: 'eleven_multilingual_v2' },
    };
    const baseUrl = (input.baseUrl || defaults[input.provider].baseUrl).trim().replace(/\/+$/, '');
    const defaultModel = (input.defaultModel || defaults[input.provider].model).trim();
    const encrypted = input.provider === 'ollama' ? '' : encryptSecret(input.apiKey.trim());
    this.db.prepare(`
      INSERT INTO api_keys (id, provider, label, encrypted_key, base_url, default_model, enabled, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `).run(id, input.provider, input.label || input.provider, encrypted, baseUrl, defaultModel, now);
    return {
      id,
      provider: input.provider,
      label: input.label || input.provider,
      baseUrl,
      defaultModel,
      enabled: true,
      maskedKey: input.provider === 'ollama' ? 'local' : maskSecret(input.apiKey.trim()),
      createdAt: now,
    };
  }

  deleteKey(id: string): void {
    this.db.prepare('DELETE FROM api_keys WHERE id = ?').run(id);
  }

  toggleKey(id: string, enabled: boolean): void {
    this.db.prepare('UPDATE api_keys SET enabled = ? WHERE id = ?').run(enabled ? 1 : 0, id);
  }

  // --- Memories ---
  listMemories(query?: string): MemoryItem[] {
    const q = (query || '').trim();
    const rows = q
      ? (this.db
          .prepare('SELECT * FROM memories WHERE content LIKE ? OR category LIKE ? ORDER BY updated_at DESC')
          .all(`%${q}%`, `%${q}%`) as Array<{ id: string; category: MemoryItem['category']; content: string; created_at: number; updated_at: number }>)
      : (this.db
          .prepare('SELECT * FROM memories ORDER BY updated_at DESC')
          .all() as Array<{ id: string; category: MemoryItem['category']; content: string; created_at: number; updated_at: number }>);
    return rows.map((r) => ({
      id: r.id,
      category: r.category,
      content: r.content,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  addMemory(category: MemoryItem['category'], content: string): MemoryItem {
    const id = randomUUID();
    const now = Date.now();
    this.db.prepare('INSERT INTO memories (id, category, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run(
      id,
      category,
      content.trim(),
      now,
      now
    );
    return { id, category, content: content.trim(), createdAt: now, updatedAt: now };
  }

  updateMemory(id: string, content: string): void {
    this.db.prepare('UPDATE memories SET content = ?, updated_at = ? WHERE id = ?').run(content.trim(), Date.now(), id);
  }

  deleteMemory(id: string): void {
    this.db.prepare('DELETE FROM memories WHERE id = ?').run(id);
  }

  // --- Chat History ---
  addChatMessage(role: ChatMessage['role'], text: string, provider?: string, model?: string): ChatMessage {
    const id = randomUUID();
    const now = Date.now();
    this.db.prepare('INSERT INTO chat_history (id, role, text, provider, model, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      id,
      role,
      text,
      provider || null,
      model || null,
      now
    );
    return { id, role, text, provider, model, createdAt: now };
  }

  getChatHistory(limit = 40): ChatMessage[] {
    const rows = this.db
      .prepare('SELECT * FROM chat_history ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<{ id: string; role: ChatMessage['role']; text: string; provider: string | null; model: string | null; created_at: number }>;
    return rows.reverse().map((r) => ({
      id: r.id,
      role: r.role,
      text: r.text,
      provider: r.provider || undefined,
      model: r.model || undefined,
      createdAt: r.created_at,
    }));
  }

  clearChatHistory(): void {
    this.db.prepare('DELETE FROM chat_history').run();
  }

  // --- Action Log & Undo ---
  logAction(kind: string, summary: string, status: ActionLogEntry['status'], undoPayload?: unknown): ActionLogEntry {
    const id = randomUUID();
    const now = Date.now();
    this.db.prepare(
      'INSERT INTO actions (id, kind, summary, status, undo_payload, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, kind, summary, status, undoPayload ? JSON.stringify(undoPayload) : null, now);
    return { id, kind, summary, status, undoAvailable: !!undoPayload, createdAt: now };
  }

  getActionRaw(id: string): { id: string; kind: string; summary: string; status: string; undo_payload: string | null } | null {
    const row = this.db.prepare('SELECT id, kind, summary, status, undo_payload FROM actions WHERE id = ?').get(id) as
      | { id: string; kind: string; summary: string; status: string; undo_payload: string | null }
      | undefined;
    return row || null;
  }

  markActionStatus(id: string, status: ActionLogEntry['status']): void {
    this.db.prepare('UPDATE actions SET status = ? WHERE id = ?').run(status, id);
  }

  listActions(limit = 60): ActionLogEntry[] {
    const rows = this.db
      .prepare('SELECT id, kind, summary, status, undo_payload, created_at FROM actions ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<{
      id: string;
      kind: string;
      summary: string;
      status: ActionLogEntry['status'];
      undo_payload: string | null;
      created_at: number;
    }>;
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      summary: r.summary,
      status: r.status,
      undoAvailable: !!r.undo_payload && r.status === 'done',
      createdAt: r.created_at,
    }));
  }

  // --- Routines ---
  listRoutines(): Routine[] {
    const rows = this.db.prepare('SELECT * FROM routines ORDER BY created_at DESC').all() as Array<{
      id: string;
      name: string;
      trigger_phrase: string;
      steps_json: string;
      created_at: number;
    }>;
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      triggerPhrase: r.trigger_phrase,
      steps: JSON.parse(r.steps_json),
      createdAt: r.created_at,
    }));
  }

  saveRoutine(input: Omit<Routine, 'id' | 'createdAt'> & { id?: string }): Routine {
    const id = input.id || randomUUID();
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO routines (id, name, trigger_phrase, steps_json, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, trigger_phrase = excluded.trigger_phrase, steps_json = excluded.steps_json`
      )
      .run(id, input.name.trim(), input.triggerPhrase.trim().toLowerCase(), JSON.stringify(input.steps), now);
    return { id, name: input.name.trim(), triggerPhrase: input.triggerPhrase.trim().toLowerCase(), steps: input.steps, createdAt: now };
  }

  deleteRoutine(id: string): void {
    this.db.prepare('DELETE FROM routines WHERE id = ?').run(id);
  }

  // --- Voices & Reactions ---
  listVoices(): VoiceProfile[] {
    const rows = this.db.prepare('SELECT * FROM voices ORDER BY created_at DESC').all() as Array<{
      id: string;
      name: string;
      provider: VoiceProfile['provider'];
      external_voice_id: string;
      sample_path: string | null;
      speed: number;
      pitch: number;
      emotion: VoiceProfile['emotion'];
      consent_confirmed: number;
      created_at: number;
    }>;
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      provider: r.provider,
      externalVoiceId: r.external_voice_id,
      samplePath: r.sample_path,
      speed: r.speed,
      pitch: r.pitch,
      emotion: r.emotion,
      consentConfirmed: r.consent_confirmed === 1,
      createdAt: r.created_at,
    }));
  }

  saveVoiceRecord(voice: VoiceProfile): void {
    this.db
      .prepare(
        `INSERT INTO voices (id, name, provider, external_voice_id, sample_path, speed, pitch, emotion, consent_confirmed, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        voice.id,
        voice.name,
        voice.provider,
        voice.externalVoiceId,
        voice.samplePath,
        voice.speed,
        voice.pitch,
        voice.emotion,
        voice.consentConfirmed ? 1 : 0,
        voice.createdAt
      );
  }

  getVoice(id: string): VoiceProfile | null {
    const r = this.db.prepare('SELECT * FROM voices WHERE id = ?').get(id) as
      | {
          id: string;
          name: string;
          provider: VoiceProfile['provider'];
          external_voice_id: string;
          sample_path: string | null;
          speed: number;
          pitch: number;
          emotion: VoiceProfile['emotion'];
          consent_confirmed: number;
          created_at: number;
        }
      | undefined;
    if (!r) return null;
    return {
      id: r.id,
      name: r.name,
      provider: r.provider,
      externalVoiceId: r.external_voice_id,
      samplePath: r.sample_path,
      speed: r.speed,
      pitch: r.pitch,
      emotion: r.emotion,
      consentConfirmed: r.consent_confirmed === 1,
      createdAt: r.created_at,
    };
  }

  deleteVoiceRecord(id: string): void {
    this.db.prepare('DELETE FROM voices WHERE id = ?').run(id);
  }

  listReactions(): ReactionSound[] {
    const rows = this.db.prepare('SELECT * FROM reactions ORDER BY created_at DESC').all() as Array<{
      id: string;
      label: string;
      kind: ReactionSound['kind'];
      file_path: string;
      created_at: number;
    }>;
    return rows.map((r) => ({
      id: r.id,
      label: r.label,
      kind: r.kind,
      filePath: r.file_path,
      createdAt: r.created_at,
    }));
  }

  saveReactionRecord(rec: ReactionSound): void {
    this.db
      .prepare('INSERT INTO reactions (id, label, kind, file_path, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(rec.id, rec.label, rec.kind, rec.filePath, rec.createdAt);
  }

  getReaction(id: string): ReactionSound | null {
    const r = this.db.prepare('SELECT * FROM reactions WHERE id = ?').get(id) as
      | { id: string; label: string; kind: ReactionSound['kind']; file_path: string; created_at: number }
      | undefined;
    if (!r) return null;
    return { id: r.id, label: r.label, kind: r.kind, filePath: r.file_path, createdAt: r.created_at };
  }

  deleteReactionRecord(id: string): void {
    this.db.prepare('DELETE FROM reactions WHERE id = ?').run(id);
  }

  // --- Cost Tracking ---
  private todayStr(): string {
    return new Date().toISOString().slice(0, 10);
  }

  recordCost(provider: string, model: string, costUsd: number): void {
    this.db
      .prepare('INSERT INTO costs (id, day, provider, model, cost_usd, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(randomUUID(), this.todayStr(), provider, model, Math.max(0, costUsd), Date.now());
  }

  getCostSummary(): CostSummary {
    const day = this.todayStr();
    const rows = this.db
      .prepare('SELECT provider, SUM(cost_usd) as total, COUNT(*) as cnt FROM costs WHERE day = ? GROUP BY provider')
      .all(day) as Array<{ provider: string; total: number; cnt: number }>;
    const byProvider: Record<string, number> = {};
    let todayUsd = 0;
    let recentCount = 0;
    for (const r of rows) {
      byProvider[r.provider] = Number(r.total.toFixed(6));
      todayUsd += r.total;
      recentCount += r.cnt;
    }
    return {
      todayUsd: Number(todayUsd.toFixed(6)),
      dailyCapUsd: this.getSettings().brains.dailySpendCapUsd,
      byProvider,
      recentCount,
    };
  }

  // --- Pet Forms (saved 3D anime / human / character bodies) ---
  listPetForms(): CharacterRigSpec[] {
    const rows = this.db.prepare('SELECT spec_json FROM pet_forms ORDER BY created_at DESC').all() as Array<{ spec_json: string }>;
    return rows
      .map((r) => {
        try {
          return JSON.parse(r.spec_json) as CharacterRigSpec;
        } catch {
          return null;
        }
      })
      .filter((x): x is CharacterRigSpec => x !== null);
  }

  getPetForm(id: string): CharacterRigSpec | null {
    const row = this.db.prepare('SELECT spec_json FROM pet_forms WHERE id = ?').get(id) as { spec_json: string } | undefined;
    if (!row) return null;
    try {
      return JSON.parse(row.spec_json) as CharacterRigSpec;
    } catch {
      return null;
    }
  }

  savePetForm(form: CharacterRigSpec): CharacterRigSpec {
    this.db
      .prepare(
        `INSERT INTO pet_forms (id, name, spec_json, created_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, spec_json = excluded.spec_json`
      )
      .run(form.id, form.name, JSON.stringify(form), form.createdAt);
    return form;
  }

  deletePetForm(id: string): void {
    this.db.prepare('DELETE FROM pet_forms WHERE id = ?').run(id);
    const s = this.getSettings();
    if (s.look.activeFormId === id) {
      this.updateSettings({ look: { ...s.look, activeFormId: null, use3DAvatar: false } });
    }
  }

  // --- Pet Stats, XP, Level, Room Theme & Sticky Note ---
  getStats(): PetStats {
    const raw = this.getSettingRaw('pet_stats');
    const defaults: PetStats = {
      xp: 0,
      level: 1,
      pats: 0,
      treats: 0,
      ballCatches: 0,
      focusSessions: 0,
      roomTheme: 'cream',
      wellnessNudges: true,
      stickyNote: '',
    };
    if (!raw) return defaults;
    try {
      return { ...defaults, ...(JSON.parse(raw) as Partial<PetStats>) };
    } catch {
      return defaults;
    }
  }

  updateStats(partial: Partial<PetStats>): PetStats {
    const next = { ...this.getStats(), ...partial };
    next.level = Math.max(1, Math.floor(next.xp / 100) + 1);
    this.setSettingRaw('pet_stats', JSON.stringify(next));
    return next;
  }

  addXp(amount: number, reason: 'pat' | 'treat' | 'ball' | 'focus' | 'chat'): { stats: PetStats; leveledUp: boolean } {
    const cur = this.getStats();
    const next: PetStats = {
      ...cur,
      xp: cur.xp + Math.max(0, amount),
      pats: cur.pats + (reason === 'pat' ? 1 : 0),
      treats: cur.treats + (reason === 'treat' ? 1 : 0),
      ballCatches: cur.ballCatches + (reason === 'ball' ? 1 : 0),
      focusSessions: cur.focusSessions + (reason === 'focus' ? 1 : 0),
    };
    next.level = Math.max(1, Math.floor(next.xp / 100) + 1);
    this.setSettingRaw('pet_stats', JSON.stringify(next));
    return { stats: next, leveledUp: next.level > cur.level };
  }

  close(): void {
    this.db.close();
  }
}
