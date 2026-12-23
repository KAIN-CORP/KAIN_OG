import { shell } from 'electron';
import { exec } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Routine } from '../shared/types';
import type { ScreenPetDB } from './db';
import { isRiskyTerminalCommand } from './safety';

export interface UndoPayload {
  type: 'file_restore' | 'reminder_cancel';
  path?: string;
  previousContent?: string;
  hadFile?: boolean;
}

export class LocalActions {
  private timers = new Map<string, NodeJS.Timeout>();

  constructor(
    private db: ScreenPetDB,
    private onNotify: (event: string, ...args: unknown[]) => void
  ) {}

  stopAll(): void {
    for (const [, timer] of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.db.logAction('stop', 'Stopped all active timers/tasks.', 'done');
  }

  async openAppOrUrl(target: string): Promise<{ ok: boolean; message: string }> {
    const clean = target.trim();
    if (!clean) return { ok: false, message: 'No target provided.' };
    if (/^https?:\/\//i.test(clean)) {
      await shell.openExternal(clean);
      this.db.logAction('open_url', `Opened ${clean}`, 'done');
      return { ok: true, message: `Opened ${clean}` };
    }
    const err = await shell.openPath(clean);
    if (err) {
      // Try launching via Windows start command for app names like "notepad" or "calc"
      if (this.db.getSettings().permissions.terminal) {
        await this.runTerminal(`Start-Process "${clean.replace(/"/g, '')}"`);
        return { ok: true, message: `Launched ${clean}` };
      }
      return { ok: false, message: err };
    }
    this.db.logAction('open_app', `Opened ${clean}`, 'done');
    return { ok: true, message: `Opened ${clean}` };
  }

  writeFileWithUndo(filePath: string, content: string): { ok: boolean; message: string } {
    if (!this.db.getSettings().permissions.files) {
      this.db.logAction('file_write', `Blocked write to ${filePath} (Files permission off)`, 'blocked');
      return { ok: false, message: 'Turn on the Files switch in Permissions first.' };
    }
    const abs = resolve(filePath);
    const hadFile = existsSync(abs);
    const previousContent = hadFile ? readFileSync(abs, 'utf8') : undefined;
    writeFileSync(abs, content, 'utf8');
    const undo: UndoPayload = { type: 'file_restore', path: abs, previousContent, hadFile };
    this.db.logAction('file_write', `Wrote ${abs}`, 'done', undo);
    return { ok: true, message: `Saved ${abs}` };
  }

  async runTerminal(command: string, forceApproved = false): Promise<{ ok: boolean; stdout: string; stderr: string; needsConfirm?: boolean }> {
    if (!this.db.getSettings().permissions.terminal) {
      this.db.logAction('terminal', `Blocked: ${command}`, 'blocked');
      return { ok: false, stdout: '', stderr: 'Turn on the Terminal switch in Permissions first.' };
    }
    if (!forceApproved && isRiskyTerminalCommand(command)) {
      this.db.logAction('terminal', `Paused risky command: ${command}`, 'pending');
      return { ok: false, stdout: '', stderr: 'This command looks risky and needs your confirmation.', needsConfirm: true };
    }
    return new Promise((resolvePromise) => {
      exec(
        command,
        { shell: 'powershell.exe', timeout: 25000, maxBuffer: 1024 * 512 },
        (error, stdout, stderr) => {
          this.db.logAction('terminal', command.slice(0, 120), error ? 'failed' : 'done');
          resolvePromise({
            ok: !error,
            stdout: String(stdout || '').trim(),
            stderr: String(stderr || (error ? error.message : '')).trim(),
          });
        }
      );
    });
  }

  setReminder(minutes: number, message: string): { ok: boolean; message: string } {
    const ms = Math.max(1000, minutes * 60_000);
    const id = `rem_${Date.now()}`;
    const timer = setTimeout(() => {
      this.timers.delete(id);
      this.onNotify('say', `Reminder: ${message}`);
    }, ms);
    this.timers.set(id, timer);
    this.db.logAction('reminder', `In ${minutes}m: ${message}`, 'done', { type: 'reminder_cancel', path: id });
    return { ok: true, message: `Reminder set for ${minutes} min: "${message}"` };
  }

  async undoAction(id: string): Promise<{ ok: boolean; message: string }> {
    const row = this.db.getActionRaw(id);
    if (!row) return { ok: false, message: 'Action not found.' };
    if (row.status !== 'done' || !row.undo_payload) {
      return { ok: false, message: 'This action cannot be undone.' };
    }
    try {
      const payload = JSON.parse(row.undo_payload) as UndoPayload;
      if (payload.type === 'file_restore' && payload.path) {
        if (payload.hadFile && payload.previousContent !== undefined) {
          writeFileSync(payload.path, payload.previousContent, 'utf8');
        }
        this.db.markActionStatus(id, 'undone');
        return { ok: true, message: `Restored ${payload.path}` };
      }
      if (payload.type === 'reminder_cancel' && payload.path) {
        const t = this.timers.get(payload.path);
        if (t) {
          clearTimeout(t);
          this.timers.delete(payload.path);
        }
        this.db.markActionStatus(id, 'undone');
        return { ok: true, message: 'Reminder cancelled.' };
      }
      return { ok: false, message: 'Unsupported undo type.' };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : String(err) };
    }
  }

  async runRoutine(routine: Routine): Promise<{ ok: boolean; message: string }> {
    const results: string[] = [];
    for (const step of routine.steps) {
      if (step.type === 'mode') {
        this.onNotify('mode', step.value);
        results.push(`Mode → ${step.value}`);
      } else if (step.type === 'speak') {
        this.onNotify('say', step.value);
        results.push(`Said "${step.value}"`);
      } else if (step.type === 'open_url' || step.type === 'open_app') {
        const r = await this.openAppOrUrl(step.value);
        results.push(r.message);
      } else if (step.type === 'terminal') {
        const r = await this.runTerminal(step.value);
        results.push(r.ok ? `Ran: ${step.value}` : `Skipped: ${r.stderr}`);
      } else if (step.type === 'reminder') {
        const r = this.setReminder(15, step.value);
        results.push(r.message);
      }
    }
    this.db.logAction('routine', `Ran routine "${routine.name}"`, 'done');
    return { ok: true, message: results.join(' • ') || `Ran ${routine.name}` };
  }
}
