import { networkInterfaces } from 'node:os';
import QRCode from 'qrcode';
import { WebSocket, WebSocketServer } from 'ws';
import type { PairingInfo } from '../shared/types';
import { decryptEnvelope, encryptEnvelope } from './crypto';
import type { ScreenPetDB } from './db';

export class PhonePairingServer {
  private wss: WebSocketServer | null = null;
  private port = 47821;
  private token: string;
  private client: WebSocket | null = null;
  private connectedDevice: string | null = null;
  private petLocation: 'laptop' | 'phone' = 'laptop';
  private receivedIvs = new Set<string>();

  constructor(
    private db: ScreenPetDB,
    private onEvent: (event: string, ...args: unknown[]) => void
  ) {
    this.token = db.getOrCreatePairingToken();
  }

  start(attemptPort = 47821): void {
    if (this.wss) return;
    if (attemptPort > 47830) return;
    this.port = attemptPort;
    const server = new WebSocketServer({ port: this.port, host: '0.0.0.0', maxPayload: 64 * 1024 });
    this.wss = server;

    server.on('error', (err: NodeJS.ErrnoException) => {
      if (this.wss === server) this.wss = null;
      if (err.code === 'EADDRINUSE') {
        this.start(attemptPort + 1);
      }
    });

    server.on('connection', (ws, request) => {
      // The companion uses a native WebSocket client. Reject browser origins.
      if (request.headers.origin || server.clients.size > 8) {
        ws.close(1008, 'Browser connections and excess clients are not allowed');
        return;
      }
      ws.on('message', (raw) => {
        try {
          const envelope = String(raw);
          const msg = decryptEnvelope<{ type: string; device?: string; text?: string; action?: string; payload?: Record<string, unknown> }>(
            this.token,
            envelope
          );
          const iv = (JSON.parse(envelope) as { iv: string }).iv;
          if (this.receivedIvs.has(iv)) throw new Error('Replayed message');
          this.receivedIvs.add(iv);
          if (this.receivedIvs.size > 4096) this.receivedIvs.delete(this.receivedIvs.values().next().value!);
          if (msg.type === 'hello') {
            this.client = ws;
            this.connectedDevice = msg.device || 'Android Phone';
            this.onEvent('phoneState', { connectedDevice: this.connectedDevice, petLocation: this.petLocation });
            this.sendEncrypted({ type: 'welcome', name: this.db.getSettings().personality.name });
          } else if (msg.type === 'pet_arrived') {
            this.petLocation = 'phone';
            this.onEvent('phoneState', { connectedDevice: this.connectedDevice, petLocation: 'phone' });
          } else if (msg.type === 'send_pet_home') {
            this.petLocation = 'laptop';
            this.onEvent('doorIn');
            this.onEvent('phoneState', { connectedDevice: this.connectedDevice, petLocation: 'laptop' });
          } else if (msg.type === 'laptop_command' && msg.text) {
            this.onEvent('say', `From phone: ${msg.text}`);
          } else if (msg.type === 'notification') {
            this.db.logAction('phone_notification', String(msg.text || 'Phone notification'), 'done');
            this.onEvent('say', `Phone notification: ${msg.text}`);
          }
        } catch {
          ws.close(1008, 'Invalid encrypted envelope');
        }
      });
      ws.on('close', () => {
        if (this.client === ws) {
          this.client = null;
          this.connectedDevice = null;
          this.petLocation = 'laptop';
          this.onEvent('phoneState', { connectedDevice: null, petLocation: 'laptop' });
        }
      });
    });
  }

  stop(): void {
    if (this.wss) {
      this.wss.close();
      this.wss = null;
    }
  }

  private getLanIps(): string[] {
    const preferred: string[] = [];
    const fallback: string[] = [];
    const nets = networkInterfaces();
    for (const name of Object.keys(nets)) {
      const isVirtual = /vethernet|wsl|docker|vmware|virtualbox|loopback|hyper-v/i.test(name);
      for (const info of nets[name] || []) {
        if (info.family === 'IPv4' && !info.internal) {
          if (!isVirtual && /^(192\.168\.|10\.)/.test(info.address)) {
            preferred.push(info.address);
          } else {
            fallback.push(info.address);
          }
        }
      }
    }
    const combined = [...preferred, ...fallback];
    return combined.length > 0 ? combined : ['127.0.0.1'];
  }

  private sendEncrypted(payload: Record<string, unknown>): boolean {
    if (!this.client || this.client.readyState !== WebSocket.OPEN) return false;
    this.client.send(encryptEnvelope(this.token, payload));
    return true;
  }

  async getPairingInfo(): Promise<PairingInfo> {
    const lanIps = this.getLanIps();
    const payload = JSON.stringify({
      v: 1,
      host: lanIps[0],
      port: this.port,
      token: this.token,
      pet: this.db.getSettings().personality.name,
    });
    const qrDataUrl = await QRCode.toDataURL(payload, { width: 220, margin: 2 });
    return {
      port: this.port,
      lanIps,
      token: this.token,
      qrDataUrl,
      connectedDevice: this.connectedDevice,
      petLocation: this.petLocation,
    };
  }

  sendPetToPhone(): { ok: boolean; message: string } {
    this.petLocation = 'phone';
    this.onEvent('doorOut');
    const delivered = this.sendEncrypted({ type: 'pet_enter', settings: this.db.getSettings().personality });
    this.onEvent('phoneState', { connectedDevice: this.connectedDevice, petLocation: 'phone' });
    return {
      ok: true,
      message: delivered
        ? 'Walking through the door to your phone!'
        : 'Door animation played (pair your Android phone to complete the live transfer).',
    };
  }

  recallPetFromPhone(): { ok: boolean; message: string } {
    this.petLocation = 'laptop';
    this.sendEncrypted({ type: 'pet_leave' });
    this.onEvent('doorIn');
    this.onEvent('phoneState', { connectedDevice: this.connectedDevice, petLocation: 'laptop' });
    return { ok: true, message: 'Welcome back through the door!' };
  }

  sendPhoneCommand(cmd: string, payload?: Record<string, unknown>): { ok: boolean; message: string } {
    if (cmd === 'call' || cmd === 'send_message') {
      this.db.logAction(`phone_${cmd}`, `Requested confirmation for phone ${cmd}`, 'pending');
      return { ok: false, message: `Safety rule: confirm before ${cmd.replace('_', ' ')} on your phone.` };
    }
    const ok = this.sendEncrypted({ type: 'command', cmd, payload: payload || {} });
    return {
      ok,
      message: ok ? `Sent "${cmd}" to your phone.` : 'No phone connected yet. Scan the QR code first.',
    };
  }
}
