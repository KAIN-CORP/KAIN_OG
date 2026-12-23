import { safeStorage } from 'electron';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/**
 * Encrypts a secret using the OS credential store (Windows DPAPI via Electron safeStorage).
 * Refuses to store new secrets when the OS credential store is unavailable.
 */
export function encryptSecret(plain: string): string {
  if (!plain) return '';
  if (safeStorage.isEncryptionAvailable()) {
    return 'dpapi:' + safeStorage.encryptString(plain).toString('base64');
  }
  throw new Error('The operating system credential store is unavailable.');
}

export function decryptSecret(stored: string): string {
  if (!stored) return '';
  if (stored.startsWith('dpapi:')) {
    const buf = Buffer.from(stored.slice(6), 'base64');
    return safeStorage.decryptString(buf);
  }
  if (stored.startsWith('plain:')) {
    return Buffer.from(stored.slice(6), 'base64').toString('utf8');
  }
  return '';
}

export function maskSecret(plain: string): string {
  if (!plain) return '';
  if (plain.length <= 8) return '••••' + plain.slice(-2);
  return plain.slice(0, 4) + '••••' + plain.slice(-4);
}

// --- AES-256-GCM symmetric encryption for laptop <-> Android phone pairing ---

export function generatePairingToken(): string {
  return randomBytes(24).toString('base64url');
}

function deriveKey(token: string): Buffer {
  return createHash('sha256').update(token, 'utf8').digest();
}

export function encryptEnvelope(token: string, payload: unknown): string {
  const key = deriveKey(token);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify({
    v: 1,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
  });
}

export function decryptEnvelope<T = Record<string, unknown>>(token: string, raw: string): T {
  const parsed = JSON.parse(raw) as { v: number; iv: string; tag: string; data: string };
  if (parsed.v !== 1 || typeof parsed.iv !== 'string' || typeof parsed.tag !== 'string' ||
      typeof parsed.data !== 'string' || Buffer.from(parsed.iv, 'base64').length !== 12 ||
      Buffer.from(parsed.tag, 'base64').length !== 16) {
    throw new Error('Invalid encrypted envelope.');
  }
  const key = deriveKey(token);
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(parsed.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(parsed.tag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(parsed.data, 'base64')),
    decipher.final(),
  ]);
  return JSON.parse(decrypted.toString('utf8')) as T;
}
