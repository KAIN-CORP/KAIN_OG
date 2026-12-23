import { desktopCapturer, screen } from 'electron';
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import type { ActiveWindowInfo, TypingSuggestion } from '../shared/types';
import type { ScreenPetDB } from './db';
import { isBlockedWindow } from './safety';

const COMMON_TYPOS: Array<[RegExp, string, string]> = [
  [/\bteh\b/i, 'the', 'Common letter swap typo'],
  [/\brecieve\b/i, 'receive', '"i" before "e" except after "c"'],
  [/\bseperate\b/i, 'separate', 'Spelled with "a" in the middle'],
  [/\bdefinately\b/i, 'definitely', 'Spelled with "i", not "a"'],
  [/\boccured\b/i, 'occurred', 'Double "r"'],
  [/\buntill\b/i, 'until', 'Only one "l"'],
  [/\bbecuse\b/i, 'because', 'Missing "a"'],
  [/\badn\b/i, 'and', 'Swapped letters'],
  [/\btaht\b/i, 'that', 'Swapped letters'],
  [/\bwaht\b/i, 'what', 'Swapped letters'],
  [/\byoru\b/i, 'your', 'Swapped letters'],
  [/\bdont\b/i, "don't", 'Missing apostrophe'],
  [/\bcant\b/i, "can't", 'Missing apostrophe'],
  [/\bwont\b/i, "won't", 'Missing apostrophe'],
];

const GRAMMAR_CHECKS: Array<[RegExp, string, string]> = [
  [/\bi\s+am\s+agree\b/i, 'I agree', 'Drop "am" before "agree"'],
  [/\bmore\s+better\b/i, 'better', 'Avoid double comparative'],
  [/\bdidnt\s+went\b/i, "didn't go", 'Use base verb after "didn\'t"'],
  [/\bshould\s+of\b/i, 'should have', 'Use "should have", not "should of"'],
  [/\bcould\s+of\b/i, 'could have', 'Use "could have", not "could of"'],
];

const CODE_CHECKS: Array<[RegExp, string, string]> = [
  [/\bconsol\.log\b/, 'console.log', 'Missing "e" in console'],
  [/\bfuntion\b/, 'function', 'Spelling typo in keyword "function"'],
  [/\bretrun\b/, 'return', 'Swapped letters in "return"'],
  [/\bdocumnet\b/, 'document', 'Swapped letters in "document"'],
  [/\bdef\s+\w+\([^)]*\)\s*$/m, ':', 'Python function definitions need a trailing ":"'],
];

export class ScreenWatcher {
  private lastHash = '';
  private timer: NodeJS.Timeout | null = null;
  private psScriptPath: string;
  private lastActive: ActiveWindowInfo | null = null;

  constructor(
    private db: ScreenPetDB,
    mainDir: string,
    private onUpdate: (event: string, ...args: unknown[]) => void
  ) {
    // When bundled into dist/main.js, copy/locate windows.ps1 beside it or in src/main
    this.psScriptPath = join(mainDir.replace('app.asar','app.asar.unpacked'), 'windows.ps1');
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, 3500);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  getLastActiveWindow(): ActiveWindowInfo | null {
    return this.lastActive;
  }

  private async tick(): Promise<void> {
    if(!this.db.getSettings().permissions.screen||this.db.getSettings().permissions.watchingPaused)return
    const win = await this.queryActiveWindow();
    this.lastActive = win;
    const settings = this.db.getSettings();
    const watching = settings.permissions.screen && !settings.permissions.watchingPaused && !(win?.isBlocked ?? false);
    this.onUpdate('watchState', {
      watching,
      paused: settings.permissions.watchingPaused,
      blocked: win?.isBlocked ?? false,
      fullscreen: win?.isFullscreen ?? false,
      activeWindow: win,
    });
  }

  async queryActiveWindow(): Promise<ActiveWindowInfo | null> {
    if (process.platform !== 'win32') return null;
    const settings = this.db.getSettings();
    return new Promise((resolve) => {
      execFile(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', this.psScriptPath, '-Action', 'active'],
        { timeout: 3000 },
        (err, stdout) => {
          if (err || !stdout) return resolve(null);
          try {
            const raw = JSON.parse(stdout.trim()) as {
              title: string;
              processName: string;
              x: number;
              y: number;
              width: number;
              height: number;
            };
            const d = screen.getPrimaryDisplay().bounds;
            const isFullscreen =
              raw.width >= d.width - 4 && raw.height >= d.height - 4 && raw.x <= 2 && raw.y <= 2;
            const isBlocked = isBlockedWindow(raw.title || '', raw.processName || '', settings.permissions.blocklist);
            resolve({
              title: raw.title || '',
              processName: raw.processName || '',
              x: raw.x || 0,
              y: raw.y || 0,
              width: raw.width || 0,
              height: raw.height || 0,
              isFullscreen,
              isBlocked,
            });
          } catch {
            resolve(null);
          }
        }
      );
    });
  }

