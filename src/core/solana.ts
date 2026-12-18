import { base58 } from '@scure/base';

export function validateSolanaAddress(address: string): { isValid: boolean; warning?: string } {
  const trimmed = address.trim();

  if (trimmed.length < 32 || trimmed.length > 44) {
    return { isValid: false };
  }

  try {
    const bytes = base58.decode(trimmed);
    // Solana public key is 32 bytes
    if (bytes.length !== 32) {
      return { isValid: false };
    }
    return {
      isValid: true,
      warning: 'solana-no-checksum',
    };
  } catch {
    return { isValid: false };
  }
}
