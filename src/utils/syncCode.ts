import { encode, renderSVG } from 'uqr';
import {
  APP_VERSION,
  BACKUP_FORMAT_ID,
  CURRENT_SCHEMA_VERSION,
} from '../constants/version';
import {
  parseAndMigrateImportBundle,
  type LoadedAppState,
} from '../db/database';
import { generateInitialSchedule } from '../engine/scheduler';
import {
  base64ToBytes,
  bytesToBase64,
  decryptJsonWithPassphrase,
  encryptJsonWithPassphrase,
} from './cryptoBackup';

export const SYNC_PREFIX_FULL = 'RS4F.';
export const SYNC_PREFIX_COMPACT = 'RS4Q.';
export const SYNC_PREFIX_ENCRYPTED = 'RS4E.';

function toUrlSafeBase64(bytes: Uint8Array): string {
  return bytesToBase64(bytes)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromUrlSafeBase64(input: string): Uint8Array<ArrayBuffer> {
  let b64 = input.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4 !== 0) b64 += '=';
  return base64ToBytes(b64);
}

async function compressUtf8(text: string): Promise<Uint8Array<ArrayBuffer>> {
  const raw = new TextEncoder().encode(text);
  if (typeof CompressionStream === 'undefined') {
    const copy = new Uint8Array(new ArrayBuffer(raw.byteLength));
    copy.set(raw);
    return copy;
  }
  const stream = new Blob([raw])
    .stream()
    .pipeThrough(new CompressionStream('gzip'));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

async function decompressUtf8(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  // Gzip magic bytes 0x1f 0x8b
  const isGzip = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (isGzip && typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream('gzip'));
    const buffer = await new Response(stream).arrayBuffer();
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export async function encodeSyncCode(
  state: LoadedAppState,
  options?: { compact?: boolean; passphrase?: string },
): Promise<string> {
  const compact = options?.compact === true;
  const payload = {
    format: BACKUP_FORMAT_ID,
    appVersion: APP_VERSION,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    classes: state.classes,
    tasks: state.tasks,
    occurrences: compact ? [] : state.occurrences,
    settings: state.settings,
  };

  if (options?.passphrase && options.passphrase.trim().length > 0) {
    const envelope = await encryptJsonWithPassphrase(payload, options.passphrase.trim());
    const compressed = await compressUtf8(JSON.stringify(envelope));
    return `${SYNC_PREFIX_ENCRYPTED}${toUrlSafeBase64(compressed)}`;
  }

  const compressed = await compressUtf8(JSON.stringify(payload));
  const prefix = compact ? SYNC_PREFIX_COMPACT : SYNC_PREFIX_FULL;
  return `${prefix}${toUrlSafeBase64(compressed)}`;
}

export async function decodeSyncCode(
  code: string,
  passphrase?: string,
): Promise<{ state: LoadedAppState; isCompact: boolean; isEncrypted: boolean }> {
  const trimmed = code.trim();
  if (!trimmed) throw new Error('Paste a sync code to import.');

  let prefix: string;
  let encoded: string;
  if (trimmed.startsWith(SYNC_PREFIX_ENCRYPTED)) {
    prefix = SYNC_PREFIX_ENCRYPTED;
    encoded = trimmed.slice(SYNC_PREFIX_ENCRYPTED.length);
  } else if (trimmed.startsWith(SYNC_PREFIX_COMPACT)) {
    prefix = SYNC_PREFIX_COMPACT;
    encoded = trimmed.slice(SYNC_PREFIX_COMPACT.length);
  } else if (trimmed.startsWith(SYNC_PREFIX_FULL)) {
    prefix = SYNC_PREFIX_FULL;
    encoded = trimmed.slice(SYNC_PREFIX_FULL.length);
  } else {
    throw new Error('Unrecognized sync code format (expected RS4F., RS4Q., or RS4E.).');
  }

  const bytes = fromUrlSafeBase64(encoded);
  const text = await decompressUtf8(bytes);
  const parsedJson: unknown = JSON.parse(text);

  const isEncrypted = prefix === SYNC_PREFIX_ENCRYPTED;
  const rawBundle = isEncrypted
    ? await decryptJsonWithPassphrase(parsedJson, passphrase?.trim() ?? '')
    : parsedJson;

  const { state } = parseAndMigrateImportBundle(rawBundle);
  const isCompact = prefix === SYNC_PREFIX_COMPACT;

  if (isCompact && state.occurrences.length === 0 && state.tasks.length > 0) {
    const generated = generateInitialSchedule(state.tasks, state.settings).occurrences;
    return {
      state: { ...state, occurrences: generated },
      isCompact: true,
      isEncrypted,
    };
  }

  return { state, isCompact, isEncrypted };
}

/**
 * Encodes a QR matrix via `uqr` for declarative React `<svg>` rendering,
 * returning null if payload exceeds safe QR capacity.
 */
export function encodeQrMatrix(
  data: string,
): { size: number; data: boolean[][] } | null {
  if (!data || data.length > 1800) return null;
  try {
    const qr = encode(data, { border: 2, ecc: 'L' });
    return { size: qr.size, data: qr.data };
  } catch {
    return null;
  }
}

/**
 * Renders a scannable SVG QR code via `uqr`, returning null if payload exceeds safe QR capacity.
 */
export function renderQrCodeSvg(data: string): string | null {
  if (!data || data.length > 1800) return null;
  try {
    return renderSVG(data, {
      border: 2,
      ecc: 'L',
      pixelSize: 4,
      whiteColor: '#FFFFFF',
      blackColor: '#0F172A',
    });
  } catch {
    return null;
  }
}
