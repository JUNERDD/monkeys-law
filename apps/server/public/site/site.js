import { initPresentation } from './presentation.js?v=8';
import { initReel } from './reel.js?v=8';
import { initAtlas } from './atlas.js?v=5';
import { initGallery } from './gallery.js?v=5';
import { fighterChinese, initFighters } from './fighters.js?v=5';
import { initNavigation, initFilm } from './navigation.js?v=7';
import { initWishes, wishChinese } from './wishes.js?v=5';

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
for (const link of document.querySelectorAll('.reel-frame')) {
  link.href = '#frame/' + link.dataset.frame;
}
initPresentation();
let refreshReel;
document.addEventListener('site:viewchange', ({ detail }) => {
  if (detail === 'cinema' && !refreshReel) refreshReel = initReel();
  else refreshReel?.();
});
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
  refreshReel?.();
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
// Hide inactive pages before measuring their translated text and requesting fonts.
initNavigation();
applyLanguage();
window.addEventListener('languagechange', applyLanguage);
for (const group of document.querySelectorAll('.languages')) group.hidden = false;
