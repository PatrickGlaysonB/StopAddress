import { tReplace } from '../i18n/texts';

export function timeAgo(at: number, lang: 'ru' | 'en', texts: any): string {
  const mins = Math.floor((Date.now() - at) / 60_000);
  if (mins < 1) return texts.historyTime.sec;
  if (mins < 60) return tReplace(texts.historyTime.min, { n: mins });
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return tReplace(texts.historyTime.hr, { n: hrs });
  const days = Math.floor(hrs / 24);
  return tReplace(texts.historyTime.day, { n: days });
}
