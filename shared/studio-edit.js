export const STUDIO_TEMPLATES = ['Quick Recipe', 'Step-by-Step', 'Traditional Story', 'Meal Prep', 'Minimal'];

const VIDEO_URL = /^\/api\/media\/videos\/[a-z0-9-]{8,80}\.(mp4|mov|webm)$/;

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

export function normalizeComposition(raw = {}) {
  const clips = Array.isArray(raw.clips) ? raw.clips : [];
  if (clips.length < 1 || clips.length > 8) throw new Error('Use 1 to 8 clips.');
  const plan = clips.map((clip) => {
    const url = String(clip?.url || '');
    if (!VIDEO_URL.test(url)) throw new Error('Each clip must be a video you uploaded.');
    const start = Number(clip.start);
    const end = Number(clip.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end > 180 || end - start < 0.4) {
      throw new Error('Each clip needs a playable range of at least 0.4 seconds, within 3 minutes.');
    }
    return { url, start, end };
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
  };
}
