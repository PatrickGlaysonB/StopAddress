/**
 * Обнаружение опасных вставок: сид-фразы и приватные ключи.
 * Если совпало — поле очищается, значение НЕ сохраняется, показывается предупреждение.
 */

// 12–24 слова, разделённые пробелами (в т.ч. кириллица)
const SEED_PHRASE_RE =
  /^(\p{L}{3,20})(\s+\p{L}{3,20}){11,23}$/u;

// Вайф: WIF-ключи (5..., K..., L...), Base58, 51–52 символа
const WIF_RE = /^[5KL][1-9A-HJ-NP-Za-km-z]{50}$/;

// Чистый 64-символьный hex-ключ (EVM), но НЕ адрес: без префикса 0x и длина ровно 64
const RAW_PRIVATE_KEY_RE = /^(?!0x)[0-9a-f]{64}$/i;

export function looksDangerous(input: string): boolean {
  const s = input.trim();
  if (!s) return false;

  if (RAW_PRIVATE_KEY_RE.test(s) || WIF_RE.test(s)) return true;

  if (SEED_PHRASE_RE.test(s)) {
    const words = s.split(/\s+/);
    // Подозрительна только если все слова короткие (типичные BIP-39 слова)
    const short = words.filter((w) => w.length <= 10).length;
    return short / words.length > 0.8;
  }

  return false;
}
