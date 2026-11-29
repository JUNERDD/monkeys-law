export const fighterChinese = {
  fightersTitle: '挑一位斗士',
  fightersIntro: '六名斗士随时出战。推进战役，还能解锁四名挑战者。',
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
  const exhibit = document.querySelector('#fighters');
  const picker = exhibit.querySelector('.fighter-picker');
  const posters = [...exhibit.querySelectorAll('.fighter-poster')];
  const tallIndex = window.matchMedia('(min-width: 58rem)');

  const tabs = posters.map((poster) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = `pick-${poster.id}`;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', poster.id);
    const portrait = poster.querySelector('img').cloneNode();
    button.append(portrait, document.createElement('span'));
    poster.setAttribute('role', 'tabpanel');
    poster.setAttribute('aria-labelledby', button.id);
    poster.tabIndex = 0;
    picker.append(button);
    return button;
  });

  function select(index) {
    tabs.forEach((tab, i) => {
      const selected = i === index;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      posters[i].hidden = !selected;
    });
  }

  function updateLabels() {
    tabs.forEach((tab, i) => {
      tab.querySelector('span').textContent = posters[i].querySelector('h3').textContent;
    });
  }

  function orientIndex() {
    picker.setAttribute('aria-orientation', tallIndex.matches ? 'vertical' : 'horizontal');
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(i));
    tab.addEventListener('keydown', (event) => {
      const steps = {
        ArrowDown: tallIndex.matches ? 1 : 3,
        ArrowUp: tallIndex.matches ? -1 : -3,
        ArrowRight: 1,
        ArrowLeft: -1,
        Home: -i,
        End: tabs.length - 1 - i,
      };
      if (!Object.hasOwn(steps, event.key)) return;
      event.preventDefault();
      const next = (i + steps[event.key] + tabs.length) % tabs.length;
      select(next);
      tabs[next].focus();
    });
  });
  updateLabels();
  select(0);
  orientIndex();
  tallIndex.addEventListener('change', orientIndex);
  exhibit.dataset.interactive = '';
  picker.hidden = false;
  return updateLabels;
}
