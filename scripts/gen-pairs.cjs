/* Подбираем пары адресов: одинаковые начало и конец, разная середина.
   1) EVM — обе части валидные EIP-55 (getAddress); пара для DEMO_SAVED/DEMO_PASTED.
   2) Solana — обе части валидные (base58 → ровно 32 байта); пара для теста.
   3) Bitcoin / Tron — синтетическая пара: смена среднего символа ломает контрольную
      сумму (Base58Check/Bech32), поэтому для тестов чистых функций похожести
      достаточно «спойфенной» строки — пара берётся из валидного адреса.
   Запуск: node scripts/gen-pairs.cjs */
const { isAddress, getAddress } = require('viem');
const { base58 } = require('@scure/base');

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/* ---------- EVM ---------- */
const evmBase = '0xd8d847cad289db23447952a65b796d655f58c70e';
if (!isAddress(evmBase, { strict: true })) throw new Error('evmBase not EIP-55');
const s1 = getAddress(evmBase);
let found = null;
for (let i = 8; i < 38 && !found; i++) {
  for (const c of '0123456789abcdef') {
    if (c === evmBase[i]) continue;
    const cand = evmBase.slice(0, i) + c + evmBase.slice(i + 1);
    if (!isAddress(cand, { strict: false })) continue;
    const s2 = getAddress(cand);
    // одинаковые начало (6) и конец (6) в чексуммированной форме, различие строго в середине
    if (
      s1.slice(0, 6) === s2.slice(0, 6) &&
      s1.slice(-6) === s2.slice(-6) &&
      s1.toLowerCase() !== s2.toLowerCase()
    ) {
      found = { s1, s2, cand };
      break;
    }
  }
}
if (!found) throw new Error('no EVM pair found');
console.log('EVM saved :', found.s1);
console.log('EVM pasted:', found.s2);
console.log('EVM diff at index(es):', [...found.s1].map((ch, i) => (ch !== found.s2[i] ? i : -1)).filter((i) => i >= 0));

/* ---------- Solana ---------- */
const solBase = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
if (base58.decode(solBase).length !== 32) throw new Error('solBase not 32 bytes');
let solPair = null;
for (let i = 6; i < solBase.length - 6 && !solPair; i++) {
  for (const c of B58) {
    if (c === solBase[i]) continue;
    const cand = solBase.slice(0, i) + c + solBase.slice(i + 1);
    let bytes;
    try { bytes = base58.decode(cand); } catch { continue; }
    if (bytes.length === 32 && cand.slice(0, 6) === solBase.slice(0, 6) && cand.slice(-6) === solBase.slice(-6)) {
      solPair = cand;
      break;
    }
  }
}
if (!solPair) throw new Error('no Solana pair found');
console.log('SOL saved :', solBase);
console.log('SOL pasted:', solPair);

/* ---------- Bitcoin (синтетика) ---------- */
const btcBase = 'bc1qar0s7r7cxefg52j826gjpy0g60r51mk8nln8dng';
const btcMid = btcBase[20];
const btcSponge = btcBase.slice(0, 20) + (btcMid === 'q' ? 'r' : 'q') + btcBase.slice(21);
console.log('BTC saved :', btcBase);
console.log('BTC spooof:', btcSponge, '(контрольная сумма сломана — синтетика для isSimilarAddress)');

/* ---------- Tron (синтетика) ---------- */
const tronBase = 'TLyqzVGLV1srkB7dToTAEqgDSfPtXRJZYH';
const tronMid = tronBase[17];
const tronSponge = tronBase.slice(0, 17) + (tronMid === 'k' ? 'j' : 'k') + tronBase.slice(18);
console.log('TRX saved :', tronBase);
console.log('TRX spooof:', tronSponge, '(синтетика)');
