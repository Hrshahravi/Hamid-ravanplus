/**
 * Passphrase-based sealing for sensitive local data (mood history, journal
 * entries). AES-GCM detects tampering, and the key is derived with PBKDF2 from a
 * passphrase the user chooses, so the key is never stored beside the data.
 *
 * Nothing here touches the network or writes to disk; callers decide where the
 * sealed envelope lives.
 */
export const SEALED_VERSION = 1;
const PBKDF2_ITERATIONS = 210_000;
const KEY_LENGTH = 256;
const SALT_BYTES = 16;
const IV_BYTES = 12;

export interface SealedPayload {
  v: number;
  salt: string;
  iv: string;
  data: string;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const toBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
};

const fromBase64 = (value: string): Uint8Array<ArrayBuffer> => {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

/*
 * `salt` is typed as a plain BufferSource rather than Uint8Array: Web Crypto
 * wants an ArrayBuffer-backed view, and a bare Uint8Array is generic over any
 * buffer, which the DOM types refuse. These bytes are always freshly allocated.
 */
async function deriveKey(passphrase: string, salt: BufferSource): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: KEY_LENGTH },
    false,
    ['encrypt', 'decrypt'],
  );
}

export function isSealedPayload(value: unknown): value is SealedPayload {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<SealedPayload>;
  return (
    candidate.v === SEALED_VERSION &&
    typeof candidate.salt === 'string' &&
    typeof candidate.iv === 'string' &&
    typeof candidate.data === 'string'
  );
}

/** Encrypts any JSON value with a fresh salt and IV. */
export async function sealJson(passphrase: string, value: unknown): Promise<SealedPayload> {
  if (!passphrase) throw new Error('A passphrase is required to seal data.');
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveKey(passphrase, salt);
  const plain = encoder.encode(JSON.stringify(value));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
  return {
    v: SEALED_VERSION,
    salt: toBase64(salt),
    iv: toBase64(iv),
    data: toBase64(new Uint8Array(cipher)),
  };
}

/**
 * Decrypts a sealed envelope. A wrong passphrase or any modified byte makes
 * AES-GCM reject, so nothing is returned silently.
 */
export async function openJson<T>(passphrase: string, sealed: SealedPayload): Promise<T> {
  if (!isSealedPayload(sealed)) throw new Error('This is not a sealed payload.');
  if (!passphrase) throw new Error('A passphrase is required to open sealed data.');
  const key = await deriveKey(passphrase, fromBase64(sealed.salt));
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(sealed.iv) },
    key,
    fromBase64(sealed.data),
  );
  return JSON.parse(decoder.decode(plain)) as T;
}
