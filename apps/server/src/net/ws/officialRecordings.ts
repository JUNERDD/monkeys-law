import { recordings, type Recording } from './recordingCatalog.js';

const kinds = {
  arena: ['Arena', '竞技'],
  campaign: ['Campaign', '战役'],
  journey: ['Journey', '旅途'],
} as const;

function escapeText(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function plate(clip: Recording, reel = false) {
  const [en, zh] = (reel ? clip.title : clip.caption).map(escapeText);
  return `<img src="/site/plates/${clip.slug}.webp?v=5" width="800" height="450" alt="${en}" data-zh-alt="${zh}" loading="lazy" decoding="async" draggable="false" />`;
}

function labels(clip: Recording) {
  const [en, zh] = clip.title.map(escapeText);
  const [kind, kindZh] = kinds[clip.kind];
  return `<span class="gallery-name" data-zh="${zh}">${en}</span><small class="gallery-kind" data-zh="${kindZh}">${kind}</small>`;
}

const reel = recordings
  .map(
    (
      clip,
    ) => `<a class="reel-frame" href="/site/clips/${clip.slug}.mp4" data-frame="${clip.slug}" data-cell="${clip.cell}" data-spill="${clip.spill}">
  ${plate(clip, true)}
  <img class="reel-facet" src="/site/plates/${clip.slug}.webp?v=5" width="800" height="450" alt="" aria-hidden="true" loading="lazy" decoding="async" draggable="false" />
</a>`,
  )
  .join('\n');

const gallery = recordings
  .map((clip) => {
    const [place, placeZh] = clip.place.map(escapeText);
    const [mode, modeZh] = clip.mode.map(escapeText);
    const posterDir = clip.archiveStill ? 'posters' : 'stills';
    return `<a class="gallery-shot" data-frame="${clip.slug}" href="/site/clips/${clip.slug}.mp4" data-category="${clip.kind}" data-duration="${clip.duration}"${clip.audio ? ' data-audio="true"' : ''} data-still="${clip.archiveStill ?? clip.slug}" data-poster="/site/${posterDir}/${clip.slug}.webp?v=5" data-place-en="${place}" data-place-zh="${placeZh}" data-mode="${mode}" data-mode-zh="${modeZh}">
    <figure><span class="index-plate">${plate(clip)}</span><figcaption>${labels(clip)}</figcaption></figure>
  </a>`;
  })
  .join('\n');

const stills = recordings
  .filter((clip) => !clip.archiveStill)
  .map(
    (
      clip,
    ) => `<a class="archive-shot" data-open-shot="${clip.slug}" href="/site/stills/${clip.slug}.webp">
  ${plate(clip)}${labels(clip)}
</a>`,
  )
  .join('\n');

export function renderRecordings(html: string) {
  return html
    .replace('<!-- recordings:reel -->', () => reel)
    .replace('<!-- recordings:gallery -->', () => gallery)
    .replace('<!-- recordings:stills -->', () => stills);
}
