export type ProviderId = 'openai' | 'anthropic' | 'gemini' | 'openrouter' | 'ollama' | 'elevenlabs';

export type TaskTier = 'fast' | 'strong' | 'vision';

export type CorrectionLevel = 'off' | 'gentle' | 'strict';

export type PetMode = 'Roam' | 'Follow' | 'Play' | 'Sleep' | 'Quiet';

export type PetPose =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sit'
  | 'sleep'
  | 'stretch'
  | 'happy'
  | 'sad'
  | 'talk'
  | 'point'
  | 'wave'
  | 'think'
  | 'type'
  | 'jump'
  | 'float'
  | 'domain'
  | 'teleport'
  | 'held'
  | 'climb'
  | 'sniff'
  | 'door_out'
  | 'door_in';

export type Species = 'dog' | 'cat' | 'human' | 'character';

export type FormStyle = '3d-anime' | '3d-human' | 'chibi-3d' | 'dog';

export type HairStyle = 'spiky' | 'long' | 'bob' | 'short' | 'ponytail' | 'twintails' | 'none';

export type AccessoryKind = 'none' | 'glasses' | 'cat_ears' | 'headphones' | 'halo' | 'horns' | 'ribbon';

export type GestureProfile = 'energetic' | 'graceful' | 'cool' | 'shy' | 'heroic';

export interface CharacterRigSpec {
  id: string;
  name: string;
  style: FormStyle;
  skinColor: string;
  hairColor: string;
  hairStyle: HairStyle;
  eyeColor: string;
  outfitPrimary: string;
  outfitSecondary: string;
  accentColor: string;
  shoeColor: string;
  accessory: AccessoryKind;
  gestureProfile: GestureProfile;
  usePhotoFace: boolean;
  photoDataUrl: string | null;
  portraitDataUrl: string | null;
  personalityHint: string;
  createdAt: number;
}

export type Outfit = 'none' | 'scarf' | 'glasses' | 'hat' | 'bow' | 'cape';

export interface ModelSweepResult {
  ok: boolean;
  provider: ProviderId;
  availableModels: string[];
  pickedFast: string;
  pickedStrong: string;
  pickedVision: string;
  error?: string;
}

export interface ApiKeyRecord {
  id: string;
  provider: ProviderId;
  label: string;
  baseUrl: string;
  defaultModel: string;
  enabled: boolean;
  maskedKey: string;
  createdAt: number;
}

export interface BrainSettings {
  autoMode: boolean;
  fastModel: string;
  strongModel: string;
  visionModel: string;
  dailySpendCapUsd: number;
}

export interface CostSummary {
  todayUsd: number;
  dailyCapUsd: number;
  byProvider: Record<string, number>;
  recentCount: number;
}

export interface PermissionsSettings {
  screen: boolean;
  mic: boolean;
  keyboard: boolean;
  mouse: boolean;
  windowControl: boolean;
  clipboard: boolean;
  notifications: boolean;
  terminal: boolean;
  files: boolean;
  correctionLevel: CorrectionLevel;
  blocklist: string[];
  focusAutoQuiet: boolean;
  watchingPaused: boolean;
  wakeWordEnabled: boolean;
  wakeWord: string;
}

export interface LookSettings {
  photoDataUrl: string | null;
  spriteSheetDataUrl: string | null;
  useSpriteSheet: boolean;
  size: number;
  outfit: Outfit;
  activeFormId: string | null;
  use3DAvatar: boolean;
  showRoom: boolean;
  illustrated?: boolean;
  modelFile?: string;
  decor?: string;
  routineEnabled?: boolean;
}

export interface PersonalitySettings {
  name: string;
  species: Species;
  preset: string;
  instructions: string;
  activeVoiceId: string | null;
  reactionEnabled: boolean;
}

export interface VoiceProfile {
  id: string;
  name: string;
  provider: 'system' | 'elevenlabs' | 'openai' | 'local_xtts' | 'local_openvoice';
  externalVoiceId: string;
  samplePath: string | null;
  speed: number;
  pitch: number;
  emotion: 'warm' | 'cheerful' | 'calm' | 'excited' | 'gentle';
  consentConfirmed: boolean;
  createdAt: number;
}

