export const STUDIO_TEMPLATES = ['Quick Recipe', 'Step-by-Step', 'Traditional Story', 'Meal Prep', 'Minimal'];

const VIDEO_URL = /^\/api\/media\/videos\/[a-z0-9-]{8,80}\.(mp4|mov|webm)$/;
const PHOTO_URL = /^\/photos\/[a-z0-9-]+\.(jpg|jpeg|png|webp)$/;
export const COVER_SECONDS = 2.5;

export function recipeCover(image) {
  const photo = String(image || '').trim();
  return PHOTO_URL.test(photo) ? photo : '';
}

export function shotChecklist(recipe) {
  const title = String(recipe?.title || '').trim();
  const foods = [...new Set((recipe?.ingredients || []).map((item) => String(item?.name || '').trim()).filter(Boolean))].slice(0, 8);
  const steps = (recipe?.steps || []).map((step) => String(step || '').trim()).filter(Boolean).slice(0, 8);
  const shots = [{ id: 'intro', prompt: title ? `Introduce ${title}.` : 'Introduce the dish.' }];
  if (foods.length) shots.push({ id: 'ingredients', prompt: `Show the ingredients you listed: ${foods.join(', ')}.` });
  steps.forEach((step, index) => shots.push({ id: `step-${index}`, prompt: step }));
  shots.push({ id: 'finish', prompt: title ? `Show the finished ${title}.` : 'Show the finished dish.' });
  return shots;
}

export function splitClip(clip, at) {
  const point = Number(at);
  if (!(point > Number(clip.start) + 0.2 && point < Number(clip.end) - 0.2)) {
    throw new Error('Choose a split point inside the clip, away from the ends.');
  }
  return [
    { ...clip, id: `${clip.id}-a`, end: point },
    { ...clip, id: `${clip.id}-b`, start: point },
  ];
}

export function filmLabels(recipe, seconds) {
  const total = Number(seconds);
  if (!(total >= 1) || !recipe) return [];
  const title = String(recipe.title || '').trim();
  const foods = (recipe.ingredients || []).slice(0, 4).map((item) => [item.amount, item.unit, item.name].filter(Boolean).join(' ')).filter(Boolean);
  const steps = (recipe.steps || []).map((step) => String(step || '').trim()).filter(Boolean).slice(0, 4);
  const cards = [];
  if (title) cards.push({ kind: 'title', text: title.slice(0, 80), start: 0, end: Number(Math.min(2.5, total).toFixed(2)) });
  const body = [
    ...foods.map((text) => ({ kind: 'ingredient', text: text.slice(0, 80) })),
    ...steps.map((text, index) => ({ kind: 'step', text: `Step ${index + 1} · ${text}`.slice(0, 80) })),
  ];
  const startAt = Math.min(2.5, total);
  const span = body.length ? Math.max(0.4, (total - startAt) / body.length) : 0;
  body.forEach((card, index) => {
    const start = startAt + index * span;
    const end = Math.min(total, start + span);
    if (end - start >= 0.4) cards.push({ ...card, start: Number(start.toFixed(2)), end: Number(end.toFixed(2)) });
  });
  return cards.slice(0, 8);
}

export function autoEdit(clips, recipe, template) {
  const chosen = STUDIO_TEMPLATES.includes(template) ? template : 'Quick Recipe';
  const steps = (recipe?.steps || []).map((step) => String(step || '').trim()).filter(Boolean);
  return {
    template: chosen,
    clips: clips.map((clip, index) => ({ ...clip, label: steps[index] || clip.label || `Clip ${index + 1}` })),
    steps: chosen === 'Minimal' ? [] : steps,
    note: 'Auto Edit keeps your clip order and uses the written recipe steps as labels. It does not remove pauses or add ingredients.',
  };
}

export function discoverEligible(audience) {
  return audience === 'public';
}

export const STUDIO_TRANSITIONS = ['none', 'fade', 'slide', 'wipe', 'zoom'];
export const LABEL_MOTIONS = ['none', 'fade', 'slide', 'pop'];
const AUDIO_URL = /^\/api\/media\/audio\/audio-[a-z0-9-]{8,80}\.(m4a|mp3|webm|wav|ogg)$/;

export function normalizeComposition(raw = {}) {
  const clips = Array.isArray(raw.clips) ? raw.clips : [];
  if (clips.length < 1 || clips.length > 16) throw new Error('Use 1 to 16 clips.');
  const plan = clips.map((clip) => {
    const url = String(clip?.url || '');
    if (!VIDEO_URL.test(url)) throw new Error('Each clip must be a video you uploaded.');
    const start = Number(clip.start);
    const end = Number(clip.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end > 180 || end - start < 0.4) {
      throw new Error('Each clip needs a playable range of at least 0.4 seconds, within 3 minutes.');
    }
    const mutes = (Array.isArray(clip.mutes) ? clip.mutes : []).slice(0, 30).flatMap((range) => {
      const from = Math.max(start, Number(range?.start));
      const to = Math.min(end, Number(range?.end));
      return Number.isFinite(from) && Number.isFinite(to) && to > from ? [{ start: from, end: to }] : [];
    });
    return { url, start, end, ...(mutes.length ? { mutes } : {}) };
  });
  const total = plan.reduce((sum, clip) => sum + clip.end - clip.start, 0);
  if (total < 1 || total > 180) throw new Error('The finished video needs to be between 1 second and 3 minutes.');
  const template = STUDIO_TEMPLATES.includes(raw.template) ? raw.template : 'Quick Recipe';
  const steps = Array.isArray(raw.steps) ? raw.steps.map((step) => String(step || '').trim()).filter(Boolean).slice(0, 8) : [];
  return {
    clips: plan,
    title: String(raw.title || '').trim().slice(0, 80),
    caption: String(raw.caption || '').trim().slice(0, 140),
    template,
    steps: template === 'Minimal' ? [] : steps,
    recipeId: String(raw.recipeId || '').trim().slice(0, 80),
    cover: recipeCover(raw.cover),
    labels: (Array.isArray(raw.labels) ? raw.labels : []).slice(0, 8).map((label) => {
      const text = String(label?.text || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      const start = Number(label?.start);
      const end = Number(label?.end);
      if (!text || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end > 180 || end - start < 0.4) return null;
      return { kind: ['title', 'ingredient', 'step'].includes(label?.kind) ? label.kind : 'step', text, start, end };
    }).filter(Boolean),
    transition: STUDIO_TRANSITIONS.includes(raw.transition) ? raw.transition : 'none',
    labelMotion: LABEL_MOTIONS.includes(raw.labelMotion) ? raw.labelMotion : 'fade',
    captions: (Array.isArray(raw.captions) ? raw.captions : []).slice(0, 60).map((line) => {
      const text = String(line?.text || '').replace(/\s+/g, ' ').trim().slice(0, 90);
      const start = Number(line?.start), end = Number(line?.end);
      return text && Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end <= 180 && end - start >= 0.3 ? { text, start, end } : null;
    }).filter(Boolean),
    narration: AUDIO_URL.test(String(raw.narration?.url || '')) ? { url: raw.narration.url, synthetic: raw.narration.synthetic === true } : null,
    music: AUDIO_URL.test(String(raw.music?.url || '')) ? { url: raw.music.url, volume: level(raw.music.volume, 0.18) } : null,
    originalVolume: level(raw.originalVolume, AUDIO_URL.test(String(raw.narration?.url || '')) ? 0.35 : 1),
  };
}

const level = (value, fallback) => { const n = Number(value); return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback; };
