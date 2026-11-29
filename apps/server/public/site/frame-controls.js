function time(seconds) {
  const whole = Math.floor(Number.isFinite(seconds) ? seconds : 0);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export function initPlayerControls(film) {
  const screen = film.closest('.frame-screen');
  const controls = screen.querySelector('.player-controls');
  const toggle = controls.querySelector('[data-player="toggle"]');
  const sound = controls.querySelector('[data-player="sound"]');
  const fullscreen = controls.querySelector('[data-player="fullscreen"]');
  const seek = controls.querySelector('input');
  const timeLabel = controls.querySelector('.player-time');
  let recordedDuration = 0;

  function label(button, en, zh) {
    const text = document.documentElement.lang.startsWith('zh') ? zh : en;
    button.setAttribute('aria-label', text);
    button.title = text;
  }
  function updateActions() {
    if (film.paused) label(toggle, 'Play recording', '播放录像');
    else label(toggle, 'Pause recording', '暂停录像');
    toggle.classList.toggle('is-playing', !film.paused);
    screen.classList.toggle('is-paused', film.paused);
    sound.setAttribute('aria-pressed', String(!film.muted));
    if (document.fullscreenElement === screen) label(fullscreen, 'Exit full screen', '退出全屏');
    else label(fullscreen, 'Full screen', '全屏播放');
  }
  function updateTime() {
    const loaded = Number.isFinite(film.duration);
    const duration = loaded ? film.duration : recordedDuration;
    seek.disabled = !loaded;
    seek.max = String(duration);
    seek.value = String(film.currentTime);
    const progress = duration > 0 ? Math.min(100, (film.currentTime / duration) * 100) : 0;
    seek.style.setProperty('--progress', `${progress}%`);
    const text = `${time(film.currentTime)} / ${time(duration)}`;
    timeLabel.textContent = text;
    seek.setAttribute('aria-valuetext', text);
  }
  function togglePlay() {
    if (film.paused) film.play().catch(() => {});
    else film.pause();
  }
  toggle.addEventListener('click', togglePlay);
  film.addEventListener('click', togglePlay);
  sound.addEventListener('click', () => {
    film.muted = !film.muted;
  });
  seek.addEventListener('input', () => {
    if (Number.isFinite(film.duration)) film.currentTime = seek.valueAsNumber;
  });
  fullscreen.hidden = !document.fullscreenEnabled && !film.webkitEnterFullscreen;
  fullscreen.addEventListener('click', () => {
    if (document.fullscreenElement === screen) document.exitFullscreen().catch(() => {});
    else if (document.fullscreenEnabled) screen.requestFullscreen().catch(() => {});
    else film.webkitEnterFullscreen();
  });
  for (const name of ['timeupdate', 'durationchange', 'emptied'])
    film.addEventListener(name, updateTime);
  for (const name of ['play', 'pause', 'volumechange']) film.addEventListener(name, updateActions);
  document.addEventListener('fullscreenchange', updateActions);
  film.controls = false;
  controls.hidden = false;
  return (hasAudio, duration) => {
    recordedDuration = duration;
    sound.hidden = !hasAudio;
    updateTime();
    updateActions();
  };
}
