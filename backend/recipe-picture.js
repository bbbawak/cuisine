// A recipe that has no stored picture looks for a licensed photograph first.
// The paid image model runs only when that search misses, and only through the caller’s budget.

const jobs = new Map();

const EMPTY = { image: '', imageSource: '', imageLabel: 'No photograph on file.', imageCredit: '', reused: false };

export async function makeRecipePicture(recipe, deps) {
  if (!recipe?.id) return { ...EMPTY };
  if (deps.current?.image) return { ...deps.current, reused: true };
  const licensed = await Promise.resolve(deps.commons(recipe.title)).catch(() => null);
  if (licensed?.image) {
    await deps.remember?.(recipe, licensed);
    return {
      image: licensed.image,
      imageSource: 'photograph',
      imageLabel: licensed.imageLabel || `${recipe.title}. Wikimedia Commons photograph of this dish, not a photograph of this exact preparation.`,
      imageCredit: licensed.imageCredit || licensed.credit || '',
      reused: false,
    };
  }
  if (!deps.allowModel) return { ...EMPTY };
  if (jobs.has(recipe.id)) return jobs.get(recipe.id);
  const job = drawPlate(recipe, deps).finally(() => jobs.delete(recipe.id));
  jobs.set(recipe.id, job);
  return job;
}

async function drawPlate(recipe, deps) {
  const budget = deps.reserve();
  if (!budget?.ok) return { ...EMPTY };
  let settled = false;
  try {
    const rendered = await deps.render(recipe);
    deps.settle(rendered.usage);
    settled = true;
    const url = await deps.save(rendered.bytes, recipe.id, rendered.ext);
    const slot = deps.library.attach(recipe);
    const saved = deps.library.acceptGenerated(slot.id, url, rendered.model);
    if (!saved) throw new Error('The image could not be attached to the recipe.');
    const picture = {
      image: url,
      imageSource: 'generated',
      imageLabel: 'AI-generated image. Not a photograph of this dish.',
      imageCredit: '',
      imageModel: rendered.model,
    };
    await deps.remember?.(recipe, picture);
    return { ...picture, reused: false };
  } catch (error) {
    if (!settled) deps.release();
    throw error;
  }
}
