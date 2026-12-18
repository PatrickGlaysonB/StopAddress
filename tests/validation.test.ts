import { describe, it, expect } from 'vitest';
import { validateAndCheckAddress, SavedAddressItem } from '../src/core/validate';
import { getAddressDiff, isSimilarAddress } from '../src/core/similarity';

describe('СтопАдрес Core Validation Tests', () => {
  const sampleBook: SavedAddressItem[] = [
    { id: '1', address: '0xd8d847cad289db23447952a65b796d655f58c70e', network: 'ethereum', label: 'Main Treasury' },
    { id: '2', address: '1BoatSLRHtKNngkdXEeobR76b53LETtpyT', network: 'bitcoin', label: 'BTC Cold' },
    { id: '3', address: 'TLyqzVGLV1srkB7dToTAEqgDSfPtXRJZYH', network: 'tron', label: 'USDT Tron' },
    { id: '4', address: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', network: 'solana', label: 'Solana Treasury' },
  ];

  it('validates correct EVM address with EIP-55 checksum', () => {
    const validEth = '0x71Cbc09E605D3B01A9493B1F870A2bFE55209355';
    const res = validateAndCheckAddress(validEth, sampleBook);
    expect(res.isValid).toBe(true);
    expect(res.detectedNetwork).toBe('ethereum');
    expect(res.status).toBe('new');
  });

  it('recognizes exact match in address book (Green 🟢)', () => {
    const exactEth = '0xd8d847cad289db23447952a65b796d655f58c70e';
    const res = validateAndCheckAddress(exactEth, sampleBook);
    expect(res.isValid).toBe(true);
    expect(res.status).toBe('exact');
    expect(res.matchedItem?.label).toBe('Main Treasury');
  });

  it('detects fake similar address (Red 🔴)', () => {
    // Changed last char from e to f
    const fakeEth = '0xd8d847cad289db23447952a65b796d655f58c70f';
    const res = validateAndCheckAddress(fakeEth, sampleBook);
    expect(res.isValid).toBe(true);
    expect(res.status).toBe('similar');
    expect(res.matchedItem?.label).toBe('Main Treasury');
    expect(res.diffParts).toBeDefined();
    // Подсветка различий в ОБОИХ адресах (вставленном и сохранённом)
    expect(res.savedDiffParts).toBeDefined();
    const diffText = (parts: typeof res.diffParts) =>
      (parts ?? []).filter((p) => p.isDifferent).map((p) => p.text).join('');
    expect(diffText(res.diffParts)).toBe('f');
    expect(diffText(res.savedDiffParts)).toBe('e');
    // Полные адреса восстанавливаются из частей
    expect((res.diffParts ?? []).map((p) => p.text).join('')).toBe(fakeEth);
    expect((res.savedDiffParts ?? []).map((p) => p.text).join('')).toBe('0xd8d847cad289db23447952a65b796d655f58c70e');
  });

  it('validates Bitcoin Bech32 and Legacy addresses', () => {
    const bech32Btc = 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4';
    const res1 = validateAndCheckAddress(bech32Btc, sampleBook);
    expect(res1.isValid).toBe(true);
    expect(res1.detectedNetwork).toBe('bitcoin');

    const legacyBtc = '1BoatSLRHtKNngkdXEeobR76b53LETtpyT';
    const res2 = validateAndCheckAddress(legacyBtc, sampleBook);
    expect(res2.isValid).toBe(true);
    expect(res2.status).toBe('exact');
  });

  it('validates Tron address', () => {
    const tronAddr = 'TLyqzVGLV1srkB7dToTAEqgDSfPtXRJZYH';
    const res = validateAndCheckAddress(tronAddr, sampleBook);
    expect(res.isValid).toBe(true);
    expect(res.detectedNetwork).toBe('tron');
    expect(res.status).toBe('exact');
  });

  it('validates Solana address', () => {
    const solAddr = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
    const res = validateAndCheckAddress(solAddr, sampleBook);
    expect(res.isValid).toBe(true);
    expect(res.detectedNetwork).toBe('solana');
    expect(res.status).toBe('exact');
  });

  it('rejects invalid address', () => {
    const invalid = '0x123invalid';
    const res = validateAndCheckAddress(invalid, sampleBook);
    expect(res.isValid).toBe(false);
    expect(res.status).toBe('invalid');
  });
});
