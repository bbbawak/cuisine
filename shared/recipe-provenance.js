// One identity for every recipe. Kitchen-tested is a status. It does not replace who wrote the recipe.

// The server chooses this. A passing check, a cook's claim, and an AI label cannot become verified.
export function publicationState(recipe = {}) {
  if (documentedKitchenTest(recipe.kitchenTest, recipe.revision)) return 'kitchen-tested';
  if (recipe.validation?.confidence === 'blocked' || recipe.quality?.status === 'blocked') return 'blocked';
  const source = String(recipe.source || '');
  if (source === 'generated' || (recipe.aiAssisted && source !== 'community' && source !== 'historical')) return 'ai-assisted';
  if (source === 'community') return 'community';
  if (source === 'historical') return 'historical';
  return 'editorial';
}

// Origin, evidence, testing, and publication stay separate. A passing check fills none of them by itself.
export function recipeRecord(recipe = {}, evidence = {}) {
  const sources = evidence.sources || recipe.validation?.sources || [];
  const kitchen = documentedKitchenTest(recipe.kitchenTest, recipe.revision);
  const blocked = recipe.validation?.confidence === 'blocked' || recipe.quality?.status === 'blocked';
  const generated = recipe.source === 'generated' || recipe.aiAssisted === true;
  const community = recipe.source === 'community';
  let origin = 'editorial';
  if (recipe.source === 'historical') origin = 'licensed-source';
  else if (community && recipe.aiAssisted) origin = 'ai-adapted';
  else if (community) origin = 'community';
  else if (generated) origin = 'ai-generated';
  return {
    origin,
    evidence: sources.some((source) => source.kind === 'catalog') ? 'source-backed' : 'unsupported',
    testing: kitchen ? 'kitchen-tested' : 'untested',
    publication: blocked ? 'blocked' : recipe.privacy === 'private' ? 'draft' : 'published',
  };
}

export function provenanceLine(recipe = {}) {
  const item = recipeProvenance(recipe);
  if (publicationState(recipe) === 'blocked') return 'Blocked';
  const by = ['community', 'personal', 'chef'].includes(item.source)
    ? (item.creator ? `By ${item.creator}` : 'Community recipe')
    : item.source === 'historical' ? 'Imported recipe' : 'By Cuisine';
  return [by, item.aiAssisted ? 'AI-assisted' : '', item.verification === 'kitchen-tested' ? 'Kitchen-tested' : 'Not kitchen-tested'].filter(Boolean).join(' · ');
}

export function documentedKitchenTest(test, revision) {
  if (!test || test.documented !== true) return false;
  // Legacy callers may have neither version. When either supplies one, both must match.
  if ((revision || test.revision) && revision !== test.revision) return false;
  const cooked = Date.parse(String(test.cookedAt || ''));
  const record = String(test.record || '').trim();
  return Number.isFinite(cooked) && record.length >= 40;
}

export function recipeProvenance(recipe = {}) {
  const stored = String(recipe.source || '');
  const community = stored === 'community';
  const generated = stored === 'generated' || (recipe.aiAssisted === true && stored !== 'historical' && stored !== 'community');
  const chef = community && recipe.chefVerified === true;
  const personal = community && recipe.privacy === 'private';
  const creator = community
    ? String(recipe.ownerName || recipe.author || '').trim()
    : generated
      ? 'Cuisine AI'
      : String(recipe.author || '').trim();
  let source = 'cuisine';
  if (stored === 'historical') source = 'historical';
  else if (generated) source = 'ai';
  else if (personal) source = 'personal';
  else if (chef) source = 'chef';
  else if (community) source = 'community';
  const aiAssisted = Boolean(recipe.aiAssisted || generated);
  let label = 'Cuisine';
  if (source === 'historical') label = 'Dish name';
  else if (source === 'ai') label = 'AI-generated';
  else if (source === 'chef') label = 'Verified chef';
  else if (source === 'personal') label = aiAssisted ? 'Your version · AI-assisted' : 'Your recipe';
  else if (source === 'community') label = aiAssisted ? 'Community · AI-assisted' : 'Community';
  const kitchen = documentedKitchenTest(recipe.kitchenTest, recipe.revision);
  const verification = kitchen ? 'kitchen-tested' : (source === 'ai' && recipe.validation?.confidence === 'evidence-checked' ? 'evidence-checked' : '');
  return {
    source,
    label,
    creator,
    verification,
    aiAssisted,
    original: recipe.sourceRecipeId ? {
      id: String(recipe.sourceRecipeId),
      title: String(recipe.sourceRecipeTitle || ''),
      author: String(recipe.sourceRecipeAuthor || ''),
    } : null,
  };
}