export interface ReactionSound {
  id: string;
  label: string;
  kind: 'bark' | 'meow' | 'chirp' | 'other';
  filePath: string;
  createdAt: number;
}

export interface MemoryItem {
  id: string;
  category: 'profile' | 'habit' | 'preference' | 'fact' | 'chat';
  content: string;
  createdAt: number;
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  provider?: string;
  model?: string;
  createdAt: number;
}

export interface ActionLogEntry {
  id: string;
  kind: string;
  summary: string;
  status: 'done' | 'pending' | 'blocked' | 'undone' | 'failed';
  undoAvailable: boolean;
  createdAt: number;
}

export interface RoutineStep {
  id: string;
  type: 'open_app' | 'open_url' | 'terminal' | 'speak' | 'mode' | 'reminder';
  value: string;
}

export interface Routine {
  id: string;
  name: string;
  triggerPhrase: string;
  steps: RoutineStep[];
  createdAt: number;
}

export interface TypingSuggestion {
  id: string;
  kind: 'spelling' | 'grammar' | 'fact' | 'math' | 'code';
  original: string;
  suggestion: string;
  explanation: string;
  cursorX: number;
  cursorY: number;
}

export interface Annotation {
  id: string;
  kind: 'circle' | 'arrow';
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  radius?: number;
  label?: string;
  expiresAt: number;
}

export interface PendingConfirmation {
  id: string;
  title: string;
  detail: string;
  kind: 'delete' | 'send' | 'pay' | 'install' | 'terminal' | 'command' | 'phone_call' | 'phone_message';
  createdAt: number;
}

export interface PairingInfo {
  port: number;
  lanIps: string[];
  token: string;
  qrDataUrl: string;
  connectedDevice: string | null;
  petLocation: 'laptop' | 'phone';
}

export type RoomTheme = 'cream' | 'sakura' | 'matcha' | 'midnight';

export interface PetStats {
  xp: number;
  level: number;
  pats: number;
  treats: number;
  ballCatches: number;
  focusSessions: number;
  roomTheme: RoomTheme;
  wellnessNudges: boolean;
  stickyNote: string;
}

export interface AppSettings {
  look: LookSettings;
  personality: PersonalitySettings;
  brains: BrainSettings;
  permissions: PermissionsSettings;
}

export interface ActiveWindowInfo {
  title: string;
  processName: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isFullscreen: boolean;
  isBlocked: boolean;
}

