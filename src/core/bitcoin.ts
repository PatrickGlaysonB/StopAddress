import { base58check, bech32, bech32m } from '@scure/base';
import { sha256 } from '@noble/hashes/sha256';

const b58check = base58check(sha256); // @scure/base internaly doubles this

export function validateBitcoinAddress(address: string): { isValid: boolean; subtype?: string; warning?: string } {
  const trimmed = address.trim();

  // 1. Check Bech32 / Bech32m (bc1...)
  if (trimmed.toLowerCase().startsWith('bc1')) {
    try {
      // Try both standard and bech32m
      const decoded = trimmed.toLowerCase().startsWith('bc1p')
        ? bech32m.decode(trimmed as `${string}1${string}`, 103)
        : bech32.decode(trimmed as `${string}1${string}`, 103);

      if (decoded.prefix !== 'bc') {
        return { isValid: false };
      }
      const subtype = decoded.words[0] === 0 ? 'Bech32 (SegWit)' : 'Bech32m (Taproot)';
      return { isValid: true, subtype };
    } catch {
      return { isValid: false };
    }
  }

  // 2. Check Legacy (1...) or P2SH (3...) via Base58Check
  if (trimmed.startsWith('1') || trimmed.startsWith('3')) {
    try {
      const decoded = b58check.decode(trimmed);
      if (decoded.length !== 21) {
        return { isValid: false };
      }
      const prefix = decoded[0];
      let subtype = 'Legacy (P2PKH)';
      if (prefix === 5) {
        subtype = 'Script (P2SH)';
      } else if (prefix !== 0) {
        return { isValid: false };
      }
      return { isValid: true, subtype };
    } catch {
      return { isValid: false };
    }
  }

  return { isValid: false };
}
