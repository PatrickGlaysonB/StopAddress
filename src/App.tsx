import React, { useState, useEffect, useCallback, useRef } from 'react';
import { texts as TXT, Lang, tReplace } from './i18n/texts';
import {
  validateAndCheckAddress,
  detectNetworkAndValidate,
  SavedAddressItem,
  CryptoNetwork,
  CheckResult,
} from './core/validate';
import { getAddressDiff, AddressDiffPart, isSimilarAddress } from './core/similarity';
import { looksDangerous } from './core/danger';
import { idbGetAll, idbPutAll, idbPut, idbDelete, idbClear, HistoryRecord } from './storage/idb';
import { encryptBook, decryptBook, EncryptedBook } from './crypto/bookCrypto';
import QrScanner from './components/QrScanner';
import { timeAgo } from './utils/timeAgo';
import {
  ArrowRight,
  BookOpen,
  Check,
  Circle,
  CircleCheck,
  CircleX,
  ClipboardPaste,
  Clock,
  Copy,
  Download,
  GitCompareArrows,
  KeyRound,
  Moon,
  OctagonExclamationPoint,
  Pencil,
  Plus,
  QrCode,
  ScrollText,
  ShieldCheck,
  Sun,
  Trash,
  TriangleExclamationPoint,
  Upload,
  X,
} from 'lucide-react';

type Tab = 'check' | 'book' | 'history' | 'compare';
type Theme = 'dark' | 'light';

/** Группировка адреса по 4 символа только для показа (тонкие пробелы между группами).
    Копирование и логика всегда работают с исходным адресом без пробелов. */
const THIN = '\u2009';

/** Адрес, разбитый на группы по 4 символа: начало и конец яркие, середина чуть приглушена.
    Только для показа — копирование идёт из исходной строки. */
const ChunkedAddr: React.FC<{ value: string; className?: string }> = ({ value, className }) => {
  const groups: string[] = [];
  for (let i = 0; i < value.length; i += 4) groups.push(value.slice(i, i + 4));
  const n = groups.length;
  return (
    <span className={`addr-chunks ${className ?? ''}`}>
      {groups.map((g, i) => (
        <span key={i} className={n > 3 ? `addr-g ${i === 0 ? 'first' : i === n - 1 ? 'last' : 'mid'}` : 'addr-g'}>
          {i > 0 ? THIN : ''}
          {g}
        </span>
      ))}
    </span>
  );
};

/** Иконка статуса с «прорисовывающейся» рамкой (stroke-dashoffset, см. .draw-stroke в CSS). */
function StatusIcon({ status }: { status: 'exact' | 'similar' | 'new' | 'invalid' | 'danger' }) {
  switch (status) {
    case 'exact':
      return <CircleCheck size={26} className="draw-stroke" aria-hidden="true" />;
    case 'similar':
    case 'danger':
      return <OctagonExclamationPoint size={26} className="draw-stroke" aria-hidden="true" />;
    case 'new':
      return <Circle size={26} className="draw-stroke" aria-hidden="true" />;
    case 'invalid':
      return <CircleX size={26} className="draw-stroke" aria-hidden="true" />;
  }
}

/* Демо-пара для экрана «пример подмены»: одинаковые начало и конец, разная середина.
   Пара живёт только в памяти, в книгу и историю не записывается. */
const DEMO_SAVED = '0xd8d847cad289db23447952a65b796d655f58c70e';
const DEMO_PASTED = '0xd8d8470ad289db23447952a65b796d655f58c70e';

/** Позиция (1-based) первого отличающегося символа в списке diffParts. */
function firstDiffChar(parts?: AddressDiffPart[]): number {
  let pos = 0;
  for (const p of parts ?? []) {
    if (p.isDifferent) return pos + 1;
    pos += p.text.length;
  }
  return 0;
}

interface ContactFormState {
  editingId: string | null;
  address: string;
  network: CryptoNetwork;
  label: string;
  confirmed: boolean;
  /** адрес уже подтверждён в модалке «похожий адрес» — повторный диалог не нужен */
  similarConfirmed?: boolean;
}

const getInitialTheme = (): Theme => {
  return 'dark';
};

