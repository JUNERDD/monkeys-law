export function initDesk() {
  const desk = document.querySelector('.desk');
  const stage = document.querySelector('.work-stage');
  const transport = desk.querySelector('.transport');
  const title = desk.querySelector('.cue-title');
  const cueName = title.querySelector('span');
  const picker = desk.querySelector('.cue-picker');
  const trigger = picker.querySelector('.cue-picker-toggle');
  const currentNumber = trigger.querySelector('.transport-counter b');
  const total = trigger.querySelector('.transport-counter span');
  const track = picker.querySelector('.cue-track');
  const toggle = desk.querySelector('.reel-toggle');
  const action = toggle.querySelector('span');
  const controls = desk.querySelector('.reel-controls');
  const links = [...document.querySelectorAll('.work-reel a[data-frame]')];
  const images = links.map((link) => link.querySelector('img'));
  const number = (index) => String(index + 1).padStart(2, '0');
  let centered = 0;
  let playing = false;
  let open = false;

  const buttons = links.map((link, index) => {
    const button = document.createElement('button');
    const position = document.createElement('small');
    const label = document.createElement('span');
    position.textContent = number(index);
    position.setAttribute('aria-hidden', 'true');
    button.type = 'button';
    button.append(position, label);
    button.addEventListener('click', () => {
      setOpen(false, true);
      document.dispatchEvent(new CustomEvent('reel:select', { detail: link.dataset.frame }));
    });
    track.append(button);
    return button;
  });
  total.textContent = String(links.length).padStart(2, '0');

  function refresh() {
    const name = images[centered].alt;
    const zh = document.documentElement.lang.startsWith('zh');
    currentNumber.textContent = number(centered);
    const choose = zh
      ? `选片，当前第 ${centered + 1} 段，共 ${links.length} 段`
      : `Select a recording, ${centered + 1} of ${links.length}`;
    trigger.setAttribute('aria-label', choose);
    trigger.title = choose;
    cueName.textContent = name;
    title.href = '#frame/' + links[centered].dataset.frame;
    title.dataset.frame = links[centered].dataset.frame;
    title.setAttribute(
      'aria-label',
      zh ? '观看完整录像 · ' + name : 'Watch full recording · ' + name,
    );
    buttons.forEach((button, i) => {
      const label = images[i].alt;
      button.lastElementChild.textContent = label;
      links[i].title = label;
      button.setAttribute('aria-label', label);
      button.setAttribute('aria-pressed', String(i === centered));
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

  function setOpen(value, focus = false) {
    if (value === open) return;
    open = value;
    track.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    document.dispatchEvent(new CustomEvent('reel:picker', { detail: open }));
    if (open) {
      refresh();
      if (focus) buttons[centered].focus();
    } else if (focus) trigger.focus({ preventScroll: true });
  }
  trigger.addEventListener('click', (event) => setOpen(!open, event.detail === 0));
  picker.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false, true);
      return;
    }
    if (event.target === trigger && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      if (open) buttons[centered].focus();
      else setOpen(true, true);
      return;
    }
    const index = buttons.indexOf(event.target);
    if (index < 0) return;
    const columns = getComputedStyle(track).gridTemplateColumns.split(' ').length;
    const targets = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      ArrowUp: index - columns,
      ArrowDown: index + columns,
      Home: 0,
      End: buttons.length - 1,
    };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    buttons[(targets[event.key] + buttons.length) % buttons.length].focus();
  });
  picker.addEventListener('focusout', (event) => {
    if (event.relatedTarget && !picker.contains(event.relatedTarget)) setOpen(false);
  });
  document.addEventListener('pointerdown', (event) => {
    if (open && !picker.contains(event.target)) setOpen(false);
  });
  document.addEventListener('site:viewchange', ({ detail }) => {
    if (detail !== 'cinema') setOpen(false);
  });
  document.addEventListener('reel:current', ({ detail }) => {
    const i = links.findIndex((link) => link.dataset.frame === detail);
    if (i < 0) return;
    centered = i;
    stage.style.setProperty('--reel-spill', links[i].dataset.spill);
    refresh();
  });
  document.addEventListener('reel:playing', ({ detail }) => {
    playing = detail;
    refresh();
  });
  toggle.addEventListener('click', () => {
    document.dispatchEvent(new CustomEvent('reel:play', { detail: !playing }));
  });
  for (const step of controls.querySelectorAll('[data-reel-step]')) {
    step.addEventListener('click', () => {
      const i = (centered + Number(step.dataset.reelStep) + links.length) % links.length;
      document.dispatchEvent(new CustomEvent('reel:select', { detail: links[i].dataset.frame }));
    });
  }
  transport.hidden = false;
  controls.hidden = false;
  refresh();
  return refresh;
}
