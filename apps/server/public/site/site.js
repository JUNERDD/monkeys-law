import { initProjection } from './projection.js?v=3';
import { initAtlas } from './atlas.js?v=3';
import { initGallery } from './gallery.js?v=3';
import { fighterChinese, initFighters } from './fighters.js';
import { initNavigation, initFilm } from './navigation.js?v=3';
import { initWishes, wishChinese } from './wishes.js';

const dictionary = { ...fighterChinese, ...wishChinese };
const fields = [
  ['[data-zh], [data-copy]', 'zh', 'copy', null],
  ['[data-zh-label], [data-label]', 'zhLabel', 'label', 'aria-label'],
  ['[data-zh-alt]', 'zhAlt', null, 'alt'],
  ['[data-zh-content]', 'zhContent', null, 'content'],
];

const entries = fields.flatMap(([selector, literal, key, attribute]) =>
  Array.from(document.querySelectorAll(selector), (element) => ({
    element,
    attribute,
    en: attribute ? element.getAttribute(attribute) : element.textContent,
    zh: element.dataset[literal] ?? dictionary[element.dataset[key]],
  })),
);
const storageKey = 'monkeys-law:site:locale';
const choices = document.querySelectorAll('[data-language]');

function supported(value) {
  const prefix = value?.toLowerCase().split(/[-_]/, 1)[0];
  if (prefix === 'zh') return 'zh-CN';
  if (prefix === 'en') return 'en';
  return null;
}

function savedLocale() {
  try {
    return supported(localStorage.getItem(storageKey));
  } catch {
    return null;
  }
}

const address = new URL(location.href);
let selected =
  supported(address.searchParams.get('lang')) ??
  supported(address.searchParams.get('locale')) ??
  savedLocale();
const refreshFighters = initFighters();
initWishes();
const refreshGallery = initGallery();
const refreshAtlas = initAtlas();
const refreshProjection = initProjection();
initFilm();

function applyLanguage() {
  const preferred = [...(navigator.languages ?? []), navigator.language];
  const locale = selected ?? preferred.map(supported).find(Boolean) ?? 'en';
  document.documentElement.lang = locale;
  for (const entry of entries) {
    const value = locale === 'zh-CN' ? entry.zh : entry.en;
    if (value == null) continue;
    if (entry.attribute) entry.element.setAttribute(entry.attribute, value);
    else entry.element.textContent = value;
  }
  for (const button of choices) {
    button.setAttribute('aria-pressed', String(button.dataset.language === locale));
  }
  refreshFighters();
  refreshGallery();
  refreshAtlas();
  refreshProjection();
}

for (const button of choices) {
  button.addEventListener('click', () => {
    selected = button.dataset.language;
    try {
      localStorage.setItem(storageKey, selected);
    } catch {
      // Storage is optional for the current visit.
    }
    const current = new URL(location.href);
    if (current.searchParams.has('lang') || current.searchParams.has('locale')) {
      current.searchParams.delete('locale');
      current.searchParams.set('lang', selected);
      history.replaceState(history.state, '', current);
    }
    applyLanguage();
  });
}
applyLanguage();
window.addEventListener('languagechange', applyLanguage);
document.querySelector('.languages').hidden = false;
initNavigation();
