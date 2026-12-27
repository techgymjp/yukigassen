// docs/store/text/<言語>.txt から、Google Play に登録する掲載文とリリースノートを作る。 node scripts/store-text.mjs
// 1行目 アプリ名、2行目 簡単な説明、3行目 リリースノート、4〜9行目 画像の見出し、--- の後が詳しい説明。{yard} などはゲーム内の言葉に置きかわる
import fs from 'node:fs';
import { LANGS, text } from '../src/i18n.js';
export const CODES = { ja: 'ja-JP', en: 'en-US', es: 'es-ES', pt: 'pt-BR', de: 'de-DE', fr: 'fr-FR', it: 'it-IT', ko: 'ko-KR', 'zh-Hant': 'zh-TW', id: 'id', ru: 'ru-RU', vi: 'vi', tr: 'tr-TR', th: 'th', ar: 'ar', hi: 'hi-IN', bn: 'bn-BD', ur: 'ur', sw: 'sw', ta: 'ta-IN' };
export function read(lang) {
  const raw = fs.readFileSync(new URL(`../docs/store/text/${lang}.txt`, import.meta.url), 'utf8'), at = raw.indexOf('\n---\n'), head = raw.slice(0, at).split('\n'), t = text(lang);
  const full = raw.slice(at + 5).trim().replace(/\{(\w+)\}/g, (_, k) => { if (!t[k]) throw new Error(`${lang}: ${k} がない`); return t[k]; });
  return { title: head[0], short: head[1], notes: head[2], heads: head.slice(3), full };
}
if (process.argv[1].endsWith('store-text.mjs')) {
  const listings = {}, notes = {}; let bad = 0;
  for (const l of LANGS) {
    const s = read(l), n = [s.title.length, s.short.length, s.full.length], code = CODES[l];
    const ng = [n[0] > 30 && '名前が長い', n[1] > 80 && '簡単な説明が長い', (n[2] < 3000 || n[2] > 4000) && '詳しい説明は3000〜4000字', s.notes.length > 500 && 'ノートが長い', s.heads.length !== 6 && '見出しは6つ'].filter(Boolean);
    console.log(code.padEnd(6), n.join(' / '), ng.join('、')); bad += ng.length;
    listings[code] = { title: s.title, short: s.short, full: s.full }; notes[code] = s.notes;
  }
  if (bad) process.exit(1);
  fs.mkdirSync('docs/store/listings', { recursive: true });
  fs.writeFileSync('docs/store/listings/listings.json', JSON.stringify(listings, null, 2) + '\n');
  fs.writeFileSync('docs/store/release-notes.json', JSON.stringify(notes, null, 2) + '\n');
}
