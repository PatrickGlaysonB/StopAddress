import { base58check } from '@scure/base';
import { sha256 } from '@noble/hashes/sha256';

const b58check = base58check(sha256);

export function validateTronAddress(address: string): { isValid: boolean; warning?: string } {
  const trimmed = address.trim();

  if (!trimmed.startsWith('T') || trimmed.length !== 34) {
    return { isValid: false };
  }

  try {
    const decoded = b58check.decode(trimmed);
    // Tron address payload is 21 bytes: prefix 0x41 + 20 bytes address
    if (decoded.length !== 21 || decoded[0] !== 0x41) {
      return { isValid: false };
    }
    return { isValid: true };
  } catch {
    return { isValid: false };
  }
}
