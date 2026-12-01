import { initCrest } from './crest.js?v=5';
import { initDownload } from './download.js?v=1';
import { initPresentation } from './presentation.js?v=12';
import { initReel } from './reel.js?v=17';
import { initViewer } from './viewer.js?v=5';
import { initScrollAreas } from './scroll-area.js?v=2';

const fields = [
  ['[data-zh]', 'zh', null],
  ['[data-zh-label]', 'zhLabel', 'aria-label'],
  ['[data-zh-alt]', 'zhAlt', 'alt'],
  ['[data-zh-content]', 'zhContent', 'content'],
];

const entries = fields.flatMap(([selector, key, attribute]) =>
  Array.from(document.querySelectorAll(selector), (element) => ({
    element,
    attribute,
    en: attribute ? element.getAttribute(attribute) : element.textContent,
    zh: element.dataset[key],
  })),
);

function supported(value) {
  const prefix = value?.toLowerCase().split(/[-_]/, 1)[0];
  if (prefix === 'zh') return 'zh-CN';
  if (prefix === 'en') return 'en';
  return null;
}

// The page follows the browser's languages; ?lang= or ?locale= pins one for shared links.
const address = new URL(location.href);
const requested =
  supported(address.searchParams.get('lang')) ?? supported(address.searchParams.get('locale'));

// The reel comes first so a shared #frame/ link can park the drum on its recording.
initPresentation();
const refreshReel = initReel();
const refreshViewer = initViewer();
initDownload();
initCrest();

function applyLanguage() {
  const preferred = [...(navigator.languages ?? []), navigator.language];
  const locale = requested ?? preferred.map(supported).find(Boolean) ?? 'en';
  document.documentElement.lang = locale;
  for (const entry of entries) {
    const value = locale === 'zh-CN' ? entry.zh : entry.en;
    if (value == null) continue;
    if (entry.attribute) entry.element.setAttribute(entry.attribute, value);
    else entry.element.textContent = value;
  }
  refreshViewer();
  refreshReel();
}

const refreshScrollAreas = initScrollAreas();
applyLanguage();
refreshScrollAreas();
window.addEventListener('languagechange', applyLanguage);