  /**
   * Captures the primary screen ONLY when permitted, unpaused, and not on a blocked window.
   * Returns null if nothing changed since last capture.
   */
  async captureIfChanged(force = false): Promise<string | null> {
    const settings = this.db.getSettings();
    if (!settings.permissions.screen || settings.permissions.watchingPaused) return null;
    const win = await this.queryActiveWindow();
    if (!win||win.isBlocked) return null;

    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 1024, height: 576 },
    });
    const src = sources[0];
    if (!src) return null;
    const png = src.thumbnail.toPNG();
    const hash = createHash('sha1').update(png).digest('hex');
    if (!force && hash === this.lastHash) return null;
    this.lastHash = hash;
    return `data:image/png;base64,${png.toString('base64')}`;
  }

  /**
   * Captures a lightweight miniature JPEG frame to mirror the user's real screen
   * onto the 3D room's monitor. Strictly respects Screen permission, pause, and blocklist.
   */
  async captureMiniMirror(): Promise<string | null> {
    const settings = this.db.getSettings();
    if (!settings.permissions.screen || settings.permissions.watchingPaused) return null;
    if (!this.lastActive||this.lastActive.isBlocked) return null;
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width: 960, height: 540 },
      });
      const src = sources[0];
      if (!src) return null;
      const jpg = src.thumbnail.toJPEG(92);
      return `data:image/jpeg;base64,${jpg.toString('base64')}`;
    } catch {
      return null;
    }
  }

  async replaceTextWithKeys(backspaces: number, text: string): Promise<{ ok: boolean; message: string }> {
    if (!this.db.getSettings().permissions.keyboard) {
      return { ok: false, message: 'Turn on the Keyboard control switch in Permissions first.' };
    }
    if (process.platform !== 'win32') return { ok: false, message: 'Windows only.' };
    return new Promise((resolve) => {
      execFile(
        'powershell.exe',
        [
          '-NoProfile',
          '-ExecutionPolicy',
          'Bypass',
          '-File',
          this.psScriptPath,
          '-Action',
          'replace',
          '-Backspaces',
          String(backspaces),
          '-Text',
          text,
        ],
        { timeout: 4000 },
        (err) => {
          if (err) resolve({ ok: false, message: err.message });
          else resolve({ ok: true, message: `Replaced with "${text}"` });
        }
      );
    });
  }

  /**
   * Fast local typing checker covering spelling, grammar, simple math, and code typos.
   * Respects correction level: off | gentle | strict.
   */
  checkDraftText(text: string, cursorX = 500, cursorY = 300): TypingSuggestion | null {
    const level = this.db.getSettings().permissions.correctionLevel;
    if (level === 'off' || !text.trim()) return null;

    for (const [re, replacement, explanation] of COMMON_TYPOS) {
      const m = text.match(re);
      if (m) {
        return {
          id: randomUUID(),
          kind: 'spelling',
          original: m[0],
          suggestion: replacement,
          explanation,
          cursorX,
          cursorY,
        };
      }
    }

    for (const [re, replacement, explanation] of CODE_CHECKS) {
      const m = text.match(re);
      if (m) {
        return {
          id: randomUUID(),
          kind: 'code',
          original: m[0],
          suggestion: replacement === ':' ? `${m[0]}:` : replacement,
          explanation,
          cursorX,
          cursorY,
        };
      }
    }

    // Simple math check: e.g., "2 + 2 = 5"
    const mathMatch = text.match(/\b(\d+)\s*([+\-*])\s*(\d+)\s*=\s*(\d+)\b/);
    if (mathMatch) {
      const a = Number(mathMatch[1]);
      const op = mathMatch[2];
      const b = Number(mathMatch[3]);
      const given = Number(mathMatch[4]);
      const expected = op === '+' ? a + b : op === '-' ? a - b : a * b;
      if (given !== expected) {
        return {
          id: randomUUID(),
          kind: 'math',
          original: String(given),
          suggestion: String(expected),
          explanation: `${a} ${op} ${b} equals ${expected}, not ${given}.`,
          cursorX,
          cursorY,
        };
      }
    }

    if (level === 'strict') {
      for (const [re, replacement, explanation] of GRAMMAR_CHECKS) {
        const m = text.match(re);
        if (m) {
          return {
            id: randomUUID(),
            kind: 'grammar',
            original: m[0],
            suggestion: replacement,
            explanation,
            cursorX,
            cursorY,
          };
        }
      }
    }

    return null;
  }
}