const App: React.FC = () => {
  const [lang, setLang] = useState<Lang>('ru');
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [tab, setTab] = useState<Tab>('check');
  const [input, setInput] = useState('');
  const [compareOriginal, setCompareOriginal] = useState('');
  const [compareSend, setCompareSend] = useState('');
  const [compareResult, setCompareResult] = useState<{ diffParts: AddressDiffPart[]; verdict: 'same' | 'different' | 'invalid'; invalidField?: 'original' | 'send' } | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [book, setBook] = useState<SavedAddressItem[]>([]);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [loaded, setLoaded] = useState(false);

  const [contactForm, setContactForm] = useState<ContactFormState | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [danger, setDanger] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [simSaveOpen, setSimSaveOpen] = useState(false);
  const [exampleOn, setExampleOn] = useState(false);
  const [exportPassword, setExportPassword] = useState('');
  const [importPassword, setImportPassword] = useState('');
  const [cryptoMsg, setCryptoMsg] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [tutorialStep, setTutorialStep] = useState<number | null>(null); // 0,1,2 — экраны обучения
  const [lastExportFingerprint, setLastExportFingerprint] = useState<string | null>(null);
  const importFileRef = useRef<HTMLInputElement>(null);

  const t = TXT[lang];

  /* Тема применяется на <html>, чтобы body корректно резолвил CSS-переменные */
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  /* ---------- Загрузка данных из IndexedDB ---------- */
  useEffect(() => {
    (async () => {
      try {
        const [bk, hist, settings] = await Promise.all([
          idbGetAll<SavedAddressItem>('book'),
          idbGetAll<HistoryRecord>('history'),
          idbGetAll<{ id: string; value: string }>('settings'),
        ]);
        setBook(bk);
        setHistory(hist.sort((a, b) => b.at - a.at));
        const s: Record<string, string> = {};
        for (const row of settings) s[row.id] = row.value;
        if (s.theme === 'dark' || s.theme === 'light') setTheme(s.theme);
        if (s.lang === 'ru' || s.lang === 'en') setLang(s.lang);
        else setLang(navigator.language.toLowerCase().startsWith('ru') ? 'ru' : 'en');
        if (s.tutorialDone !== '1') setTutorialStep(0);
        if (s.lastExportFingerprint) setLastExportFingerprint(s.lastExportFingerprint);
      } catch {
        setTutorialStep(0);
      }
      setLoaded(true);
    })();
  }, []);

  /* ---------- Сохранение настроек ---------- */
  useEffect(() => {
    if (!loaded) return;
    const rows = [
      { id: 'theme', value: theme },
      { id: 'lang', value: lang },
      ...(tutorialStep === null ? [{ id: 'tutorialDone', value: '1' }] : []),
    ];
    idbPutAll('settings', rows).catch(() => {});
  }, [theme, lang, tutorialStep, loaded]);

  /* ---------- Сохранение книги и истории ---------- */
  const bookRef = useRef<SavedAddressItem[]>([]);
  useEffect(() => {
    bookRef.current = book;
    if (loaded) idbPutAll('book', book).catch(() => {});
  }, [book, loaded]);

  useEffect(() => {
    if (loaded) idbPutAll('history', history.slice(0, 100)).catch(() => {});
  }, [history, loaded]);

  /* ---------- Проверка адреса ---------- */
  const runCheck = useCallback(
    (value: string, silent = false) => {
      setExampleOn(false);
      const trimmed = value.trim();
      if (!trimmed) {
        setResult(null);
        return;
      }
      if (looksDangerous(trimmed)) {
        setInput('');
        setResult(null);
        setDanger(true);
        return;
      }
      const res = validateAndCheckAddress(trimmed, book);
      setResult(res);
      if (!silent) {
        setHistory((h) =>
          [
            {
              id: `h${Date.now()}`,
              address: trimmed,
              status: res.status,
              network: res.detectedNetwork,
              matchedLabel: res.matchedItem?.label,
              at: Date.now(),
            },
            ...h,
          ].slice(0, 100)
        );
      }
    },
    [book]
  );

  const handleCheck = () => {
    setDanger(false);
    setExampleOn(false);
    setSimSaveOpen(false);
    runCheck(input);
  };

  /* ---------- Хелперы для «Сравнить» ---------- */
  const copyToClipboard = async (text: string, notice: string) => {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast(notice);
    } catch {
      showToast(t.copyHint);
    }
  };

  const pasteToInput = async (inputId: string, setter: React.Dispatch<React.SetStateAction<string>>) => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setter(text);
      }
    } catch {
      document.getElementById(inputId)?.focus();
    }
  };

  const compareAddresses = () => {
    const original = compareOriginal.trim();
    const send = compareSend.trim();
    if (!original || !send) {
      setCompareResult(null);
      return;
    }

    // Validate both addresses
    const originalValid = detectNetworkAndValidate(original);
    const sendValid = detectNetworkAndValidate(send);

    if (!originalValid.isValid || !sendValid.isValid) {
      setCompareResult({
        diffParts: [],
        verdict: 'invalid',
        invalidField: !originalValid.isValid ? 'original' : 'send'
      });
      return;
    }

    const diffParts = getAddressDiff(original, send);
    let diffCount = 0;
    for (const p of diffParts) {
      if (p.isDifferent) diffCount++;
    }
    const verdict = diffCount > 0 ? 'different' : 'same';
    setCompareResult({ diffParts, verdict, invalidField: undefined });
  };

  const handleInput = (v: string) => {
    setInput(v);
    setExampleOn(false);
    if (v && looksDangerous(v.trim())) {
      setInput('');
      setDanger(true);
    }
  };

  /* Пример подмены: демо-пара «сохранённый / вставленный» существует только в памяти —
     ни в книгу, ни в историю не попадает (проверка тихая). */
  const showExample = () => {
    const demoItem: SavedAddressItem = {
      id: 'demo',
      address: DEMO_SAVED,
      network: 'ethereum',
      label: t.demoLabel,
    };
    const res = validateAndCheckAddress(DEMO_PASTED, [...book, demoItem]);
    setInput(DEMO_PASTED);
    setExampleOn(true);
    setSimSaveOpen(false);
    setDanger(false);
    setResult(res);
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setInput(text);
        setDanger(false);
        setExampleOn(false);
        runCheck(text);
      }
    } catch {
      // фокус на поле, чтобы пользователь вставил вручную
      document.getElementById('address-input')?.focus();
    }
  };

  const handleQrResult = (text: string) => {
    setQrOpen(false);
    setDanger(false);
    setInput(text);
    runCheck(text);
  };

  /* ---------- Книга: добавить / изменить / удалить ---------- */
  const openAdd = (prefill?: { address: string; network?: CryptoNetwork; similarConfirmed?: boolean }) => {
    setContactForm({
      editingId: null,
      address: prefill?.address ?? input.trim(),
      network: prefill?.network ?? 'auto',
      label: '',
      confirmed: false,
      similarConfirmed: prefill?.similarConfirmed,
    });
  };

  const openEdit = (item: SavedAddressItem) => {
    setContactForm({
      editingId: item.id,
      address: item.address,
      network: item.network,
      label: item.label,
      confirmed: item.confirmed ?? false,
    });
  };

  const saveContact = () => {
    if (!contactForm) return;
    const cf = contactForm;
    const label = cf.label.trim() || t.label;
    const addr = cf.address.trim();

    // Неверный адрес нельзя сохранить (ни при добавлении, ни при правке)
    const val = detectNetworkAndValidate(addr);
    if (!val.isValid) {
      alert(t.invalidAddressSave);
      return;
    }

    if (cf.editingId) {
      setBook((b) => b.map((it) => {
        if (it.id === cf.editingId) {
          const addressChanged = it.address.toLowerCase() !== addr.toLowerCase();
          return {
            ...it,
            label,
            // Clear confirmed flag if address changed
            confirmed: addressChanged ? false : cf.confirmed,
            confirmedAt: addressChanged ? undefined : it.confirmedAt,
          };
        }
        return it;
      }));
      showToast(t.savedOk);
      setContactForm(null);
      return;
    }

    if (val.network !== 'auto' && cf.network !== 'auto' && val.network !== cf.network) {
      alert(t.contactInvalid);
      return;
    }
    const network: CryptoNetwork =
      cf.network === 'auto' ? (val.network === 'auto' ? 'auto' : val.network) : cf.network;
    const dup = book.some((it) => it.address.toLowerCase() === addr.toLowerCase());
    if (dup) {
      alert(t.contactExists);
      return;
    }
    // Проверка на похожий адрес: через диалог — если ещё не подтверждено в модалке
    const similarItem = book.find((it) => isSimilarAddress(addr, it.address));
    if (similarItem && !cf.similarConfirmed) {
      if (!confirm(tReplace(t.saveSimilarWarn, {
        label: similarItem.label,
        n: '—',
      }))) {
        return;
      }
    }
    const item: SavedAddressItem = {
      id: `a${Date.now()}`,
      address: addr,
      network,
      label,
      confirmed: cf.confirmed,
      confirmedAt: cf.confirmed ? Date.now() : undefined,
    };
    setBook((b) => [...b, item]);
    showToast(t.savedOk);
    setContactForm(null);
    // Убрать красную карточку, чтобы тост не появился рядом с предупреждением
    if (cf.similarConfirmed) {
      setResult(null);
      setInput('');
      setExampleOn(false);
    }
  };

  const deleteContact = async (item: SavedAddressItem) => {
    if (!confirm(tReplace(t.deleteConfirm, { label: item.label }))) return;
    setBook((b) => b.filter((x) => x.id !== item.id));
    await idbDelete('book', item.id).catch(() => {});
  };

  /* ---------- Экспорт / импорт (Web Crypto) ---------- */
  const doExport = async () => {
    setCryptoMsg(null);
    if (exportPassword.length < 6) {
      setCryptoMsg(t.passwordShort);
      return;
    }
    try {
      const payload = await encryptBook(JSON.stringify(book), exportPassword);
      const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'stopaddress-book.json';
      a.click();
      URL.revokeObjectURL(url);
      // Compute and save fingerprint of exported book
      const fingerprint = JSON.stringify(book);
      await idbPut('settings', { id: 'lastExportFingerprint', value: fingerprint }).catch(() => {});
      setLastExportFingerprint(fingerprint);
      setExportOpen(false);
      showToast(t.savedOk);
    } catch {
      setCryptoMsg(t.exportError);
    }
  };

  const doImport = async (file: File) => {
    setCryptoMsg(null);
    try {
      const parsed = JSON.parse(await file.text()) as EncryptedBook;
      if (parsed.v !== 1) throw new Error('format');
      const json = await decryptBook(parsed, importPassword);
      const imported = JSON.parse(json) as SavedAddressItem[];
      const clean = imported.filter(
        (x): x is SavedAddressItem =>
          x && typeof x.id === 'string' && typeof x.address === 'string' && typeof x.label === 'string'
      );
      // Неверные адреса не попадают в книгу даже из файла
      const valid = clean.filter((x) => detectNetworkAndValidate(x.address).isValid);
      const skipped = clean.length - valid.length;
      let importedCount = 0;
      setBook((b) => {
        const ids = new Set(b.map((x) => x.id));
        const cleanFiltered = valid.filter((x) => !ids.has(x.id));
        // Check each imported address against existing book for similarity
        let allSimilarOk = true;
        for (const newAddr of cleanFiltered) {
          const similar = book.some((it) => isSimilarAddress(newAddr.address, it.address));
          if (similar) {
            if (!allSimilarOk) break; // already cancelled
            if (!confirm(tReplace(t.saveSimilarWarn, {
              label: book.find((it) => isSimilarAddress(newAddr.address, it.address))?.label ?? t.label,
              n: '—',
            }))) {
              allSimilarOk = false;
            }
          }
        }
        if (!allSimilarOk) return b; // user cancelled - keep original book
        importedCount = cleanFiltered.length;
        return [...b, ...cleanFiltered];
      });
      setImportOpen(false);
      setImportFile(null);
      showToast(skipped > 0 ? tReplace(t.importSkipped, { count: skipped }) : tReplace(t.importOk, { count: importedCount }));
    } catch {
      setCryptoMsg(t.importError);
    }
  };

  /* Кнопка «Импорт»: понятные сообщения — нет файла / нет пароля / ошибка расшифровки */
  const startImport = () => {
    if (!importFile) {
      setCryptoMsg(t.importNeedFile);
      return;
    }
    if (!importPassword) {
      setCryptoMsg(t.importNoPassword);
      return;
    }
    setCryptoMsg(null);
    doImport(importFile);
  };

  const copyContact = async (address: string) => {
    try {
      await navigator.clipboard.writeText(address);
      showToast(t.copiedNotice);
    } catch {
      showToast(t.copyHint);
    }
  };

  /* ---------- Разное ---------- */
  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2500);
  };

  /* ---------- Service Worker: обновления должны доходить до открытых вкладок ---------- */
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    let reg: ServiceWorkerRegistration | null = null;
    let onMsg: ((e: MessageEvent) => void) | null = null;

    const onVisibility = () => {
      // Вкладка снова видна — проверить, нет ли новой версии
      if (document.visibilityState === 'visible') reg?.update().catch(() => {});
    };

    navigator.serviceWorker
      .register('/sw.js')
      .then((r) => {
        reg = r;
        r.update().catch(() => {});
        // Новая версия в очереди — дать ей активироваться
        onMsg = (e) => {
          if (e.data?.type === 'SW_UPDATED') window.location.reload();
        };
        window.addEventListener('message', onMsg);
      })
      .catch(() => {});

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onVisibility);
      if (onMsg) window.removeEventListener('message', onMsg);
    };
  }, []);

  if (!loaded) {
    return (
      <div className="app-shell" data-theme={theme}>
        <div className="boot">…</div>
      </div>
    );
  }

  /* ---------- Экраны обучения (3 отдельных) ---------- */
  if (tutorialStep !== null) {
    const screens = [
      { title: t.t1Title, text: t.t1Text },
      { title: t.t2Title, text: t.t2Text },
      { title: t.t3Title, text: t.t3Text },
    ];
    const cur = screens[tutorialStep];
    return (
      <div className="app-shell" data-theme={theme}>
        <div className="tutorial glass" role="dialog" aria-modal="true">
          <div className="tutorial-kicker">{tReplace(t.tutorialStepOf, { n: tutorialStep + 1 })}</div>
          <h1 className="tutorial-title">{cur.title}</h1>
          <p className="tutorial-text">{cur.text}</p>
          <div className="tutorial-dots">
            {screens.map((_, i) => (
              <span key={i} className={`dot ${i === tutorialStep ? 'on' : ''}`} />
            ))}
          </div>
          <div className="tutorial-actions">
            {tutorialStep > 0 ? (
              <button className="btn ghost" onClick={() => setTutorialStep((s) => (s ?? 1) - 1)}>
                {t.back}
              </button>
            ) : (
              <button className="btn ghost" onClick={() => setTutorialStep(null)}>
                {t.skip}
              </button>
            )}
            {tutorialStep < 2 ? (
              <button className="btn primary" onClick={() => setTutorialStep((s) => (s ?? 0) + 1)}>
                {t.next}
              </button>
            ) : (
              <button className="btn primary" onClick={() => setTutorialStep(null)}>
                {t.start}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* ---------- Основной экран ---------- */
  return (
    <div className="app-shell" data-theme={theme}>
      <div className="page">
        {/* Шапка */}
        <header className="topbar">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              <ShieldCheck size={22} strokeWidth={2.2} />
            </span>
            <div className="brand-text">
              <h1>{t.title}</h1>
              <p>{t.subtitle}</p>
            </div>
          </div>
          <div className="topbar-controls">
            <button
              className="switch"
              role="switch"
              aria-checked={theme === 'dark'}
              aria-label={theme === 'dark' ? t.themeDark : t.themeLight}
              onClick={() => setTheme((th) => (th === 'dark' ? 'light' : 'dark'))}
            >
              {/* Слева всегда солнце — приглушается в тёмной теме (виден под ползунком слева в светлой) */}
              <span className="switch-ic">
                <Sun size={14} className={theme === 'dark' ? 'dim' : ''} />
              </span>
              {/* Ползунок: светлая — на солнце (слева), тёмная — на луне (справа) */}
              <span className="switch-thumb">
                {theme === 'dark' ? <Moon size={14} /> : <Sun size={14} />}
              </span>
              {/* Справа всегда луна — приглушается в светлой теме */}
              <span className="switch-ic end">
                <Moon size={14} className={theme === 'light' ? 'dim' : ''} />
              </span>
            </button>
            <button
              className="lang-pill"
              aria-label="Language"
              onClick={() => setLang((l) => (l === 'ru' ? 'en' : 'ru'))}
            >
              <span className={lang === 'ru' ? 'on' : ''}>RU</span>
              <span className="sep" aria-hidden="true">|</span>
              <span className={lang === 'en' ? 'on' : ''}>EN</span>
            </button>
          </div>
        </header>

        {/* Вкладка: Проверка */}
        {tab === 'check' && (
          <section className="tabpane">
            <div className="address-row glass">
              <input
                id="address-input"
                className="address-input"
                type="text"
                inputMode="text"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder={t.inputPlaceholder}
                value={input}
                onChange={(e) => handleInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleCheck()}
              />
              <div className="address-actions">
                <button className="icon-btn" title={t.paste} onClick={handlePaste}>
                  <ClipboardPaste size={20} strokeWidth={1.8} aria-hidden="true" />
                </button>
                <button className="icon-btn" title={t.scanQr} onClick={() => setQrOpen(true)}>
                  <QrCode size={20} strokeWidth={1.8} aria-hidden="true" />
                </button>
                {input && (
                  <button
                    className="icon-btn"
                    title={t.clear}
                    onClick={() => { setInput(''); setResult(null); setExampleOn(false); }}
                  >
                    <X size={20} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <button className="check-btn glass" onClick={handleCheck} disabled={!input.trim()}>
              <ArrowRight size={18} aria-hidden="true" />
              {t.buttonCheck}
            </button>

            {danger && (
              <div className="danger-card glass">
                <div className="status-icon red">
                  <StatusIcon status="danger" />
                </div>
                <h2>{t.dangerousTitle}</h2>
                <p>{t.dangerousText}</p>
              </div>
            )}

            {result && result.status === 'invalid' && (
              <div className="result-card invalid glass">
                <div className="status-icon neutral">
                  <StatusIcon status="invalid" />
                </div>
                <h2>{t.statusInvalid}</h2>
                <p>{t.invalidDetail}</p>
              </div>
            )}

            {!result && !danger && !exampleOn && history.length === 0 && (
              <div className="empty-state glass">
                <div className="empty-mark">
                  <KeyRound size={22} aria-hidden="true" />
                </div>
                <h2>{t.emptyTitle}</h2>
                <p className="empty-hint">{t.emptyHint}</p>
                <ol className="empty-steps compact">
                  <li><strong>{t.step1}</strong></li>
                  <li><strong>{t.step2}</strong></li>
                  <li><strong>{t.step3}</strong></li>
                </ol>
                <button className="btn ghost" onClick={showExample}>
                  <GitCompareArrows size={16} aria-hidden="true" />
                  {t.showExample}
                </button>
              </div>
            )}

            {result && result.status !== 'invalid' && (
              <div className={`result-card glass ${result.status}`}>
                <div className={`status-icon ${result.status}`}>
                  <StatusIcon status={result.status} />
                </div>
                <h2>
                  {result.status === 'exact' && t.statusExact}
                  {result.status === 'similar' && t.statusSimilar}
                  {result.status === 'new' && t.statusNew}
                </h2>
                {result.status === 'exact' && result.matchedItem && !result.matchedItem.confirmed && (
                  <p className="hint exact-missing-confirm">{t.exactMissingConfirmation}</p>
                )}
                {result.status === 'exact' && result.matchedItem && result.matchedItem.confirmed && (
                  <p className="hint exact-confirmed">
                    {tReplace(t.confirmedOn, { date: new Date(result.matchedItem.confirmedAt!).toLocaleDateString(lang) })}
                  </p>
                )}
                {result.status === 'similar' && result.matchedItem && (
                  <>
                    <p>{tReplace(t.similarDetail, { label: result.matchedItem.label })}</p>
                    <p className="similar-tip">{t.similarTip}</p>
                    <div className="sim-rows mono">
                      <div className="sim-row">
                        <span className="sim-tag tag-saved">{t.tagSaved}</span>
                        <span className="sim-addr">
                          {(result.savedDiffParts ?? []).map((part, i) => (
                            <span key={i} className={`diff-part ${part.isDifferent ? 'diff' : 'same'}`}>
                              <ChunkedAddr value={part.text} />
                            </span>
                          ))}
                        </span>
                      </div>
                      <div className="sim-row">
                        <span className="sim-tag tag-pasted">{t.tagPasted}</span>
                        <span className="sim-addr">
                          {(result.diffParts ?? []).map((part, i) => (
                            <span key={i} className={`diff-part ${part.isDifferent ? 'diff' : 'same'}`}>
                              <ChunkedAddr value={part.text} />
                            </span>
                          ))}
                        </span>
                      </div>
                    </div>
                    {exampleOn && <p className="example-hint">{t.exampleHint}</p>}
                    {!exampleOn && (
                      <button className="btn ghost danger-text" onClick={() => setSimSaveOpen(true)}>
                        {t.saveSimilarBtn}
                      </button>
                    )}
                  </>
                )}
                {result.status === 'new' && <p>{t.newDetail}</p>}
                {result.warning === 'evm-no-checksum' && <p className="hint">{t.noEvmChecksum}</p>}
                {result.warning === 'solana-no-checksum' && <p className="hint">{t.noSolChecksum}</p>}
                {result.status === 'similar' && !result.diffParts && result.formattedAddress && (
                  <div className="diff-box mono"><ChunkedAddr value={result.formattedAddress} /></div>
                )}
                {result.formattedAddress && result.status !== 'similar' && (
                  <div className="fmt-box mono"><ChunkedAddr value={result.formattedAddress} /></div>
                )}
                {result.status === 'new' && (
                  <button
                    className="btn primary"
                    onClick={() => openAdd({ address: input.trim(), network: result.detectedNetwork })}
                  >
                    {t.saveToBook}
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {/* Вкладка: Книга */}
        {tab === 'book' && (
          <section className="tabpane">
            <button className="btn primary wide" onClick={() => openAdd()}>
              <Plus size={16} aria-hidden="true" /> {t.addContact}
            </button>
            {book.length === 0 ? (
              <p className="empty">{t.bookEmpty}</p>
            ) : (
              <ul className="book-list">
                {book.map((item) => (
                  <li key={item.id} className="book-item glass">
                    <div className="book-info">
                      <span className="label">{item.label}</span>
                      {item.confirmed && item.confirmedAt && (
                        <span className="confirmed-badge" title={tReplace(t.confirmedOn, { date: new Date(item.confirmedAt).toLocaleDateString(lang) })}>
                          <Check size={12} aria-hidden="true" /> {t.confirmed}
                        </span>
                      )}
                      <span className="addr mono" title={item.address}>
                        <ChunkedAddr value={item.address} />
                      </span>
                    </div>
                    <div className="book-net net">{netName(item.network, t)}</div>
                    <div className="book-ops">
                      <button className="icon-btn sm" title={t.editContact} onClick={() => openEdit(item)}>
                        <Pencil size={15} strokeWidth={1.8} aria-hidden="true" />
                      </button>
                      <button className="icon-btn sm" title={t.copy} onClick={() => copyContact(item.address)}>
                        <Copy size={15} strokeWidth={1.8} aria-hidden="true" />
                      </button>
                      <button className="icon-btn sm danger" title={t.delete} onClick={() => deleteContact(item)}>
                        <Trash size={15} strokeWidth={1.8} aria-hidden="true" />
                      </button>
                    </div>
                    <p className="copy-hint mono">{t.copyHint}</p>
                  </li>
                ))}
              </ul>
            )}
            {/* Напоминание о резервной копии */}
            {book.length > 0 && lastExportFingerprint && JSON.stringify(book) !== lastExportFingerprint && (
              <div className="backup-banner glass">
                <span>{t.backupReminder}</span>
                <button className="btn primary sm" onClick={() => { setExportOpen(true); setExportPassword(''); setCryptoMsg(null); }}>
                  {t.exportBtn}
                </button>
              </div>
            )}
            <div className="io-row">
              <button className="btn ghost" onClick={() => { setExportOpen(true); setExportPassword(''); setCryptoMsg(null); }}>
                <Download size={16} aria-hidden="true" /> {t.exportBtn}
              </button>
              <button
                className="btn ghost"
                onClick={() => {
                  setImportOpen(true);
                  setImportFile(null);
                  setImportPassword('');
                  setCryptoMsg(null);
                }}
              >
                <Upload size={16} aria-hidden="true" /> {t.importBtn}
              </button>
            </div>
          </section>
        )}

        {/* Вкладка: История */}
        {tab === 'history' && (
          <section className="tabpane">
            {history.length === 0 ? (
              <p className="empty">{t.historyEmpty}</p>
            ) : (
              <>
                <ul className="history-list">
                  {history.map((h) => (
                    <li key={h.id} className="history-item glass">
                      <span className={`status-dot ${h.status}`} />
                      <span className="h-status">{netName((h.network as CryptoNetwork) || 'auto', t)} · {t.statusText[h.status]}</span>
                      <span className="h-addr mono" title={h.address}>
                        <ChunkedAddr value={h.address} />
                      </span>
                      <span className="h-meta">
                        {h.matchedLabel ? `«${h.matchedLabel}» · ` : ''}
                        {timeAgo(h.at, lang, t)}
                      </span>
                    </li>
                  ))}
                </ul>
                <button
                  className="btn ghost danger-text"
                  onClick={async () => {
                    setHistory([]);
                    await idbClear('history').catch(() => {});
                  }}
                >
                  {t.historyClear}
                </button>
              </>
            )}
          </section>
        )}

        {tab === 'compare' && (
          <section className="tabpane">
            <h2>{t.compareTitle}</h2>
            <div className="compare-row glass">
              <div className="compare-col">
                <label className="field">
                  <span>{t.compareOriginal}</span>
                  <input
                    id="compare-original"
                    className="mono"
                    value={compareOriginal}
                    onChange={(e) => setCompareOriginal(e.target.value)}
                    inputMode="text"
                    autoCapitalize="off"
                    spellCheck={false}
                  />
                </label>
                <div className="compare-actions">
                  <button className="icon-btn" title={t.copy} onClick={() => copyToClipboard(compareOriginal, t.copiedNotice)}>
                    <Copy size={20} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                  <button className="icon-btn" title={t.paste} onClick={() => pasteToInput('compare-original', setCompareOriginal)}>
                    <ClipboardPaste size={20} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                  <button className="icon-btn" title={t.clear} onClick={() => setCompareOriginal('')}>
                    <X size={20} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div className="compare-col">
                <label className="field">
                  <span>{t.compareSend}</span>
                  <input
                    id="compare-send"
                    className="mono"
                    value={compareSend}
                    onChange={(e) => setCompareSend(e.target.value)}
                    inputMode="text"
                    autoCapitalize="off"
                    spellCheck={false}
                  />
                </label>
                <div className="compare-actions">
                  <button className="icon-btn" title={t.paste} onClick={() => pasteToInput('compare-send', setCompareSend)}>
                    <ClipboardPaste size={20} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                  <button className="icon-btn" title={t.clear} onClick={() => setCompareSend('')}>
                    <X size={20} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {/* Кнопка сравнения — большая, неактивна пока не заполнены оба поля */}
            <button
              className="compare-btn glass"
              onClick={compareAddresses}
              disabled={!compareOriginal.trim() || !compareSend.trim()}
            >
              {t.compare}
            </button>

            {compareResult !== null && (
              <div className={`compare-result glass ${compareResult.verdict}`}>
                <div className="compare-verdict">
                  {compareResult.verdict === 'same'
                    ? <Check size={16} aria-hidden="true" />
                    : <TriangleExclamationPoint size={16} aria-hidden="true" />}
                  {compareResult.verdict === 'same' ? t.compareSameHint : t.compareDifferentHint}
                </div>

                {compareResult.invalidField && (
                  <div className="compare-invalid-alert">
                    <OctagonExclamationPoint size={16} aria-hidden="true" />
                    <span>{tReplace(t.invalidDetail, {})} — {compareResult.invalidField === 'original' ? t.compareOriginal : t.compareSend}</span>
                  </div>
                )}

                {compareResult.diffParts && compareResult.diffParts.length > 0 && (
                  <div className="compare-diffs-wrapper">
                    <div className="compare-diff-row">
                      <span className="diff-label">{t.compareOriginal}</span>
                      <div className="compare-diffs mono">
                        {compareResult.diffParts.map((part, i) => (
                          <span key={i} className={`diff-part ${part.isDifferent ? 'diff' : 'same'}`}>
                            <ChunkedAddr value={part.text} />
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="compare-diff-row">
                      <span className="diff-label">{t.compareSend}</span>
                      <div className="compare-diffs mono">
                        {compareResult.diffParts.map((part, i) => (
                          <span key={i} className={`diff-part ${part.isDifferent ? 'diff' : 'same'}`}>
                            <ChunkedAddr value={part.text} />
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Нижняя навигация */}
        <nav className="tabbar glass" aria-label="Tabs">
          <button
            className={`tab ${tab === 'check' ? 'on' : ''}`}
            onClick={() => setTab('check')}
            aria-current={tab === 'check' ? 'page' : undefined}
          >
            <CircleCheck size={19} aria-hidden="true" />
            <span>{t.tabCheck}</span>
          </button>
          <button
            className={`tab ${tab === 'book' ? 'on' : ''}`}
            onClick={() => setTab('book')}
            aria-current={tab === 'book' ? 'page' : undefined}
          >
            <BookOpen size={19} aria-hidden="true" />
            <span>{t.tabBook}</span>
          </button>
          <button
            className={`tab ${tab === 'history' ? 'on' : ''}`}
            onClick={() => setTab('history')}
            aria-current={tab === 'history' ? 'page' : undefined}
          >
            <ScrollText size={19} aria-hidden="true" />
            <span>{t.tabHistory}</span>
          </button>
          <button
            className={`tab ${tab === 'compare' ? 'on' : ''}`}
            onClick={() => setTab('compare')}
            aria-current={tab === 'compare' ? 'page' : undefined}
          >
            <GitCompareArrows size={19} aria-hidden="true" />
            <span>{t.tabCompare}</span>
          </button>
        </nav>

        {/* ПК (≥1024px): правая колонка — книга и последние проверки */}
        <aside className="side-rail" aria-label="side">
          <div className="rail-card glass">
            <h3><BookOpen size={16} aria-hidden="true" /> {t.tabBook}</h3>
            {book.length === 0 ? (
              <p className="rail-empty">{t.bookEmpty}</p>
            ) : (
              <ul className="rail-list">
                {book.slice(0, 5).map((item) => (
                  <li key={item.id} className="rail-item" title={item.address}>
                    <span className="rail-label">{item.label}</span>
                    <ChunkedAddr value={item.address} className="rail-addr mono" />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="rail-card glass">
            <h3><Clock size={16} aria-hidden="true" /> {t.recentChecks}</h3>
            {history.length === 0 ? (
              <p className="rail-empty">{t.historyEmpty}</p>
            ) : (
              <ul className="rail-list">
                {history.slice(0, 5).map((h) => (
                  <li key={h.id} className="rail-item" title={h.address}>
                    <span className={`rail-dot ${h.status}`} />
                    <span className="rail-label">{netName((h.network as CryptoNetwork) || 'auto', t)} · {t.statusText[h.status]}</span>
                    <ChunkedAddr value={h.address} className="rail-addr mono" />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>

      {/* Модалка контакта */}
      {contactForm && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal glass">
            <h2>{contactForm.editingId ? t.editContact : t.addContact}</h2>
            <label className="field">
              <span>{t.contactAddress}</span>
              <input
                className="mono"
                value={contactForm.address}
                onChange={(e) => setContactForm({ ...contactForm, address: e.target.value })}
                disabled={!!contactForm.editingId}
                inputMode="text"
                autoCapitalize="off"
                spellCheck={false}
              />
            </label>
            <label className="field">
              <span>{t.network}</span>
              <select
                value={contactForm.network}
                onChange={(e) => setContactForm({ ...contactForm, network: e.target.value as CryptoNetwork })}
              >
                <option value="auto">{t.netAuto}</option>
                <option value="bitcoin">{t.netBitcoin}</option>
                <option value="ethereum">{t.netEthereum}</option>
                <option value="tron">{t.netTron}</option>
                <option value="solana">{t.netSolana}</option>
              </select>
            </label>
            <label className="field">
              <span>{t.label}</span>
              <input
                value={contactForm.label}
                placeholder={t.labelPlaceholder}
                onChange={(e) => setContactForm({ ...contactForm, label: e.target.value })}
              />
            </label>
            {contactForm.editingId && (
              <label className="field checkbox-field">
                <input
                  type="checkbox"
                  checked={contactForm.confirmed}
                  onChange={(e) => setContactForm({ ...contactForm, confirmed: e.target.checked })}
                />
                <span>{contactForm.confirmed ? t.unconfirmRecipient : t.confirmRecipient}</span>
              </label>
            )}
            <div className="modal-actions">
              <button className="btn ghost" onClick={() => setContactForm(null)}>
                {t.cancel}
              </button>
              <button className="btn primary" onClick={saveContact}>
                {t.save}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Модалка экспорта */}
      {exportOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal glass">
            <h2>{t.exportTitle}</h2>
            <p className="modal-desc">{t.exportDesc}</p>
            <label className="field">
              <span>{t.password}</span>
              <input
                type="password"
                value={exportPassword}
                onChange={(e) => setExportPassword(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && doExport()}
              />
            </label>
            {cryptoMsg && <p className="modal-err">{cryptoMsg}</p>}
            <div className="modal-actions">
              <button className="btn ghost" onClick={() => setExportOpen(false)}>
                {t.cancel}
              </button>
              <button className="btn primary" onClick={doExport} disabled={book.length === 0}>
                {t.exportBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Модалка импорта */}
      {importOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal glass">
            <h2>{t.importTitle}</h2>
            <p className="modal-desc">{t.importDesc}</p>
            <button
              className="btn ghost file-pick"
              onClick={() => {
                setCryptoMsg(null);
                importFileRef.current?.click();
              }}
            >
              {importFile ? importFile.name : t.importPick}
            </button>
            <input
              ref={importFileRef}
              type="file"
              accept="application/json,.json"
              className="hidden-file"
              onChange={(e) => {
                const f = e.target.files?.[0];
                setImportFile(f ?? null);
                setCryptoMsg(null);
                if (f) e.target.value = '';
              }}
            />
            <label className="field">
              <span>{t.importPassword}</span>
              <input type="password" value={importPassword} onChange={(e) => { setImportPassword(e.target.value); setCryptoMsg(null); }} />
            </label>
            {cryptoMsg && <p className="modal-err">{cryptoMsg}</p>}
            <div className="modal-actions">
              <button className="btn ghost" onClick={() => { setImportOpen(false); setImportFile(null); setImportPassword(''); setCryptoMsg(null); }}>
                {t.cancel}
              </button>
              <button className="btn primary" onClick={startImport}>
                {t.importDo}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Подтверждение сохранения похожего адреса */}
      {simSaveOpen && result && result.status === 'similar' && result.matchedItem && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal glass">
            <h2>{t.saveSimilarTitle}</h2>
            <p className="modal-desc">
              {tReplace(t.saveSimilarWarn, {
                label: result.matchedItem.label,
                n: firstDiffChar(result.diffParts) || '—',
              })}
            </p>
            <div className="modal-actions">
              <button className="btn ghost" onClick={() => setSimSaveOpen(false)}>
                {t.cancel}
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  setSimSaveOpen(false);
                  openAdd({ address: input.trim(), network: result.detectedNetwork, similarConfirmed: true });
                }}
              >
                {t.saveSimilarConfirm}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR-сканер */}
      {qrOpen && (
        <QrScanner
          onResult={handleQrResult}
          onClose={() => setQrOpen(false)}
          label={t.scanQr}
          noCamera={t.qrNoCamera}
          noCameraHint={t.qrNoCameraHint}
          upload={t.qrUpload}
          fileError={t.qrFileError}
        />
      )}

      {/* Тост */}
      {toast && <div className="toast glass">{toast}</div>}
    </div>
  );
};

function netName(n: CryptoNetwork, t: (typeof TXT)['ru']): string {
  switch (n) {
    case 'bitcoin': return t.netBitcoin;
    case 'ethereum': return t.netEthereum;
    case 'tron': return t.netTron;
    case 'solana': return t.netSolana;
    default: return t.netAuto;
  }
}

export default App;
