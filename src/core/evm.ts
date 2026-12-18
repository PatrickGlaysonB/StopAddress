import { isAddress, getAddress } from 'viem';

export function validateEvmAddress(address: string): { isValid: boolean; isChecksummed: boolean; formatted?: string; warning?: string } {
  const trimmed = address.trim();

  if (!isAddress(trimmed, { strict: false })) {
    return { isValid: false, isChecksummed: false };
  }

  // В viem V2 проверка контрольной суммы встроена в isAddress с strict=true
  const checksummed = isAddress(trimmed, { strict: true });
  let warning: string | undefined = undefined;

  if (!checksummed) {
    warning = 'evm-no-checksum';
  }

  try {
    const formatted = getAddress(trimmed);
    return {
      isValid: true,
      isChecksummed: checksummed,
      formatted,
      warning,
    };
  } catch {
    return { isValid: false, isChecksummed: false };
  }
}
