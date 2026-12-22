import { pl } from './pl';
import { en } from './en';

export type Lang = 'pl' | 'en';
export type Section = { h: string; p?: string[]; ul?: string[] };
export type PageKey = 'about' | 'tribute' | 'author' | 'changelog' | 'addons' | 'community' | 'privacy' | 'license' | 'press';
export const PAGE_KEYS: PageKey[] = ['about', 'tribute', 'author', 'changelog', 'addons', 'community', 'privacy', 'license', 'press'];

export const dict = { pl, en };
export const t = (lang: Lang) => dict[lang];

/** a file or a page of the site, wherever the site stands (GitHub Pages: /name-of-the-repository/) */
export const at = (path: string): string => `${import.meta.env.BASE_URL.replace(/\/$/, '')}${path}`;
/** the page with the game in it */
export const playHref = (lang: Lang): string => at(lang === 'pl' ? '/graj/' : '/en/play/');

export function href(lang: Lang, key?: PageKey) {
  const base = at(lang === 'pl' ? '/' : '/en/');
  return key ? `${base}${dict[lang].slugs[key]}/` : base;
}
