import { randomUUID } from 'node:crypto';
import type {
  AccessoryKind,
  CharacterRigSpec,
  FormStyle,
  GestureProfile,
  HairStyle,
  ModelSweepResult,
  ProviderId,
  TaskTier,
} from '../shared/types';
import type { DecryptedApiKey, ScreenPetDB } from './db';
import { SAFETY_SYSTEM_PROMPT } from './safety';

export interface ChatRequest {
  userText: string;
  tier: TaskTier;
  imageDataUrl?: string | null;
  extraContext?: string;
}

export interface ChatResponse {
  reply: string;
  provider: string;
  model: string;
  costUsd: number;
}

const MODEL_PRICES_PER_1K_TOKENS: Array<{ match: RegExp; input: number; output: number }> = [
  { match: /gpt-4o-mini/i, input: 0.00015, output: 0.0006 },
  { match: /gpt-4o/i, input: 0.0025, output: 0.01 },
  { match: /claude-3-5-haiku|haiku/i, input: 0.0008, output: 0.004 },
  { match: /claude-3-5-sonnet|sonnet/i, input: 0.003, output: 0.015 },
  { match: /gemini-2\.0-flash|gemini-1\.5-flash|flash/i, input: 0.0001, output: 0.0004 },
  { match: /gemini.*pro/i, input: 0.00125, output: 0.005 },
];

function estimateCost(provider: string, model: string, inputChars: number, outputChars: number): number {
  if (provider === 'ollama') return 0;
  const inTok = Math.max(1, inputChars / 4);
  const outTok = Math.max(1, outputChars / 4);
  const hit = MODEL_PRICES_PER_1K_TOKENS.find((p) => p.match.test(model));
  const inRate = hit ? hit.input : 0.001;
  const outRate = hit ? hit.output : 0.003;
  return Number(((inTok / 1000) * inRate + (outTok / 1000) * outRate).toFixed(6));
}

function pickModelForTier(key: DecryptedApiKey, tier: TaskTier, overrideFast: string, overrideStrong: string, overrideVision: string): string {
  // Dedicated routing: OpenRouter -> Nemotron 3 Ultra, Ollama -> local installed model (never pick paid image models!)
  if (key.provider === 'openrouter') {
    const candidate = tier === 'strong' ? overrideStrong : tier === 'vision' ? overrideVision : overrideFast;
    if (candidate && /nemotron/i.test(candidate)) return candidate;
    if (key.defaultModel && /nemotron/i.test(key.defaultModel)) return key.defaultModel;
    return 'nvidia/nemotron-3-ultra:free';
  }
  if (key.provider === 'ollama') {
    return key.defaultModel || 'qwen2.5:1.5b';
  }

  if (tier === 'fast' && overrideFast) return overrideFast;
  if (tier === 'strong' && overrideStrong) return overrideStrong;
  if (tier === 'vision' && overrideVision) return overrideVision;

  if (key.defaultModel) return key.defaultModel;
  switch (key.provider) {
    case 'openai':
      return tier === 'strong' ? 'gpt-4o' : 'gpt-4o-mini';
    case 'anthropic':
      return tier === 'strong' ? 'claude-3-5-sonnet-latest' : 'claude-3-5-haiku-latest';
    case 'gemini':
      return tier === 'strong' ? 'gemini-2.5-pro' : 'gemini-2.0-flash';
    default:
      return '';
  }
}

export class AIRouter {
  constructor(private db: ScreenPetDB) {}

