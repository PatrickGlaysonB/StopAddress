/* Ищем EVM-пару с минимальным числом различий в чексуммированной форме,
   при одинаковых начале (6) и конце (6). Выводит топ кандидатов. */
const { isAddress, getAddress } = require('viem');

const base = '0xd8d847cad289db23447952a65b796d655f58c70e';
if (!isAddress(base, { strict: true })) throw new Error('base not EIP-55');
const s1 = getAddress(base);
const cands = [];
for (let i = 7; i < 35; i++) {
  for (let d = 0; d < 16; d++) {
    const v = parseInt(base[i], 16);
    const c = ((v + d) % 16).toString(16);
    if (c === base[i]) continue;
    const cand = base.slice(0, i) + c + base.slice(i + 1);
    if (!isAddress(cand, { strict: false })) continue;
    const s2 = getAddress(cand);
    if (s1.slice(0, 6) !== s2.slice(0, 6) || s1.slice(-6) !== s2.slice(-6)) continue;
    let n = 0;
    const pos = [];
    for (let k = 0; k < s1.length; k++) if (s1[k] !== s2[k]) { n++; pos.push(k); }
    if (n > 0 && n <= 2) cands.push({ n, pos, s2 });
  }
}
cands.sort((a, b) => a.n - b.n || a.pos[0] - b.pos[0]);
for (const c of cands.slice(0, 8)) {
  console.log(`diffs=${c.n} pos=[${c.pos.join(',')}] pasted=${c.s2}`);
}
console.log('saved =', s1);
