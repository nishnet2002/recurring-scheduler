import { graphemeLength } from './textSafety';

const ENCRYPTED_FORMAT_ID = 'recurring-scheduler-encrypted-backup';
const PBKDF2_ITERATIONS = 200_000;

export interface EncryptedBackupEnvelope {
  format: typeof ENCRYPTED_FORMAT_ID;
  version: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  cipher: 'AES-GCM-256';
  salt: string;
  iv: string;
  ciphertext: string;
}

export function isCryptoAvailable(): boolean {
  return typeof globalThis !== 'undefined' && Boolean(globalThis.crypto?.subtle);
}

export function isEncryptedBackupEnvelope(
  value: unknown,
): value is EncryptedBackupEnvelope {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  return (
    obj.format === ENCRYPTED_FORMAT_ID &&
    obj.version === 1 &&
    typeof obj.salt === 'string' &&
    typeof obj.iv === 'string' &&
    typeof obj.ciphertext === 'string'
  );
}

export function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
  usage: KeyUsage[],
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    usage,
  );
}

export async function encryptJsonWithPassphrase(
  payload: unknown,
  passphrase: string,
): Promise<EncryptedBackupEnvelope> {
  if (!isCryptoAvailable()) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  if (!passphrase || graphemeLength(passphrase) < 4) {
    throw new Error('Passphrase must be at least 4 characters long.');
  }

  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERATIONS, ['encrypt']);
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const encryptedBuf = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plaintext,
  );

  return {
    format: ENCRYPTED_FORMAT_ID,
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    cipher: 'AES-GCM-256',
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
  };
}

export async function decryptJsonWithPassphrase<T = unknown>(
  envelope: unknown,
  passphrase: string,
): Promise<T> {
  if (!isCryptoAvailable()) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  if (!isEncryptedBackupEnvelope(envelope)) {
    throw new Error('Invalid encrypted backup envelope.');
  }
  if (!passphrase) {
    throw new Error('Enter your passphrase to decrypt this backup.');
  }

  try {
    const salt = base64ToBytes(envelope.salt);
    const iv = base64ToBytes(envelope.iv);
    const ciphertext = base64ToBytes(envelope.ciphertext);
    const iterations =
      typeof envelope.iterations === 'number' && envelope.iterations >= 10_000
        ? envelope.iterations
        : PBKDF2_ITERATIONS;

    const key = await deriveAesKey(passphrase, salt, iterations, ['decrypt']);
    const decryptedBuf = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      ciphertext,
    );
    const text = new TextDecoder('utf-8', { fatal: true }).decode(decryptedBuf);
    return JSON.parse(text) as T;
  } catch (err) {
    throw new Error('Incorrect passphrase or corrupted encrypted backup.', {
      cause: err,
    });
  }
}
