const chinese = {
  pageTitle: '猴爪法则 Monkey’s Law | 官方网站与桌面版下载',
  socialTitle: '猴爪法则 Monkey’s Law',
  summary:
    '在《猴爪法则》的平台格斗中许愿改写规则，或与好友踏上碎冠纪元战役。下载 Windows、macOS 或 Linux 桌面版。',
  coverAlt: '金色猴爪照亮夜空，六名斗士奔过残破的石桥。',
  skip: '跳到主要内容',
  brand: '猴爪法则',
  nav: '网站导航',
  modesLink: '游戏模式',
  fightersLink: '斗士',
  downloadsLink: '下载',
  language: '语言',
  genre: '平台格斗 · 1–6 人',
  titleFirst: '猴爪',
  titleLast: '法则',
  intro: '把对手击飞出场。回合间向猴爪 AI 裁判许个愿，看看下一回合的规则会变成什么样。',
  downloadButton: '下载游戏',
  explore: '了解玩法',
  modesTitle: '游戏模式',
  arenaZoom: '放大竞技场大乱斗截图',
  arenaAlt: '四名斗士在霓虹街机顶的多层浮空平台之间交锋。',
  arenaType: '竞技对战 · 1–6 人',
  arenaTitle: '竞技场大乱斗',
  arenaCopy:
    '跃上可破坏的平台，把对手击飞出场。在开启实时 AI 的在线房间里，猴爪裁判可能让全场进入低重力，也可能让铁砧从天而降，砸穿脚下的桥。',
  storyZoom: '放大剧情战役截图',
  storyAlt: '莓刃骑士和两名队友在王冠堡垒庭院的信标旁迎战。',
  storyType: '单人或合作 · 1–6 人',
  storyTitle: '碎冠纪元',
  storyCopy:
    '从王冠堡垒出发，独自或与好友一起横穿王国。在 20 个主线章节和 10 个支线任务中搜寻遗物，迎战各地的首领。',
  fightersTitle: '认识斗士',
  fightersIntro: '六名初始斗士各有一招看家本领。推进战役，还能解锁四名挑战者。',
  bramble: '莓刃骑士',
  brambleMove: '荆刃突斩',
  voltbean: '电光豆',
  voltbeanMove: '抖动电球',
  aubergoliath: '茄巨霸',
  aubergoliathMove: '震地重砸',
  peachy: '蜜桃舞姬',
  peachyMove: '丝带旋风',
  zestlock: '青柠爆客',
  zestlockMove: '弹跳酸液瓶',
  gilded: '镀金锁爵',
  gildedMove: '秘库反射波',
  downloadTitle: '下载游戏',
  downloadCopy:
    '将《猴爪法则》安装到电脑上，即可使用内置规则离线单人游玩，也可以创建在线房间，邀请好友加入。',
  macDetails: 'Apple 芯片（ARM64）· DMG',
  back: '返回顶部',
  close: '关闭截图',
};

const fields = { copy: null, label: 'aria-label', alt: 'alt', meta: 'content' };
const localizedElements = Object.entries(fields).flatMap(([field, attribute]) =>
  Array.from(document.querySelectorAll(`[data-${field}]`), (element) => ({
    element,
    attribute,
    english: attribute ? element.getAttribute(attribute) : element.textContent,
    chinese: chinese[element.dataset[field]],
  })),
);

const languageButtons = document.querySelectorAll('[data-language]');
const storageKey = 'monkeys-law:site:locale';
const address = new URL(window.location.href);
const viewer = document.getElementById('viewer');
const viewerImage = document.getElementById('viewer-image');
let enlargedLink = null;

function supportedLanguage(value) {
  const language = value?.toLowerCase().split(/[-_]/, 1)[0];
  if (language === 'zh') return 'zh-CN';
  if (language === 'en') return 'en';
  return null;
}

function savedLanguage() {
  try {
    return supportedLanguage(window.localStorage.getItem(storageKey));
  } catch {
    return null;
  }
}

let chosenLanguage =
  supportedLanguage(address.searchParams.get('lang')) ??
  supportedLanguage(address.searchParams.get('locale')) ??
  savedLanguage();

function updateScreenshot() {
  if (!enlargedLink) return;
  const thumbnail = enlargedLink.querySelector('img');
  viewerImage.src = enlargedLink.href;
  viewerImage.alt = thumbnail.alt;
  document.getElementById('viewer-title').textContent = enlargedLink
    .closest('article')
    .querySelector('h3').textContent;
}

function applyLanguage() {
  const preferences = [...(navigator.languages ?? []), navigator.language];
  const active = chosenLanguage ?? preferences.map(supportedLanguage).find(Boolean) ?? 'en';
  document.documentElement.lang = active;
  for (const entry of localizedElements) {
    const value = active === 'zh-CN' ? entry.chinese : entry.english;
    if (entry.attribute) entry.element.setAttribute(entry.attribute, value);
    else entry.element.textContent = value;
  }
  for (const button of languageButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.language === active));
  }
  updateScreenshot();
}

for (const button of languageButtons) {
  button.addEventListener('click', () => {
    chosenLanguage = button.dataset.language;
    try {
      window.localStorage.setItem(storageKey, chosenLanguage);
    } catch {
      // The current page still remembers a selection when browser storage is unavailable.
    }
    const current = new URL(window.location.href);
    if (current.searchParams.has('lang') || current.searchParams.has('locale')) {
      current.searchParams.delete('locale');
      current.searchParams.set('lang', chosenLanguage);
      window.history.replaceState(window.history.state, '', current);
    }
    applyLanguage();
  });
}

applyLanguage();
document.querySelector('.languages').hidden = false;
window.addEventListener('languagechange', applyLanguage);

if (typeof viewer.showModal === 'function') {
  for (const link of document.querySelectorAll('.screenshot')) {
    link.addEventListener('click', (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      event.preventDefault();
      enlargedLink = link;
      updateScreenshot();
      viewer.showModal();
    });
  }
  document.getElementById('close-viewer').addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', (event) => {
    if (event.target !== viewer) return;
    const bounds = viewer.getBoundingClientRect();
    if (
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom
    ) {
      viewer.close();
    }
  });
  viewer.addEventListener('close', () => {
    enlargedLink?.focus({ preventScroll: true });
    enlargedLink = null;
  });
}
