export function initDesk() {
  const desk = document.querySelector('.desk');
  const stage = document.querySelector('.work-stage');
  const transport = desk.querySelector('.transport');
  const counter = desk.querySelector('.transport-counter');
  const title = desk.querySelector('.cue-title');
  const cueName = title.querySelector('span');
  const track = desk.querySelector('.cue-track');
  const toggle = desk.querySelector('.reel-toggle');
  const action = toggle.querySelector('span');
  const controls = desk.querySelector('.reel-controls');
  const links = [...document.querySelectorAll('.work-reel a[data-frame]')];
  const buttons = links.map((link) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.addEventListener('click', () => {
      document.dispatchEvent(new CustomEvent('reel:select', { detail: link.dataset.frame }));
    });
    track.append(button);
    return button;
  });
  let centered = links[0].dataset.frame;
  let inspected = null;
  let playing = false;

  function refresh() {
    const chosen = links.find((link) => link.dataset.frame === (inspected ?? centered)) ?? links[0];
    const name = chosen.querySelector('img').alt;
    const zh = document.documentElement.lang.startsWith('zh');
    const number = String(links.indexOf(chosen) + 1).padStart(2, '0');
    counter.textContent = number + ' / ' + String(links.length).padStart(2, '0');
    cueName.textContent = name;
    title.href = '#frame/' + chosen.dataset.frame;
    title.dataset.frame = chosen.dataset.frame;
    title.setAttribute(
      'aria-label',
      zh ? '观看完整录像 · ' + name : 'Watch full recording · ' + name,
    );
    links.forEach((link, index) => {
      const label = link.querySelector('img').alt;
      const button = buttons[index];
      button.title = label;
      button.setAttribute('aria-label', label);
      button.setAttribute('aria-pressed', String(link === chosen));
    });
    toggle.setAttribute('aria-pressed', String(playing));
    action.textContent = playing
      ? zh
        ? '暂停轮播'
        : 'Pause carousel'
      : zh
        ? '自动轮播'
        : 'Play carousel';
    toggle.title = action.textContent;
  }

  document.addEventListener('reel:current', (event) => {
    centered = event.detail;
    const frame = links.find((link) => link.dataset.frame === centered);
    if (frame) stage.style.setProperty('--reel-spill', frame.dataset.spill);
    refresh();
  });
  document.addEventListener('reel:inspect', (event) => {
    inspected = event.detail;
    refresh();
  });
  document.addEventListener('reel:playing', (event) => {
    playing = event.detail;
    refresh();
  });
  toggle.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('reel:play', { detail: !playing }));
  });
  for (const step of controls.querySelectorAll('[data-reel-step]')) {
    step.addEventListener('click', () => {
      const from = links.findIndex((link) => link.dataset.frame === centered);
      const index = (from + Number(step.dataset.reelStep) + links.length) % links.length;
      document.dispatchEvent(
        new CustomEvent('reel:select', { detail: links[index].dataset.frame }),
      );
    });
  }
  transport.hidden = false;
  controls.hidden = false;
  refresh();
  return refresh;
}
