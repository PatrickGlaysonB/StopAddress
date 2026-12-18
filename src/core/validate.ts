import { validateBitcoinAddress } from './bitcoin';
import { validateEvmAddress } from './evm';
import { validateTronAddress } from './tron';
import { validateSolanaAddress } from './solana';
import { isSimilarAddress, getAddressDiff, AddressDiffPart } from './similarity';

export type CryptoNetwork = 'bitcoin' | 'ethereum' | 'tron' | 'solana' | 'auto';

export type CheckStatus = 'exact' | 'similar' | 'new' | 'invalid';

export interface SavedAddressItem {
  id: string;
  address: string;
  network: CryptoNetwork;
  label: string;
  /** Подтверждён получателем — пользователь вручную поставил галочку */
  confirmed?: boolean;
  /** Дата подтверждения получателем (timestamp) */
  confirmedAt?: number;
}

export interface CheckResult {
  status: CheckStatus;
  detectedNetwork?: CryptoNetwork;
  isValid: boolean;
  warning?: string;
  matchedItem?: SavedAddressItem;
  diffParts?: AddressDiffPart[];
  /** Подсветка различий в сохранённом адресе (второй ряд карточки) */
  savedDiffParts?: AddressDiffPart[];
  formattedAddress?: string;
}

/**
 * Проверяет адрес и возвращает результат проверки формата/сети.
 * Возвращает { isValid, network, warning, formattedAddress }.
 */
export function detectNetworkAndValidate(input: string): {
  isValid: boolean;
  network: CryptoNetwork;
  warning?: string;
  formattedAddress?: string;
} {
  const trimmed = input.trim();
  if (!trimmed) {
    return { isValid: false, network: 'auto' };
  }

  // 1. Проверяем Ethereum (EIP-55 checksum)
  if ((trimmed.startsWith('0x') && trimmed.length === 42) ||
      (trimmed.length === 42 && /^0x?[0-9a-fA-F]{40}$/.test(trimmed))) {
    const res = validateEvmAddress(trimmed);
    if (res.isValid) {
      return {
        isValid: true,
        network: 'ethereum',
        warning: res.warning,
        formattedAddress: res.formatted,
      };
    }
  }

  // 2. Проверяем Bitcoin (Base58Check: 1..., 3..., bc1...)
  if (trimmed.startsWith('1') || trimmed.startsWith('3') || trimmed.toLowerCase().startsWith('bc1')) {
    const res = validateBitcoinAddress(trimmed);
    if (res.isValid) {
      return {
        isValid: true,
        network: 'bitcoin',
        warning: res.warning,
        formattedAddress: trimmed,
      };
    }
  }

  // 3. Проверяем Tron (T..., 34 chars)
  if (trimmed.startsWith('T') && trimmed.length === 34) {
    const res = validateTronAddress(trimmed);
    if (res.isValid) {
      return {
        isValid: true,
        network: 'tron',
        warning: res.warning,
        formattedAddress: trimmed,
      };
    }
  }

  // 4. Проверяем Solana (Base58, 32-44 chars, но не начинается с 0x/1/3/bc1)
  // Валидные Tron-адреса (T..., 34) уже обработаны выше; они не декодируются в 32 байта,
  // поэтому ложное срабатывание исключено.
  if (trimmed.length >= 32 && trimmed.length <= 44 &&
      !trimmed.startsWith('0x') && !trimmed.startsWith('1') && !trimmed.startsWith('3') &&
      !trimmed.toLowerCase().startsWith('bc1')) {
    const res = validateSolanaAddress(trimmed);
    if (res.isValid) {
      return {
        isValid: true,
        network: 'solana',
        warning: res.warning,
        formattedAddress: trimmed,
      };
    }
  }

  return { isValid: false, network: 'auto' };
}

/**
 * Полная проверка: валидация + сравнение с адресной книгой.
 */
export function validateAndCheckAddress(
  input: string,
  savedAddresses: SavedAddressItem[],
  forcedNetwork: CryptoNetwork = 'auto'
): CheckResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { status: 'invalid', isValid: false };
  }

  // 1. Определяем сеть и валидность
  const detected = detectNetworkAndValidate(trimmed);
  const { isValid, network, warning, formattedAddress } = detected;

  if (!isValid) {
    return {
      status: 'invalid',
      isValid: false,
      detectedNetwork: network !== 'auto' ? network : undefined,
    };
  }

  // 2. Проверяем точный совпадение (Green 🟢) — только при полном совпадении
  const exactMatch = savedAddresses.find((item) => {
    if (network !== 'auto' && item.network !== network && item.network !== 'auto') {
      return false;
    }
    if (network === 'ethereum') {
      // EVM: адрес — 40 hex-байт, регистр не меняет адрес
      return item.address.toLowerCase() === trimmed.toLowerCase();
    }
    // Для остальных сетей (Base58, Bech32, Tron) регистр значим — только полное совпадение
    return item.address === trimmed;
  });

  if (exactMatch) {
    return {
      status: 'exact',
      detectedNetwork: network,
      isValid: true,
      warning,
      matchedItem: exactMatch,
      formattedAddress,
    };
  }

  // 3. Проверяем похожий адрес (Red 🔴)
  for (const item of savedAddresses) {
    if (network !== 'auto' && item.network !== network && item.network !== 'auto') {
      continue;
    }
    if (isSimilarAddress(trimmed, item.address)) {
      const diffParts = getAddressDiff(trimmed, item.address);
      return {
        status: 'similar',
        detectedNetwork: network,
        isValid: true,
        warning: 'similar-to-book',
        matchedItem: item,
        diffParts,
        savedDiffParts: getAddressDiff(item.address, trimmed),
        formattedAddress,
      };
    }
  }

  // 4. Новый валидный адрес (Yellow 🟡)
  return {
    status: 'new',
    detectedNetwork: network,
    isValid: true,
    warning,
    formattedAddress,
  };
}