// The compact line every recipe card carries: where the recipe came from, who wrote it, and a
// test status only when a record backs it. AI recipes say plainly that they were not cooked.
export function recipeSourceLine(recipe) {
  const item = recipeProvenance(recipe);
  const tested = item.verification === 'kitchen-tested' ? 'Kitchen-tested' : '';
  if (item.source === 'historical') return ['Imported', String(recipe.credit || recipe.sourceName || 'public-domain cookbook').replace(/^Historical public-domain text from /, '').split('.')[0].trim()].join(' · ');
  if (item.source === 'cuisine') return ['Editorial', item.creator && item.creator !== 'Cuisine' ? `By ${item.creator}` : 'Cuisine Kitchen', tested].filter(Boolean).join(' · ');
  if (item.source === 'ai') return tested ? `AI-assisted recipe · ${tested}` : 'AI-assisted recipe';
  const by = item.creator ? `By ${item.creator}` : '';
  return [item.label, by, tested].filter(Boolean).join(' · ');
}

export function recipeDetailNote(recipe) {
  const item = recipeProvenance(recipe);
  const adaptation = String(recipe.adaptationNote || '').trim();
  const style = String(recipe.preparationStyle || recipe.variation || '').trim();
  const adaptationLine = adaptation
    ? adaptation
    : /home-adaptation|light-adaptation|simplified/i.test(style)
      ? 'Home adaptation. Not a single traditional standard for every kitchen.'
      : '';
  if (item.source === 'ai') {
    if (item.verification === 'kitchen-tested') return ['AI-assisted recipe. A documented cooking test is on file. That test does not establish cultural authenticity.', adaptationLine].filter(Boolean).join(' ');
    return ['AI-assisted recipe. Not kitchen-tested: this recipe was not cooked as a test. Automated checks do not establish authenticity or chef approval.', adaptationLine].filter(Boolean).join(' ');
  }
  if (item.source === 'chef') {
    const tested = item.verification === 'kitchen-tested' ? ' Kitchen-tested from a recorded cooking test.' : '';
    return `Verified chef · ${item.creator}.${tested} A verified credential is not evidence for every culinary tradition.`;
  }
  if (item.verification === 'kitchen-tested') return 'Kitchen-tested from a recorded cooking test. The cooking record does not by itself establish a culinary tradition.';
  if (item.source === 'community') return item.aiAssisted ? `Community recipe by ${item.creator}. AI helped with the edit. ${item.creator || 'The cook'} remains the author.` : `Community recipe by ${item.creator || 'a community cook'}.`;
  if (item.source === 'personal') return item.aiAssisted ? 'Your private version. AI assistance stays on this copy, and this copy does not replace the original.' : 'Your recipe. It stays in your cookbook until you choose who can see it.';
  if (item.source === 'historical') return 'Dish name. Open it and Cuisine writes a recipe.';
  return ['Cuisine recipe.', adaptationLine].filter(Boolean).join(' ');
}

export function matchesRecipeSource(recipe, filter) {
  const asked = String(filter || '').trim();
  if (!asked) return true;
  if (asked === 'catalog' || asked === 'cuisine') return !recipe.source || recipe.source === 'catalog' || recipe.source === 'cuisine';
  if (asked === 'community') return recipe.source === 'community';
  if (asked === 'generated' || asked === 'ai') return recipe.source === 'generated';
  if (asked === 'chef') return recipe.source === 'community' && recipe.chefVerified === true;
  return recipe.source === asked;
}
