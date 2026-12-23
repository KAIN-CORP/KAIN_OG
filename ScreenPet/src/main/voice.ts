import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactionSound, VoiceProfile } from '../shared/types';
import type { ScreenPetDB } from './db';

export class VoiceManager {
  private voiceDir: string;
  private reactionDir: string;

  constructor(private db: ScreenPetDB, userDataPath: string) {
    this.voiceDir = join(userDataPath, 'voices');
    this.reactionDir = join(userDataPath, 'reactions');
    mkdirSync(this.voiceDir, { recursive: true });
    mkdirSync(this.reactionDir, { recursive: true });
  }

  private decodeDataUrl(dataUrl: string): { mime: string; buf: Buffer } {
    const idx = dataUrl.indexOf(';base64,');
    if (idx === -1) throw new Error('Invalid audio data URL.');
    const mime = dataUrl.slice(5, idx);
    const buf = Buffer.from(dataUrl.slice(idx + 8), 'base64');
    return { mime, buf };
  }

  async saveVoice(input: {
    name: string;
    provider: VoiceProfile['provider'];
    sampleDataUrl?: string;
    sampleExt?: string;
    speed: number;
    pitch: number;
    emotion: VoiceProfile['emotion'];
    consentConfirmed: boolean;
  }): Promise<{ ok: boolean; voice?: VoiceProfile; error?: string }> {
    if (!input.name.trim()) return { ok: false, error: 'Please give this voice a name.' };
    if (input.provider !== 'system' && !input.consentConfirmed) {
      return {
        ok: false,
        error: 'Please confirm that this is your own voice or that the voice owner agreed before cloning.',
      };
    }

    const id = randomUUID();
    let samplePath: string | null = null;
    let externalVoiceId = '';

    if (input.sampleDataUrl) {
      const { buf } = this.decodeDataUrl(input.sampleDataUrl);
      const ext = (input.sampleExt || 'wav').replace(/[^a-z0-9]/gi, '') || 'wav';
      samplePath = join(this.voiceDir, `${id}.${ext}`);
      writeFileSync(samplePath, buf);

      // If ElevenLabs is selected and key exists, clone right away
      if (input.provider === 'elevenlabs') {
        const key = this.db.getDecryptedKeys().find((k) => k.provider === 'elevenlabs');
        if (!key) {
          return {
            ok: false,
            error: 'Add an ElevenLabs API key in the Brains tab first (or save as System / Local XTTS).',
          };
        }
        try {
          const form = new FormData();
          form.append('name', input.name.trim());
          form.append('files', new Blob([new Uint8Array(buf)], { type: 'audio/wav' }), `sample.${ext}`);
          form.append('description', 'ScreenPet custom voice with user consent');
          const res = await fetch(`${key.baseUrl}/voices/add`, {
            method: 'POST',
            headers: { 'xi-api-key': key.apiKey },
            body: form,
          });
          if (!res.ok) {
            return { ok: false, error: `ElevenLabs clone failed (HTTP ${res.status}): ${(await res.text()).slice(0, 160)}` };
          }
          const data = (await res.json()) as { voice_id?: string };
          externalVoiceId = data.voice_id || '';
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : String(err) };
        }
      }
    }

