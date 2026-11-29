export const wishChinese = {
  wishHeading: '许愿台',
  wishIntro: '选一个愿望，看看裁判如何把它施加给场上所有人。这三条判例均来自游戏的内置牌组。',
  wishLegend: '选择一个愿望',
  wishMoon: '让我跳得更高。',
  wishAnvils: '给我来点空中支援。',
  wishPinball: '别让我掉出擂台。',
  wishStamp: '猴爪裁决',
  wishReplay: '重播',
  wishMoonTitle: '月球弹跳狂潮',
  wishMoonText:
    '全场重力减弱，每位斗士都能跳得更高。飘到场边时，对手只需再补一击，就能把你打出擂台。',
  wishAnvilsTitle: '天降铁砧雨',
  wishAnvilsText: '铁砧从天而降，可能一击砸断你和对手脚下的桥。',
  wishPinballTitle: '弹球牢笼护墙',
  wishPinballText: '护墙把斗士弹回场内。碰到四枚弹柱中的任何一枚，就会被弹向擂台另一侧。',
};

const bouts = {
  moon: {
    bramble: ['translate(-28%, 98%) rotate(12deg)', 'translate(7%, -15%) rotate(-9deg)', 'none'],
    volt: ['translate(16%, 28%)', 'translate(-10%, -85%) rotate(15deg)', 'none'],
    duration: 1450,
  },
  anvils: {
    bramble: ['translateX(68%)', 'translateX(60%)', 'translate(-8%, -16%) rotate(-11deg)', 'none'],
    volt: ['translateX(-50%)', 'translateX(-35%)', 'translate(9%, -21%) rotate(18deg)', 'none'],
    duration: 1000,
  },
  pinball: {
    bramble: [
      'translate(150%, 35%) rotate(95deg)',
      'translate(-47%, 10%) rotate(-35deg)',
      'translate(52%, -34%) rotate(32deg)',
      'none',
    ],
    volt: [
      'translate(-135%, -35%) rotate(-72deg)',
      'translate(54%, 4%) rotate(27deg)',
      'translate(-42%, 18%) rotate(-26deg)',
      'none',
    ],
    duration: 1250,
  },
};

export function initWishes() {
  const exhibit = document.getElementById('wishes');
  const scene = exhibit.querySelector('.wish-scene');
  if (typeof scene.animate !== 'function') return;

  const replay = exhibit.querySelector('.wish-replay');
  const bramble = scene.querySelector('.wish-bramble');
  const volt = scene.querySelector('.wish-volt');
  const anvils = [...scene.querySelectorAll('.wish-drop')];
  const bumpers = [...scene.querySelectorAll('.wish-bumper')];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const animations = [];

  function stop() {
    for (const animation of animations) animation.cancel();
    animations.length = 0;
  }

  function animate(element, transform, duration, delay = 0, easing = 'ease-in-out') {
    animations.push(element.animate({ transform }, { duration, delay, fill: 'backwards', easing }));
  }

  function play() {
    stop();
    if (reduced.matches) return;

    const rule = exhibit.querySelector('input:checked').value;
    const bout = bouts[rule];
    animate(bramble, bout.bramble, bout.duration);
    animate(volt, bout.volt, bout.duration, 110);
    if (rule === 'anvils') {
      for (const [index, prop] of anvils.entries()) {
        animate(
          prop,
          ['translateY(-460%) rotate(-14deg)', 'none'],
          540,
          110 + index * 110,
          'ease-in',
        );
      }
    }
    if (rule === 'pinball') {
      for (const [index, prop] of bumpers.entries()) {
        animate(
          prop,
          ['scale(1)', 'scale(0.7)', 'scale(1.16)', 'scale(1)'],
          260,
          140 + index * 215,
        );
      }
    }
  }

  replay.hidden = false;
  replay.addEventListener('click', play);
  exhibit.querySelector('.wish-options').addEventListener('change', play);
  reduced.addEventListener('change', stop);
  document.addEventListener('site:viewchange', (event) => {
    if (event.detail !== 'wishes') stop();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
}
