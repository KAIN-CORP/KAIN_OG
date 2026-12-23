import { contextBridge, ipcRenderer } from 'electron';
import type { ScreenPetBridge } from '../shared/types';

const api: ScreenPetBridge = {
  listen: (fn) => {
    const handler = (_: unknown, event: string, ...args: unknown[]) => fn(event, ...args);
    ipcRenderer.on('pet-event', handler);
    return () => ipcRenderer.removeListener('pet-event', handler);
  },
  interactive: (value) => ipcRenderer.send('interactive', value),
  menu: () => ipcRenderer.send('menu'),
  ready: () => ipcRenderer.send('ready'),
  openDashboard: (tab) => ipcRenderer.send('open-dashboard', tab),
  openExternal: (url) => ipcRenderer.send('open-external', url),

  chat: (text, opts) => ipcRenderer.invoke('chat', text, opts),
  confirmAction: (id, approved) => ipcRenderer.invoke('confirm-action', id, approved),
  stopAll: () => ipcRenderer.invoke('stop-all'),
  applySuggestion: (s) => ipcRenderer.invoke('apply-suggestion', s),
  dismissSuggestion: (id) => ipcRenderer.send('dismiss-suggestion', id),
  clearAnnotations: () => ipcRenderer.send('clear-annotations'),

  getSettings: () => ipcRenderer.invoke('get-settings'),
  updateSettings: (partial) => ipcRenderer.invoke('update-settings', partial),

  listKeys: () => ipcRenderer.invoke('list-keys'),
  saveKey: (input) => ipcRenderer.invoke('save-key', input),
  sweepKeyModels: (id) => ipcRenderer.invoke('sweep-key-models', id),
  deleteKey: (id) => ipcRenderer.invoke('delete-key', id),
  toggleKey: (id, enabled) => ipcRenderer.invoke('toggle-key', id, enabled),
  getCostSummary: () => ipcRenderer.invoke('get-cost-summary'),

  listMemories: (query) => ipcRenderer.invoke('list-memories', query),
  addMemory: (category, content) => ipcRenderer.invoke('add-memory', category, content),
  updateMemory: (id, content) => ipcRenderer.invoke('update-memory', id, content),
  deleteMemory: (id) => ipcRenderer.invoke('delete-memory', id),
  getChatHistory: (limit) => ipcRenderer.invoke('get-chat-history', limit),
  clearChatHistory: () => ipcRenderer.invoke('clear-chat-history'),

  listActions: (limit) => ipcRenderer.invoke('list-actions', limit),
  undoAction: (id) => ipcRenderer.invoke('undo-action', id),

  listRoutines: () => ipcRenderer.invoke('list-routines'),
  saveRoutine: (routine) => ipcRenderer.invoke('save-routine', routine),
  deleteRoutine: (id) => ipcRenderer.invoke('delete-routine', id),
  runRoutine: (id) => ipcRenderer.invoke('run-routine', id),

  generateSpriteSheet: (photoDataUrl, stylePrompt) => ipcRenderer.invoke('generate-sprite-sheet', photoDataUrl, stylePrompt),
  morphPhotoToCharacter: (input) => ipcRenderer.invoke('morph-photo-to-character', input),
  listPetForms: () => ipcRenderer.invoke('list-pet-forms'),
  savePetForm: (form) => ipcRenderer.invoke('save-pet-form', form),
  deletePetForm: (id) => ipcRenderer.invoke('delete-pet-form', id),
  activatePetForm: (id) => ipcRenderer.invoke('activate-pet-form', id),
  triggerGesture: (pose, line) => ipcRenderer.send('trigger-gesture', pose, line),
  getStats: () => ipcRenderer.invoke('get-stats'),
  addXp: (amount, reason) => ipcRenderer.invoke('add-xp', amount, reason),
  updateStats: (partial) => ipcRenderer.invoke('update-stats', partial),
  tossBall: () => ipcRenderer.send('toss-ball'),
  feedTreat: () => ipcRenderer.send('feed-treat'),
  startFocusTimer: (minutes, label) => ipcRenderer.invoke('start-focus-timer', minutes, label),
  cancelFocusTimer: () => ipcRenderer.invoke('cancel-focus-timer'),

  listVoices: () => ipcRenderer.invoke('list-voices'),
  saveVoice: (input) => ipcRenderer.invoke('save-voice', input),
  deleteVoice: (id) => ipcRenderer.invoke('delete-voice', id),
  speakText: (text, voiceId) => ipcRenderer.invoke('speak-text', text, voiceId),
  listReactions: () => ipcRenderer.invoke('list-reactions'),
  saveReaction: (input) => ipcRenderer.invoke('save-reaction', input),
  deleteReaction: (id) => ipcRenderer.invoke('delete-reaction', id),
  getReactionAudio: (id) => ipcRenderer.invoke('get-reaction-audio', id),

  toggleWatchPause: (paused) => ipcRenderer.invoke('toggle-watch-pause', paused),
  getActiveWindow: () => ipcRenderer.invoke('get-active-window'),

  getPairingInfo: () => ipcRenderer.invoke('get-pairing-info'),
  sendPetToPhone: () => ipcRenderer.invoke('send-pet-to-phone'),
  recallPetFromPhone: () => ipcRenderer.invoke('recall-pet-from-phone'),
  sendPhoneCommand: (cmd, payload) => ipcRenderer.invoke('send-phone-command', cmd, payload),

  checkDraftText: (text, cursorX, cursorY) => ipcRenderer.invoke('check-draft-text', text, cursorX, cursorY),
};

contextBridge.exposeInMainWorld('pet', api);
