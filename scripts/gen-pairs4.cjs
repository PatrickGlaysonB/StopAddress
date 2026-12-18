/* Поиск пар: валидные адреса, одинаковые начало (8) и конец (8), разница — 1 символ в середине. */
const { isAddress, getAddress } = require('viem');
const { base58 } = require('@scure/base');

function diffs(a, b) {
  let c = 0;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || '') !== (b[i] || '')) c++;
  }
  return c;
}
function ciDiffs(a, b) {
  let c = 0;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || '').toLowerCase() !== (b[i] || '').toLowerCase()) c++;
  }
  return c;
}

const HEX = '0123456789abcdef';
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

/* ---------- EVM ---------- */
const evmBases = [
  '0xd8d847cad289db23447952a65b796d655f58c70e',
  '0x288237c34156f8dec24836c697e2c08dc63ad0bb',
  '0x511899ac06275957c87a18677c9600298dd083fc',
  '0xdba568f4852e6023723a67f4b7e2d0541b29d5a0',
  '0x71c349689ef639a35b295085ca2b8786408a1993',
  '0x1f9840a85d5a5bf7de2b327863579daf1fd1c2bf',
];
console.log('=== EVM (EIP-55 валидна пара, 8-символьные начало/конец одинаковые) ===');
for (const base of evmBases) {
  const saved = getAddress(base);
  let found = null;
  for (let p = 8; p < 34; p++) {
    for (const ch of HEX) {
      if (ch === base[p]) continue;
      const cand = base.slice(0, p) + ch + base.slice(p + 1);
      if (!isAddress(cand, { strict: false })) continue;
      const pasted = getAddress(cand);
      const d = ciDiffs(saved, pasted);
      if (
        d >= 1 && d <= 4 &&
        saved.slice(0, 8).toLowerCase() === pasted.slice(0, 8).toLowerCase() &&
        saved.slice(-8).toLowerCase() === pasted.slice(-8).toLowerCase()
      ) {
        if (!found || d < found.d) found = { p, saved, pasted, d };
      }
    }
  }
  if (found) {
    console.log(`saved  : ${found.saved}`);
    console.log(`pasted : ${found.pasted}`);
    console.log(`pos=${found.p} ci-diffs=${found.d} | EIP-55 ok: ${isAddress(found.saved, { strict: true })} ${isAddress(found.pasted, { strict: true })}`);
  } else {
    console.log(`base ${base}: пара не найдена`);
  }
}

/* ---------- Solana ---------- */
console.log('\n=== Solana (base58 → ровно 32 байта, 6-символьные начало/конец одинаковые) ===');
const solBase = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const dec32 = (s) => { try { return base58.decode(s).length === 32; } catch { return false; } };
for (let p = 14; p <= 29; p++) {
  for (const c of B58) {
    if (c === solBase[p]) continue;
    const cand = solBase.slice(0, p) + c + solBase.slice(p + 1);
    if (
      dec32(cand) &&
      cand.slice(0, 6) === solBase.slice(0, 6) &&
      cand.slice(-6) === solBase.slice(-6)
    ) {
      console.log(`saved  : ${solBase}`);
      console.log(`pasted : ${cand} (diff pos=${p}, ci-diffs=${ciDiffs(solBase, cand)})`);
      process.exit(0);
    }
  }
}
console.log('solana: пара не найдена');
