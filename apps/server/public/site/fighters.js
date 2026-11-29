export const fighterChinese = {
  fightersTitle: '斗士档案',
  fightersIntro: '认识六名初始斗士，看看每个人在擂台上的拿手招式。',
  fighterPicker: '选择斗士',
  fighterSignature: '招牌技',
  bramble: '莓刃骑士',
  brambleTitle: '绯红浆果骑士',
  brambleMove: '荆刃突斩',
  brambleTechnique: '提起荆棘剑向前突进，一记横斩撕开对手的防线。',
  voltbean: '电光豆',
  voltbeanTitle: '浓缩闪电疾行者',
  voltbeanMove: '抖动电球',
  voltbeanTechnique: '疾驰时射出高速电球，把另一座平台上的对手也逼出掩护。',
  aubergoliath: '茄巨霸',
  aubergoliathTitle: '茄子重量级摔角手',
  aubergoliathMove: '震地重砸',
  aubergoliathTechnique: '顶着攻击砸向地面，将身旁的斗士震上天，连周围的易碎机关也一起击破。',
  peachy: '蜜桃舞姬',
  peachyTitle: '蜜桃空中杂技师',
  peachyMove: '丝带旋风',
  peachyTechnique: '甩动丝带将对手挑到半空，一圈接一圈，把对手卷向擂台另一侧。',
  zestlock: '青柠爆客',
  zestlockTitle: '柑橘炼金爆破手',
  zestlockMove: '弹跳酸液瓶',
  zestlockTechnique: '把炼金烧瓶抛向平台边缘，让弹跳的酸液瓶堵住对手的落点。',
  gilded: '镀金锁爵',
  gildedTitle: '黄金秘库诡术师',
  gildedMove: '秘库反射波',
  gildedTechnique: '在弹幕逼近时张开黄金护阵，将飞行道具反射回发射者身上。',
};

export function initFighters() {
  const exhibit = document.getElementById('fighters');
  const picker = exhibit.querySelector('.fighter-picker');
  const profiles = [...exhibit.querySelectorAll('.fighter-poster')];
  const tabs = profiles.map((profile) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.id = `pick-${profile.id}`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', profile.id);
    profile.setAttribute('role', 'tabpanel');
    profile.setAttribute('aria-labelledby', tab.id);
    profile.tabIndex = 0;
    picker.append(tab);
    return tab;
  });
  let selected = 0;

  function keepTabVisible() {
    const bounds = picker.getBoundingClientRect();
    if (!bounds.width) return;
    const tab = tabs[selected].getBoundingClientRect();
    if (tab.left < bounds.left) picker.scrollLeft += tab.left - bounds.left;
    else if (tab.right > bounds.right) picker.scrollLeft += tab.right - bounds.right;
  }

  function select(index) {
    selected = index;
    tabs.forEach((tab, i) => {
      const active = i === index;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      profiles[i].hidden = !active;
    });
    keepTabVisible();
  }

  function refresh() {
    tabs.forEach((tab, i) => {
      tab.textContent = profiles[i].querySelector('h3').textContent;
    });
    keepTabVisible();
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(i));
    tab.addEventListener('keydown', (event) => {
      const next = {
        ArrowRight: (i + 1) % tabs.length,
        ArrowLeft: (i + tabs.length - 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(next);
      tabs[next].focus({ preventScroll: true });
    });
  });

  picker.hidden = false;
  refresh();
  select(0);
  window.addEventListener('resize', keepTabVisible, { passive: true });
  document.addEventListener('site:viewchange', (event) => {
    if (event.detail !== 'fighters') return;
    const anchor = profiles.findIndex((profile) => `#${profile.id}` === location.hash);
    if (anchor !== -1) select(anchor);
    else keepTabVisible();
  });
  return refresh;
}
