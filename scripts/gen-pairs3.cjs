/* Ищем EVM-пару: одинаковые начало (6) и конец (6) без учёта регистра,
   минимальное число разниц без учёта регистра (1–2), обе формы валидные
   и в EIP-55. Выводит топ кандидатов. */
const { isAddress, getAddress } = require('viem');

const bases = [
  '0xd8d847cad289db23447952a65b796d655f58c70e',
  '0x288237c34156f8dec24836c697e2c08dc63ad0bb',
  '0x511899ac06275957c87a18677c9600298dd083fc',
  '0xdba568f4852e6023723a67f4b7e2d0541b29d5a0',
];

for (const base of bases) {
  if (!isAddress(base, { strict: true })) continue;
  const s1 = getAddress(base);
  const best = [];
  for (let i = 7; i < 35; i++) {
    for (let d = 1; d < 16; d++) {
      const c = ((parseInt(base[i], 16) + d) % 16).toString(16);
      const cand = base.slice(0, i) + c + base.slice(i + 1);
      if (!isAddress(cand, { strict: false })) continue;
      const s2 = getAddress(cand);
      const ci = (x) => x.toLowerCase();
      if (ci(s1).slice(0, 6) !== ci(s2).slice(0, 6)) continue;
      if (ci(s1).slice(-6) !== ci(s2).slice(-6)) continue;
      let n = 0;
      const pos = [];
      for (let k = 0; k < s1.length; k++) if (ci(s1)[k] !== ci(s2)[k]) { n++; pos.push(k); }
      if (n >= 1 && n <= 2) best.push({ n, pos, s1, s2 });
    }
  }
  best.sort((a, b) => a.n - b.n || a.pos[0] - b.pos[0]);
  if (best.length) {
    const c = best[0];
    console.log(`BASE ${base}`);
    console.log(`  saved : ${c.s1}`);
    console.log(`  pasted: ${c.s2}`);
    console.log(`  ci-diffs=${c.n} at [${c.pos.join(',')}]`);
  }
}
