# StopAddress (СтопАдрес)

An offline-first PWA that protects you from cryptocurrency address-swap (spoofing) attacks. Paste a recipient address, and the app checks it against your trusted address book — flagging similar-looking addresses that differ by just a few characters.

[Russian summary: краткое описание на русском — см. ниже](#readme-ru)

## What it does

- **Address check** — paste an address; the network is detected automatically (Bitcoin, Ethereum/EVM, Tron, Solana). The result is one of four states:
  - 🟢 **Exact match** — the address is in your book. A reminder to verify the network and amount is always shown.
  - 🔴 **Similar address** — the address differs from a saved one by a few characters (the classic spoofing pattern: same start, same end, different middle). The app shows exactly which characters differ, in both addresses.
  - 🟡 **New address** — not in the book; you can save it.
  - ⚫ **Invalid address** — bad format / checksum for the detected network.
- **Address book** — save trusted recipients with a label and optional network. Contacts can be marked "confirmed by recipient" with a date. Similar-looking addresses require explicit, separate confirmation before saving.
- **Comparison tool** — paste two addresses side by side and compare character-by-character without saving anything.
- **Check history** — local history of your checks (newest first).
- **Encrypted backup** — export/import the book as a file encrypted with your password (PBKDF2-SHA256 → AES-256-GCM via Web Crypto). The password never leaves the device.
- **QR** — scan or import a QR code image to fill the address field.
- **Anti-clipboard-spoofing** — paste buttons read the clipboard locally; dangerous input (seed phrases / private keys) is cleared and never stored.

## Supported networks

| Network | Format validation | Notes |
| --- | --- | --- |
| Bitcoin | Bech32 (segwit) / Base58Check (legacy, P2PKH) | checksum verified |
| Ethereum / EVM | EIP-55 checksum | warning if checksum is missing |
| Tron | `T` + 34 chars Base58 | |
| Solana | Base58, 32 bytes | no built-in checksum — every character must be verified manually |

## Architecture

- **100% client-side, no backend.** All data (book, history, settings) is stored locally in IndexedDB and is never transmitted. The app works fully offline after the first visit (service worker). The only external request is the optional Cloudflare Web Analytics page-view beacon (no address data is ever sent).
- React 18 + TypeScript, Vite, plain CSS (design tokens, light/dark themes).
- Crypto validation: `viem` (EVM), `@scure/base` (bech32 / Base58Check), `jsqr` (QR).

## Local development

```bash
npm install
npm run dev          # dev server
npm run build        # type-check + production build → dist/
npm run preview      # serve dist/ at http://localhost:4173
npm test             # unit tests (Vitest)
npm run test:ui      # Playwright UI checks (requires dev server or preview on :4173 + Edge)
npm run test:idb     # IndexedDB persistence check (same requirements)
```

## Deploy to Cloudflare Pages (free)

1. Push this repository to GitHub.
2. In Cloudflare: **Workers & Pages → Create application → Pages → Connect to Git** → select the repo.
3. Build settings:
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Root directory:** (empty)
4. Deploy. You'll get a `*.pages.dev` URL. A custom domain can be added later in Pages → Custom domains.

The production build is static: `dist/` contains the app, `sw.js` and `manifest.json`, so no special server configuration is needed.

## Security notes

- Addresses are never sent anywhere; verification happens in your browser.
- The book backup file is encrypted with AES-256-GCM (key derived via PBKDF2-SHA256, 210 000 iterations) using the password you choose. Keep the file and the password in separate places.
- Never enter seed phrases or private keys — if such text is pasted, the field is cleared and nothing is stored.

---

## README (RU) — краткое описание

**СтопАдрес** — офлайн-приложение (PWA) для защиты от подмены адреса при переводе криптовалюты. Вставляете адрес получателя — приложение определяет сеть (Bitcoin, EVM, Tron, Solana) и сверяет адрес с вашей книгой доверенных получателей.

- 🟢 совпадение · 🔴 похожий, но другой адрес (классическая схема подмены: одинаковые начало и конец, разная середина) · 🟡 новый адрес · ⚫ неверный формат.
- Адресная книга с метками, отметкой «Подтверждён получателем» и шифрованным бэкапом (AES-256-GCM, Web Crypto).
- Сравнение двух адресов посимвольно без сохранения.
- 100% в браузере: без бэкенда, без аналитики; данные — только в IndexedDB вашего устройства; офлайн-режим через Service Worker.

Запуск локально: `npm install && npm run dev`. Публикация: Cloudflare Pages (см. инструкцию выше).
