export const fighterChinese = {
  fightersTitle: '斗士档案',
  fighterPicker: '选择斗士',
  fighterSignature: '招牌技',
  bramble: '莓刃骑士',
  brambleTitle: '绯红浆果骑士',
  brambleMove: '荆刃突斩',
  brambleTechnique: '提剑突进，一记横斩撕开对手的防线。',
  voltbean: '电光豆',
  voltbeanTitle: '浓缩闪电疾行者',
  voltbeanMove: '抖动电球',
  voltbeanTechnique: '在平台间疾驰，用电球把对手逼出掩护。',
  aubergoliath: '茄巨霸',
  aubergoliathTitle: '茄子重量级摔角手',
  aubergoliathMove: '震地重砸',
  aubergoliathTechnique: '重砸地面，震飞近身对手，击碎机关。',
  peachy: '蜜桃舞姬',
  peachyTitle: '蜜桃空中杂技师',
  peachyMove: '丝带旋风',
  peachyTechnique: '用旋转的丝带卷住对手，将其抛向侧面。',
  zestlock: '青柠爆客',
  zestlockTitle: '柑橘炼金爆破手',
  zestlockMove: '弹跳酸液瓶',
  zestlockTechnique: '让酸液瓶从平台边缘弹起，封住对手的落点。',
  gilded: '镀金锁爵',
  gildedTitle: '黄金秘库诡术师',
  gildedMove: '秘库反射波',
  gildedTechnique: '张开黄金护阵，将射来的飞行道具弹回去。',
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