    const voice: VoiceProfile = {
      id,
      name: input.name.trim(),
      provider: input.provider,
      externalVoiceId,
      samplePath,
      speed: input.speed,
      pitch: input.pitch,
      emotion: input.emotion,
      consentConfirmed: input.consentConfirmed,
      createdAt: Date.now(),
    };
    this.db.saveVoiceRecord(voice);
    return { ok: true, voice };
  }

  deleteVoice(id: string): void {
    const v = this.db.getVoice(id);
    if (v?.samplePath && existsSync(v.samplePath)) {
      try {
        unlinkSync(v.samplePath);
      } catch {
        // ignore
      }
    }
    this.db.deleteVoiceRecord(id);
    const settings = this.db.getSettings();
    if (settings.personality.activeVoiceId === id) {
      this.db.updateSettings({ personality: { ...settings.personality, activeVoiceId: null } });
    }
  }

  async speakText(
    text: string,
    voiceId?: string | null
  ): Promise<{ ok: boolean; audioDataUrl?: string; useBrowserTts?: boolean; speed?: number; pitch?: number; error?: string }> {
    const clean = text.trim();
    if (!clean) return { ok: false, error: 'Nothing to say.' };
    const voice = voiceId ? this.db.getVoice(voiceId) : null;
    const speed = voice?.speed ?? 1.0;
    const pitch = voice?.pitch ?? 1.0;

    if (voice && voice.provider === 'elevenlabs' && voice.externalVoiceId) {
      const key = this.db.getDecryptedKeys().find((k) => k.provider === 'elevenlabs');
      if (key) {
        try {
          const stability = voice.emotion === 'calm' || voice.emotion === 'gentle' ? 0.72 : voice.emotion === 'excited' ? 0.35 : 0.5;
          const res = await fetch(`${key.baseUrl}/text-to-speech/${encodeURIComponent(voice.externalVoiceId)}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'xi-api-key': key.apiKey,
            },
            body: JSON.stringify({
              text: clean,
              model_id: key.defaultModel || 'eleven_multilingual_v2',
              voice_settings: { stability, similarity_boost: 0.75, speed },
            }),
          });
          if (res.ok) {
            const arr = Buffer.from(await res.arrayBuffer());
            return { ok: true, audioDataUrl: `data:audio/mpeg;base64,${arr.toString('base64')}`, speed, pitch };
          }
        } catch {
          // fall back to browser TTS
        }
      }
    }

    if (voice && voice.provider === 'openai') {
      const key = this.db.getDecryptedKeys().find((k) => k.provider === 'openai');
      if (key) {
        try {
          const res = await fetch(`${key.baseUrl}/audio/speech`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${key.apiKey}`,
            },
            body: JSON.stringify({ model: 'tts-1', voice: 'nova', input: clean, speed }),
          });
          if (res.ok) {
            const arr = Buffer.from(await res.arrayBuffer());
            return { ok: true, audioDataUrl: `data:audio/mpeg;base64,${arr.toString('base64')}`, speed, pitch };
          }
        } catch {
          // fall back
        }
      }
    }

    return { ok: true, useBrowserTts: true, speed, pitch };
  }

  saveReaction(input: { label: string; kind: ReactionSound['kind']; audioDataUrl: string; ext: string }): ReactionSound {
    const id = randomUUID();
    const { buf } = this.decodeDataUrl(input.audioDataUrl);
    const ext = input.ext.replace(/[^a-z0-9]/gi, '') || 'wav';
    const filePath = join(this.reactionDir, `${id}.${ext}`);
    writeFileSync(filePath, buf);
    const rec: ReactionSound = {
      id,
      label: input.label.trim() || input.kind,
      kind: input.kind,
      filePath,
      createdAt: Date.now(),
    };
    this.db.saveReactionRecord(rec);
    return rec;
  }

  deleteReaction(id: string): void {
    const rec = this.db.getReaction(id);
    if (rec && existsSync(rec.filePath)) {
      try {
        unlinkSync(rec.filePath);
      } catch {
        // ignore
      }
    }
    this.db.deleteReactionRecord(id);
  }

  getReactionAudio(id: string): string | null {
    const rec = this.db.getReaction(id);
    if (!rec || !existsSync(rec.filePath)) return null;
    const ext = rec.filePath.split('.').pop()?.toLowerCase() || 'wav';
    const mime = ext === 'mp3' ? 'audio/mpeg' : ext === 'ogg' ? 'audio/ogg' : 'audio/wav';
    return `data:${mime};base64,${readFileSync(rec.filePath).toString('base64')}`;
  }
}