  buildSystemPrompt(extraContext?: string): string {
    const settings = this.db.getSettings();
    const memories = this.db.listMemories().slice(0, 20);
    const memBlock =
      memories.length > 0
        ? 'Things you remember about the user:\n' + memories.map((m) => `- [${m.category}] ${m.content}`).join('\n')
        : '';
    return [
      `Name: ${settings.personality.name} | Species: ${settings.personality.species}`,
      settings.personality.instructions,
      SAFETY_SYSTEM_PROMPT,
      memBlock,
      extraContext || '',
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  async chat(req: ChatRequest, signal?: AbortSignal): Promise<ChatResponse> {
    const settings = this.db.getSettings();
    const cost = this.db.getCostSummary();
    if (cost.dailyCapUsd > 0 && cost.todayUsd >= cost.dailyCapUsd) {
      throw new Error(`Daily spending cap reached ($${cost.todayUsd.toFixed(4)} / $${cost.dailyCapUsd.toFixed(2)}). You can raise it in Brains or switch to local Ollama.`);
    }

    const keys = this.db.getDecryptedKeys().filter((k) => k.provider !== 'elevenlabs');
    if (keys.length === 0) {
      throw new Error('No AI keys added yet. Open the Dashboard → Brains tab to add OpenAI, Anthropic, Gemini, OpenRouter, or local Ollama.');
    }

    // Dedicated two-brain auto-switching:
    // - OpenRouter (Nemotron 3 Ultra) for strong/complex requests
    // - Local Ollama for fast everyday chat, with seamless mutual fallback!
    const preferredKeys = keys.filter((k) => k.provider === 'openrouter' || k.provider === 'ollama');
    const pool = preferredKeys.length > 0 ? preferredKeys : keys;
    const ordered = [...pool].sort((a, b) => {
      const score = (k: DecryptedApiKey) => {
        if (req.tier === 'strong') {
          if (k.provider === 'openrouter') return 5;
          if (k.provider === 'ollama') return 4;
          return 1;
        }
        // fast / vision: try local Ollama first (free, zero credit errors!), fallback to Nemotron 3 Ultra
        if (k.provider === 'ollama') return 5;
        if (k.provider === 'openrouter') return 4;
        return 1;
      };
      return score(b) - score(a);
    });

    const systemPrompt = this.buildSystemPrompt(req.extraContext);
    const history = this.db.getChatHistory(10).filter((m) => m.role !== 'system');
    const errors: string[] = [];

    for (const key of ordered) {
      const model = pickModelForTier(
        key,
        req.tier,
        settings.brains.fastModel,
        settings.brains.strongModel,
        settings.brains.visionModel
      );
      try {
        const reply = await this.callProvider(key, model, systemPrompt, history, req.userText, req.imageDataUrl, signal);
        const est = estimateCost(key.provider, model, systemPrompt.length + req.userText.length, reply.length);
        this.db.recordCost(key.provider, model, est);
        return { reply, provider: key.provider, model, costUsd: est };
      } catch (err) {
        if (signal?.aborted) throw new Error('Stopped by user.');
        errors.push(`${key.provider} (${model}): ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    throw new Error(`All configured models failed:\n${errors.join('\n')}`);
  }

  private async callProvider(
    key: DecryptedApiKey,
    model: string,
    systemPrompt: string,
    history: Array<{ role: 'user' | 'assistant' | 'system'; text: string }>,
    userText: string,
    imageDataUrl?: string | null,
    signal?: AbortSignal
  ): Promise<string> {
    if (key.provider === 'openai' || key.provider === 'openrouter') {
      const messages: Array<Record<string, unknown>> = [{ role: 'system', content: systemPrompt }];
      for (const h of history) messages.push({ role: h.role, content: h.text });
      if (imageDataUrl) {
        messages.push({
          role: 'user',
          content: [
            { type: 'text', text: userText },
            { type: 'image_url', image_url: { url: imageDataUrl } },
          ],
        });
      } else {
        messages.push({ role: 'user', content: userText });
      }
      const res = await fetch(`${key.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key.apiKey}`,
        },
        body: JSON.stringify({ model, messages, max_tokens: 700 }),
        signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 180)}`);
      const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      return data.choices?.[0]?.message?.content?.trim() || '(empty reply)';
    }

    if (key.provider === 'anthropic') {
      const messages: Array<Record<string, unknown>> = history.map((h) => ({
        role: h.role === 'assistant' ? 'assistant' : 'user',
        content: h.text,
      }));
      if (imageDataUrl && imageDataUrl.includes(';base64,')) {
        const [meta, b64] = imageDataUrl.split(';base64,');
        const mediaType = meta.replace('data:', '') || 'image/png';
        messages.push({
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mediaType, data: b64 } },
            { type: 'text', text: userText },
          ],
        });
      } else {
        messages.push({ role: 'user', content: userText });
      }
      const res = await fetch(`${key.baseUrl}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': key.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({ model, system: systemPrompt, messages, max_tokens: 700 }),
        signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 180)}`);
      const data = (await res.json()) as { content?: Array<{ text?: string }> };
      return data.content?.map((c) => c.text || '').join('').trim() || '(empty reply)';
    }

    if (key.provider === 'gemini') {
      const parts: Array<Record<string, unknown>> = [{ text: userText }];
      if (imageDataUrl && imageDataUrl.includes(';base64,')) {
        const [meta, b64] = imageDataUrl.split(';base64,');
        const mimeType = meta.replace('data:', '') || 'image/png';
        parts.push({ inline_data: { mime_type: mimeType, data: b64 } });
      }
      const contents = [
        ...history.map((h) => ({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: h.text }],
        })),
        { role: 'user', parts },
      ];
      const url = `${key.baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { maxOutputTokens: 700 },
        }),
        signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 180)}`);
      const data = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
      return data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim() || '(empty reply)';
    }

    if (key.provider === 'ollama') {
      const isVisionLocal = /llava|vision|moondream|bakllava|minicpm/i.test(model);
      const messages = [
        { role: 'system', content: systemPrompt },
        ...history.map((h) => ({ role: h.role, content: h.text })),
        {
          role: 'user',
          content: userText,
          // Never attach raw images to text-only local models (prevents HTTP 400!)
          ...(isVisionLocal && imageDataUrl && imageDataUrl.includes(';base64,')
            ? { images: [imageDataUrl.split(';base64,')[1]] }
            : {}),
        },
      ];
      let targetModel = model;
      // Pre-check /api/tags when default is missing so Ollama hits the real local model on the FIRST try!
      let res = await fetch(`${key.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: targetModel, messages, stream: false }),
        signal,
      });
      if (res.status === 404 || res.status === 400) {
        try {
          const tagsRes = await fetch(`${key.baseUrl}/api/tags`, { signal });
          if (tagsRes.ok) {
            const tags = (await tagsRes.json()) as { models?: Array<{ name?: string }> };
            const installed = tags.models?.find((m) => m.name)?.name;
            if (installed) {
              targetModel = installed;
              const textOnlyMessages = messages.map(({ role, content }) => ({ role, content }));
              res = await fetch(`${key.baseUrl}/api/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ model: targetModel, messages: textOnlyMessages, stream: false }),
                signal,
              });
            }
          }
        } catch {
          // fall through
        }
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 180)}`);
      const data = (await res.json()) as { message?: { content?: string } };
      return data.message?.content?.trim() || '(empty reply)';
    }

    throw new Error(`Unsupported provider: ${key.provider}`);
  }

  /**
   * Generates a 4x2 sprite sheet (idle, walk, sit, sleep, talk, point, happy, sad)
   * when an OpenAI key is configured; otherwise returns a helpful message so the
   * Look tab gracefully falls back to puppet cut-out animation.
   */
  async generateSpriteSheet(_photoDataUrl: string, stylePrompt?: string): Promise<{ ok: boolean; dataUrl?: string; error?: string }> {
    const openaiKey = this.db.getDecryptedKeys().find((k) => k.provider === 'openai');
    if (!openaiKey) {
      return {
        ok: false,
        error: 'Add an OpenAI key in the Brains tab to generate AI sprite sheets. Meanwhile, your uploaded photo will animate directly as a lively cut-out puppet!',
      };
    }
    const prompt = [
      'Cute 2D desktop pet sprite sheet, transparent-friendly clean flat background, 4 columns by 2 rows (8 equal cells).',
      'Row 1 poses: idle, walk, sit, sleep. Row 2 poses: talk, point, happy, sad.',
      'Consistent character design across all 8 poses, warm storybook illustration style, bold soft outlines.',
      stylePrompt || '',
    ]
      .filter(Boolean)
      .join(' ');
    try {
      const res = await fetch(`${openaiKey.baseUrl}/images/generations`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey.apiKey}`,
        },
        body: JSON.stringify({
          model: 'dall-e-3',
          prompt,
          size: '1792x1024',
          response_format: 'b64_json',
        }),
      });
      if (!res.ok) return { ok: false, error: `Image API error HTTP ${res.status}` };
      const data = (await res.json()) as { data?: Array<{ b64_json?: string }> };
      const b64 = data.data?.[0]?.b64_json;
      if (!b64) return { ok: false, error: 'Image API did not return image data.' };
      this.db.recordCost('openai', 'dall-e-3', 0.08);
      return { ok: true, dataUrl: `data:image/png;base64,${b64}` };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /**
   * Analyzes an uploaded photo using the user's configured Vision API key and constructs
   * an articulated 3D anime / human CharacterRigSpec that walks, waves, points, thinks,
   * talks, and gestures like a living character on screen.
   */
  async morphPhotoToCharacter(input: {
    photoDataUrl: string;
    style: FormStyle;
    nameHint?: string;
    usePhotoFace?: boolean;
    generatePortrait?: boolean;
  }): Promise<{ ok: boolean; form?: CharacterRigSpec; usedAi?: boolean; note?: string; error?: string }> {
    const id = randomUUID();
    const baseName = (input.nameHint || '').trim() || (input.style === '3d-anime' ? 'Nova' : input.style === 'chibi-3d' ? 'Pip' : 'Alex');

    // Sensible default 3D character rig if no vision key is configured yet
    let form: CharacterRigSpec = {
      id,
      name: baseName,
      style: input.style,
      skinColor: '#f8d8c0',
      hairColor: input.style === '3d-anime' ? '#3d4ea8' : '#3a2a24',
      hairStyle: input.style === '3d-anime' ? 'spiky' : 'short',
      eyeColor: input.style === '3d-anime' ? '#38b6ff' : '#4a352a',
      outfitPrimary: input.style === '3d-anime' ? '#2c3e6b' : '#356c69',
      outfitSecondary: '#f6f2eb',
      accentColor: '#ff7f6b',
      shoeColor: '#2d2838',
      accessory: input.style === '3d-anime' ? 'headphones' : 'none',
      gestureProfile: input.style === '3d-anime' ? 'energetic' : 'graceful',
      usePhotoFace: Boolean(input.usePhotoFace),
      photoDataUrl: input.photoDataUrl || null,
      portraitDataUrl: null,
      personalityHint: `A lively ${input.style} character who uses expressive hand gestures, waves, points, and reacts warmly.`,
      createdAt: Date.now(),
    };

    let usedAi = false;
    let note = 'Created instant 3D articulated rig (add an OpenAI, Gemini, or Anthropic key in Brains for AI photo-matching).';

    const visionKeys = this.db
      .getDecryptedKeys()
      .filter((k) => k.provider === 'gemini' || k.provider === 'openai' || k.provider === 'anthropic' || k.provider === 'openrouter');

    if (visionKeys.length > 0 && input.photoDataUrl) {
      const prompt = [
        'Analyze this image and design a 3D animated desktop companion character matching it.',
        `Target style: ${input.style}.`,
        'Return ONLY valid JSON (no markdown fences) with these exact keys:',
        '{',
        '  "name": "short character name",',
        '  "skinColor": "#hex",',
        '  "hairColor": "#hex",',
        '  "hairStyle": "spiky" | "long" | "bob" | "short" | "ponytail" | "twintails" | "none",',
        '  "eyeColor": "#hex",',
        '  "outfitPrimary": "#hex",',
        '  "outfitSecondary": "#hex",',
        '  "accentColor": "#hex",',
        '  "shoeColor": "#hex",',
        '  "accessory": "none" | "glasses" | "cat_ears" | "headphones" | "halo" | "horns" | "ribbon",',
        '  "gestureProfile": "energetic" | "graceful" | "cool" | "shy" | "heroic",',
        '  "personalityHint": "one short sentence describing their vibe and body language"',
        '}',
      ].join('\n');

      try {
        const res = await this.chat({
          userText: prompt,
          tier: 'vision',
          imageDataUrl: input.photoDataUrl,
        });
        const jsonMatch = res.reply.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as Partial<CharacterRigSpec>;
          const hex = (v: unknown, fallback: string) =>
            typeof v === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(v.trim()) ? v.trim() : fallback;
          const validHair: HairStyle[] = ['spiky', 'long', 'bob', 'short', 'ponytail', 'twintails', 'none'];
          const validAcc: AccessoryKind[] = ['none', 'glasses', 'cat_ears', 'headphones', 'halo', 'horns', 'ribbon'];
          const validGesture: GestureProfile[] = ['energetic', 'graceful', 'cool', 'shy', 'heroic'];

          form = {
            ...form,
            name: (input.nameHint || '').trim() || (typeof parsed.name === 'string' && parsed.name.trim()) || form.name,
            skinColor: hex(parsed.skinColor, form.skinColor),
            hairColor: hex(parsed.hairColor, form.hairColor),
            hairStyle: validHair.includes(parsed.hairStyle as HairStyle) ? (parsed.hairStyle as HairStyle) : form.hairStyle,
            eyeColor: hex(parsed.eyeColor, form.eyeColor),
            outfitPrimary: hex(parsed.outfitPrimary, form.outfitPrimary),
            outfitSecondary: hex(parsed.outfitSecondary, form.outfitSecondary),
            accentColor: hex(parsed.accentColor, form.accentColor),
            shoeColor: hex(parsed.shoeColor, form.shoeColor),
            accessory: validAcc.includes(parsed.accessory as AccessoryKind) ? (parsed.accessory as AccessoryKind) : form.accessory,
            gestureProfile: validGesture.includes(parsed.gestureProfile as GestureProfile)
              ? (parsed.gestureProfile as GestureProfile)
              : form.gestureProfile,
            personalityHint:
              typeof parsed.personalityHint === 'string' && parsed.personalityHint.trim()
                ? parsed.personalityHint.trim()
                : form.personalityHint,
          };
          usedAi = true;
          note = `AI matched your photo using ${res.provider} (${res.model}) and built your articulated ${input.style} body!`;
        }
      } catch (err) {
        note = `Could not reach vision model (${err instanceof Error ? err.message : 'error'}), created instant 3D rig using your uploaded photo.`;
      }
    }

    // Optional stylized 3D portrait via OpenAI Images API
    if (input.generatePortrait) {
      const openaiKey = this.db.getDecryptedKeys().find((k) => k.provider === 'openai');
      if (openaiKey) {
        try {
          const genRes = await fetch(`${openaiKey.baseUrl}/images/generations`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${openaiKey.apiKey}`,
            },
            body: JSON.stringify({
              model: 'dall-e-3',
              prompt: `Stylized ${input.style} character portrait bust, clean cel-shaded 3D render, hair color ${form.hairColor}, eye color ${form.eyeColor}, outfit ${form.outfitPrimary}, soft rim lighting, friendly expression, simple warm pastel background.`,
              size: '1024x1024',
              response_format: 'b64_json',
            }),
          });
          if (genRes.ok) {
            const genData = (await genRes.json()) as { data?: Array<{ b64_json?: string }> };
            const b64 = genData.data?.[0]?.b64_json;
            if (b64) {
              form.portraitDataUrl = `data:image/png;base64,${b64}`;
              this.db.recordCost('openai', 'dall-e-3', 0.04);
              note += ' Generated a custom 3D portrait!';
            }
          }
        } catch {
          // Non-fatal; articulated 3D body still works!
        }
      }
    }

    this.db.savePetForm(form);
    return { ok: true, form, usedAi, note };
  }

  /**
   * Sweeps the provider's live model list for the given API key, picks the best
   * fast/cheap, strong/coding, and vision models, and turns Auto Mode on.
   */
  async sweepModelsForKey(provider: ProviderId, apiKey: string, baseUrl: string): Promise<ModelSweepResult> {
    const cleanBase = baseUrl.replace(/\/+$/, '');
    let available: string[] = [];

    try {
      if (provider === 'openai' || provider === 'openrouter') {
        const res = await fetch(`${cleanBase}/models`, {
          headers: { Authorization: `Bearer ${apiKey}` },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { data?: Array<{ id?: string }> };
        available = (data.data || [])
          .map((m) => m.id || '')
          .filter((id) => id && !/embedding|whisper|tts|moderation|dall-e|audio|realtime|-image|imagen/i.test(id));
      } else if (provider === 'gemini') {
        const res = await fetch(`${cleanBase}/models?key=${encodeURIComponent(apiKey)}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as {
          models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
        };
        available = (data.models || [])
          .filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent'))
          .map((m) => (m.name || '').replace(/^models\//, ''))
          .filter((id) => id && !/embedding|imagen|aqa|tts/i.test(id));
      } else if (provider === 'anthropic') {
        const res = await fetch(`${cleanBase}/models`, {
          headers: {
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { data?: Array<{ id?: string }> };
        available = (data.data || []).map((m) => m.id || '').filter(Boolean);
      } else if (provider === 'ollama') {
        const res = await fetch(`${cleanBase}/api/tags`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { models?: Array<{ name?: string }> };
        available = (data.models || []).map((m) => m.name || '').filter(Boolean);
      } else if (provider === 'elevenlabs') {
        const res = await fetch(`${cleanBase}/models`, {
          headers: { 'xi-api-key': apiKey },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as Array<{ model_id?: string }>;
        available = (Array.isArray(data) ? data : []).map((m) => m.model_id || '').filter(Boolean);
        return {
          ok: true,
          provider,
          availableModels: available,
          pickedFast: available[0] || 'eleven_multilingual_v2',
          pickedStrong: available[0] || 'eleven_multilingual_v2',
          pickedVision: '',
        };
      }
    } catch (err) {
      return {
        ok: false,
        provider,
        availableModels: [],
        pickedFast: '',
        pickedStrong: '',
        pickedVision: '',
        error: `Could not sweep models (${err instanceof Error ? err.message : String(err)}). Using smart defaults.`,
      };
    }

    const pickFirst = (patterns: RegExp[]): string => {
      for (const re of patterns) {
        const hit = available.find((m) => re.test(m));
        if (hit) return hit;
      }
      return available[0] || '';
    };

    const pickedFast = pickFirst([
      /nvidia\/nemotron-3.*:free/i,
      /qwen2\.5|llama3\.2|mistral/i,
      /nemotron.*:free|nemotron/i,
      /flash-lite|flash|mini|nano|haiku|small|3b|7b|8b/i,
    ]);
    const pickedStrong = pickFirst([
      /nvidia\/nemotron-3-ultra/i,
      /nvidia\/nemotron.*ultra/i,
      /nemotron.*:free|nemotron/i,
      /qwen2\.5|llama3\.2/i,
    ]);
    const pickedVision = pickFirst([
      /nvidia\/nemotron-3-ultra/i,
      /nemotron.*:free|nemotron/i,
      /llava|vision|vl|pixtral/i,
    ]);

    // Auto-apply to settings so the user doesn't have to configure anything manually!
    const s = this.db.getSettings();
    this.db.updateSettings({
      brains: {
        ...s.brains,
        autoMode: true,
        fastModel: pickedFast || s.brains.fastModel,
        strongModel: pickedStrong || s.brains.strongModel,
        visionModel: pickedVision || s.brains.visionModel,
      },
    });

    return {
      ok: true,
      provider,
      availableModels: available.slice(0, 60),
      pickedFast,
      pickedStrong,
      pickedVision,
    };
  }
}
