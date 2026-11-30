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

// Each bilingual field becomes a pair of attributes the viewer reads in the visitor's language.
function bilingual(name: string, [en, zh]: readonly [string, string]) {
  return `data-${name}-en="${escapeText(en)}" data-${name}-zh="${escapeText(zh)}"`;
}

// Every reel frame carries what the full-recording viewer shows when it is opened.
function frame(clip: Recording) {
  const [title, titleZh] = clip.title.map(escapeText);
  const videoVersion = clip.mediaVersion === undefined ? '' : `?v=${clip.mediaVersion}`;
  const stillVersion = clip.mediaVersion ?? 5;
  const facts = [
    bilingual('kind', kinds[clip.kind]),
    bilingual('caption', clip.caption),
    bilingual('place', clip.place),
    bilingual('mode', clip.mode),
  ].join(' ');
  return `<a class="reel-frame" href="/site/clips/${clip.slug}.mp4${videoVersion}" data-frame="${clip.slug}" data-cell="${clip.cell}" data-category="${clip.kind}" data-duration="${clip.duration}"${clip.audio ? ' data-audio="true"' : ''} data-poster="/site/posters/${clip.slug}.webp?v=${stillVersion}" ${facts}>
  <img src="/site/plates/${clip.slug}.webp?v=${stillVersion}" width="800" height="450" alt="${title}" data-zh-alt="${titleZh}" loading="lazy" decoding="async" draggable="false" />
</a>`;
}

const reel = recordings.map(frame).join('\n');

export function renderRecordings(html: string) {
  return html.replace('<!-- recordings:reel -->', () => reel);
}
