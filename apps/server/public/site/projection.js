const features = [
  {
    art: 'arcade',
    shot: 'arcade-hammer',
    copy: {
      genre: ['Platform fighter · Arena brawl', '平台格斗 · 擂台大乱斗'],
      title: ['Neon Arcade', '霓虹街机顶'],
      intro: [
        'Leap between rooftops and beat your rivals to the Crownfall Hammer.',
        '在屋顶之间飞身换位，抢在对手前拿到碎冠重锤。',
      ],
      chapter: ['Four-player bout', '四人对局'],
      credit: ['Crownfall Hammer', '碎冠重锤'],
    },
  },
  {
    art: 'foundry',
    shot: 'foundry-boss',
    copy: {
      genre: ['Story campaign · Three-player co-op', '剧情战役 · 三人合作'],
      title: ['Magma Foundry', '熔岩锻炉'],
      intro: [
        'Fight through the foundry together. Cinder Ignis awaits on the furnace floor.',
        '和队友一路打进熔炉深处。锻炉主伊格尼斯正在炉前等你们。',
      ],
      chapter: ['Chapter IX', '第九章'],
      credit: ['Forgemaster Cinder Ignis', '余烬锻炉主·伊格尼斯'],
    },
  },
];

export function initProjection() {
  const controls = document.querySelector('.screen .projection');
  if (!controls) return () => {};
  const screen = controls.closest('.screen');
  const source = screen.querySelector('.screen-image source');
  const image = screen.querySelector('.screen-image img');
  const link = screen.querySelector('.screen-credit a');
  const counter = controls.querySelector('.projection-count');
  const fields = {
    genre: screen.querySelector('.screen-genre'),
    title: screen.querySelector('#game-title'),
    intro: screen.querySelector('.screen-intro'),
    chapter: screen.querySelector('.credit-chapter'),
    credit: link.querySelector('span'),
  };
  const original = {
    desktop: image.getAttribute('src'),
    mobile: source.getAttribute('srcset'),
    shot: link.dataset.openShot,
    href: link.getAttribute('href'),
    copy: Object.fromEntries(
      Object.entries(fields).map(([name, node]) => [
        name,
        [node.textContent.trim(), node.dataset.zh],
      ]),
    ),
  };
  const scenes = [
    original,
    ...features.map(({ art, shot, copy }) => ({
      desktop: `/site/art/${art}-projection.webp`,
      mobile: `/site/art/${art}-pocket.webp`,
      href: `/site/stills/${shot}.webp`,
      shot,
      copy,
    })),
  ];
  let current = 0;

  function refresh() {
    const chinese = document.documentElement.lang.startsWith('zh');
    const copy = scenes[current].copy;
    for (const [name, node] of Object.entries(fields)) {
      node.textContent = copy[name][chinese ? 1 : 0];
    }
    const title = fields.title.textContent;
    counter.setAttribute(
      'aria-label',
      chinese
        ? `第 ${current + 1} 幕，共 ${scenes.length} 幕，${title}`
        : `Scene ${current + 1} of ${scenes.length}, ${title}`,
    );
  }

  function step(direction) {
    current = (current + direction + scenes.length) % scenes.length;
    const scene = scenes[current];
    source.srcset = scene.mobile;
    image.src = scene.desktop;
    link.href = scene.href;
    link.dataset.openShot = scene.shot;
    counter.textContent = `${String(current + 1).padStart(2, '0')} / ${String(scenes.length).padStart(2, '0')}`;
    refresh();
  }

  for (const button of controls.querySelectorAll('[data-reel-step]')) {
    button.addEventListener('click', () => step(Number(button.dataset.reelStep)));
  }
  controls.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    step(event.key === 'ArrowLeft' ? -1 : 1);
  });
  counter.setAttribute('role', 'status');
  counter.setAttribute('aria-atomic', 'true');
  controls.hidden = false;
  screen.classList.add('has-projection');
  refresh();
  return refresh;
}
