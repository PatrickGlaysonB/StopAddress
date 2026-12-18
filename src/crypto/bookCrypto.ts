/**
 * Шифрование книги: Web Crypto (PBKDF2 + AES-256-GCM). Никаких сторонних криптобиблиотек.
 * Файл экспорта: { v: 1, kdf: 'pbkdf2-sha256', iter, salt: b64, iv: b64, data: b64 }
 */

export interface EncryptedBook {
  v: 1;
  kdf: 'pbkdf2-sha256';
  iter: number;
  salt: string;
  iv: string;
  data: string;
}

const ITERATIONS = 200_000;
const enc = new TextEncoder();
const dec = new TextDecoder();

function b64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
  return btoa(out);
}

function unb64(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptBook(bookJson: string, password: string): Promise<EncryptedBook> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    enc.encode(bookJson)
  );
  return {
    v: 1,
    kdf: 'pbkdf2-sha256',
    iter: ITERATIONS,
    salt: b64(salt.buffer),
    iv: b64(iv.buffer),
    data: b64(ct),
  };
}

export async function decryptBook(payload: EncryptedBook, password: string): Promise<string> {
  const key = await deriveKey(password, unb64(payload.salt));
  const pt = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: unb64(payload.iv) },
    key,
    unb64(payload.data)
  );
  return dec.decode(pt);
}