export interface ScreenPetBridge {
  // Overlay
  listen: (fn: (event: string, ...args: unknown[]) => void) => () => void;
  interactive: (active: boolean) => void;
  menu: () => void;
  ready: () => void;
  openDashboard: (tab?: string) => void;
  openExternal: (url: string) => void;
  // Chat & Actions
  chat: (text: string, opts?: { tier?: TaskTier; includeScreen?: boolean; inOwnPc?: boolean }) => Promise<{ reply: string; provider?: string; model?: string; costUsd?: number; plan?: string[]; needsConfirm?: PendingConfirmation; error?: string }>;
  confirmAction: (id: string, approved: boolean) => Promise<{ ok: boolean; message: string }>;
  stopAll: () => Promise<void>;
  applySuggestion: (suggestion: TypingSuggestion) => Promise<{ ok: boolean; message: string }>;
  dismissSuggestion: (id: string) => void;
  clearAnnotations: () => void;
  // Settings & Data
  getSettings: () => Promise<AppSettings>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>;
  // Keys & Cost
  listKeys: () => Promise<ApiKeyRecord[]>;
  saveKey: (input: { provider: ProviderId; label: string; apiKey: string; baseUrl?: string; defaultModel?: string }) => Promise<{ record: ApiKeyRecord; sweep: ModelSweepResult }>;
  sweepKeyModels: (id: string) => Promise<ModelSweepResult>;
  deleteKey: (id: string) => Promise<void>;
  toggleKey: (id: string, enabled: boolean) => Promise<void>;
  getCostSummary: () => Promise<CostSummary>;
  // Memory & Chat History
  listMemories: (query?: string) => Promise<MemoryItem[]>;
  addMemory: (category: MemoryItem['category'], content: string) => Promise<MemoryItem>;
  updateMemory: (id: string, content: string) => Promise<void>;
  deleteMemory: (id: string) => Promise<void>;
  getChatHistory: (limit?: number) => Promise<ChatMessage[]>;
  clearChatHistory: () => Promise<void>;
  // Actions & Undo
  listActions: (limit?: number) => Promise<ActionLogEntry[]>;
  undoAction: (id: string) => Promise<{ ok: boolean; message: string }>;
  // Routines
  listRoutines: () => Promise<Routine[]>;
  saveRoutine: (routine: Omit<Routine, 'id' | 'createdAt'> & { id?: string }) => Promise<Routine>;
  deleteRoutine: (id: string) => Promise<void>;
  runRoutine: (id: string) => Promise<{ ok: boolean; message: string }>;
  // Look / Photo-to-pet
  generateSpriteSheet: (photoDataUrl: string, stylePrompt?: string) => Promise<{ ok: boolean; dataUrl?: string; error?: string }>;
  morphPhotoToCharacter: (input: {
    photoDataUrl: string;
    style: FormStyle;
    nameHint?: string;
    usePhotoFace?: boolean;
    generatePortrait?: boolean;
  }) => Promise<{ ok: boolean; form?: CharacterRigSpec; usedAi?: boolean; note?: string; error?: string }>;
  listPetForms: () => Promise<CharacterRigSpec[]>;
  savePetForm: (form: CharacterRigSpec) => Promise<CharacterRigSpec>;
  deletePetForm: (id: string) => Promise<void>;
  activatePetForm: (id: string | null) => Promise<AppSettings>;
  triggerGesture: (pose: PetPose, line?: string) => void;
  // Toys, Focus, XP & Room Extras
  getStats: () => Promise<PetStats>;
  addXp: (amount: number, reason: 'pat' | 'treat' | 'ball' | 'focus' | 'chat') => Promise<PetStats>;
  updateStats: (partial: Partial<PetStats>) => Promise<PetStats>;
  tossBall: () => void;
  feedTreat: () => void;
  startFocusTimer: (minutes: number, label?: string) => Promise<{ ok: boolean; endsAt: number }>;
  cancelFocusTimer: () => Promise<void>;
  // Voice & Reactions
  listVoices: () => Promise<VoiceProfile[]>;
  saveVoice: (input: {
    name: string;
    provider: VoiceProfile['provider'];
    sampleDataUrl?: string;
    sampleExt?: string;
    speed: number;
    pitch: number;
    emotion: VoiceProfile['emotion'];
    consentConfirmed: boolean;
  }) => Promise<{ ok: boolean; voice?: VoiceProfile; error?: string }>;
  deleteVoice: (id: string) => Promise<void>;
  speakText: (text: string, voiceId?: string | null) => Promise<{ ok: boolean; audioDataUrl?: string; useBrowserTts?: boolean; speed?: number; pitch?: number; error?: string }>;
  listReactions: () => Promise<ReactionSound[]>;
  saveReaction: (input: { label: string; kind: ReactionSound['kind']; audioDataUrl: string; ext: string }) => Promise<ReactionSound>;
  deleteReaction: (id: string) => Promise<void>;
  getReactionAudio: (id: string) => Promise<string | null>;
  // Watcher
  toggleWatchPause: (paused: boolean) => Promise<void>;
  getActiveWindow: () => Promise<ActiveWindowInfo | null>;
  // Phone Pairing
  getPairingInfo: () => Promise<PairingInfo>;
  sendPetToPhone: () => Promise<{ ok: boolean; message: string }>;
  recallPetFromPhone: () => Promise<{ ok: boolean; message: string }>;
  sendPhoneCommand: (cmd: string, payload?: Record<string, unknown>) => Promise<{ ok: boolean; message: string }>;
  // Typing helper (local test / live)
  checkDraftText: (text: string, cursorX?: number, cursorY?: number) => Promise<TypingSuggestion | null>;
}
