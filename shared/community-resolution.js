// Public Community recipes are chosen before a generated draft.
// Votes and likes are real account ids. Source agreement is a different count and is not a vote.
import { canSee } from '../backend/feed.js';
import { sameDish } from './recipe-pipeline.js';
import { cuisinePlace } from './world.js';

const FILLER = /^(prep the ingredients|cook until done|serve and enjoy|mix everything)[.!]?$/i;
const SORTS = new Set(['recommended', 'most-voted', 'most-liked']);

function fold(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function placeName(value) {
  return cuisinePlace(value)?.name || String(value || '').trim();
}

function samePlace(left, right) {
  if (!right) return true;
  const a = fold(placeName(left));
  const b = fold(placeName(right));
  return Boolean(a && b && a === b);
}

export function communitySort(value) {
  const asked = String(value || '').trim().toLowerCase().replace(/\s+/g, '-');
  if (asked === 'mostvoted') return 'most-voted';
  if (asked === 'mostliked') return 'most-liked';
  return SORTS.has(asked) ? asked : 'recommended';
}

function accountId(item) {
  if (typeof item === 'string') return item.trim();
  if (item && typeof item === 'object') return String(item.accountId || item.personId || item.id || '').trim();
  return '';
}

function rejected(item, blocked) {
  if (!item || typeof item !== 'object') return false;
  if (item.reversed || item.invalid) return true;
  const id = accountId(item);
  return Boolean(id && blocked.has(id));
}

function uniqueAccounts(list, blocked) {
  const ids = [];
  for (const item of list || []) {
    if (rejected(item, blocked)) continue;
    const id = accountId(item);
    if (!id || ids.includes(id)) continue;
    ids.push(id);
  }
  return ids;
}

function measured(recipe) {
  return (recipe?.ingredients || []).filter((item) => item?.name && item.amount && !/^to taste$/i.test(String(item.amount).trim()));
}

export function completeCommunityRecipe(recipe) {
  if (!recipe || recipe.source === 'generated' || recipe.aiAssisted) return false;
  if (recipe.privacy && recipe.privacy !== 'public') return false;
  if (recipe.removed || recipe.published === false) return false;
  const steps = (recipe.steps || []).map((step) => String(step).trim()).filter((step) => step && !FILLER.test(step));
  return Boolean(recipe.title) && steps.length >= 2 && measured(recipe).length >= 2;
}

function matchesDish(recipe, query) {
  const titles = [recipe.title, ...(recipe.aliases || [])];
  return titles.some((title) => sameDish(query, title) || sameDish(query, `${recipe.cuisine || ''} ${title}`));
}

function pastedRecipe(post) {
  const recipe = post?.recipe || post?.pastedRecipe;
  if (!recipe || typeof recipe !== 'object') return null;
  return {
    ...recipe,
    id: recipe.id || `post-recipe-${post.id}`,
    source: 'community',
    privacy: 'public',
    ownerId: post.authorId,
    ownerName: post.authorName || recipe.ownerName || '',
    chefVerified: post.chefVerified === true || recipe.chefVerified === true,
    cuisine: recipe.cuisine || post.cuisine || '',
    title: recipe.title || post.recipeTitle || '',
  };
}

function blockedIds(recipe, post) {
  return new Set([...(recipe?.invalidInteractions || []), ...(post?.invalidInteractions || [])].map((id) => String(id)));
}

function engagement(recipe, posts) {
  const likes = [];
  const votes = [];
  const cooked = [];
  const add = (target, list, blocked) => {
    for (const id of uniqueAccounts(list, blocked)) if (!target.includes(id)) target.push(id);
  };
  add(likes, recipe.likes, blockedIds(recipe));
  add(votes, recipe.votes, blockedIds(recipe));
  add(cooked, recipe.cooked, blockedIds(recipe));
  for (const post of posts) {
    const blocked = blockedIds(recipe, post);
    add(likes, post.likes, blocked);
    add(votes, post.votes, blocked);
    add(cooked, post.cooked, blocked);
  }
  return { likes, votes, cooked };
}

function compareBy(signal) {
  return (left, right) => {
    const gap = right[signal] - left[signal];
    if (gap) return gap;
    if (left.chefVerified !== right.chefVerified) return left.chefVerified ? -1 : 1;
    return String(left.id).localeCompare(String(right.id));
  };
}

/**
 * Rank public Community recipes the viewer is allowed to see.
 * A video with no usable recipe is related only. It does not win and it does not stop the fallback.
 */
export function resolveCommunity({ recipes = [], posts = [], follows = [], viewer = { id: '' }, query = '', place = '', sort = 'recommended' } = {}) {
  const chosenSort = communitySort(sort);
  const who = { id: String(viewer?.id || ''), name: String(viewer?.name || ''), username: String(viewer?.username || '') };
  const byId = new Map();
  for (const recipe of recipes) {
    if (recipe?.id) byId.set(recipe.id, recipe);
  }
  const groups = new Map();
  const relatedVideos = [];
  const shares = [];
  const blocked = new Set([...(viewer?.blocked || []), ...(viewer?.blockedIds || [])].map((id) => String(id)));
  const visiblePosts = (posts || []).filter((post) => canSee(post, who, follows) && !post.hidden && !post.unpublished && post.moderation !== 'removed' && !blocked.has(String(post.authorId || '')));

  function addRecipe(recipe, post) {
    if (!completeCommunityRecipe(recipe) || !matchesDish(recipe, query) || !samePlace(recipe.cuisine, place)) return;
    if (recipe.hidden || recipe.moderation === 'removed' || blocked.has(String(recipe.ownerId || ''))) return;
    const key = `${recipe.ownerId || post?.authorId || ''}|${recipe.id}`;
    const current = groups.get(key) || { recipe, posts: [] };
    if (post) current.posts.push(post);
    if (!current.recipe.chefVerified && recipe.chefVerified) current.recipe = { ...current.recipe, chefVerified: true };
    groups.set(key, current);
  }

  for (const recipe of recipes) addRecipe(recipe, null);
  for (const post of visiblePosts) {
    const linked = post.recipeId ? byId.get(post.recipeId) : null;
    const pasted = pastedRecipe(post);
    const recipe = (linked && completeCommunityRecipe(linked) ? linked : null) || (pasted && completeCommunityRecipe(pasted) ? pasted : null);
    if (!recipe) {
      if (post.video) relatedVideos.push({ id: post.id, title: post.recipeTitle || '', authorId: post.authorId || '' });
      if (post.sourceUrl) shares.push({ postId: post.id, url: post.sourceUrl, title: post.recipeTitle || '', posterId: post.authorId || '', authorId: '' });
      continue;
    }
    addRecipe(recipe, post);
  }

  const candidates = [...groups.values()].map((group) => {
    const counts = engagement(group.recipe, group.posts);
    return {
      id: group.recipe.id,
      recipe: group.recipe,
      chefVerified: group.recipe.chefVerified === true,
      likes: counts.likes.length,
      votes: counts.votes.length,
      cooked: counts.cooked.length,
      likeIds: counts.likes,
      voteIds: counts.votes,
      posts: group.posts,
    };
  });
  const places = [...new Set(candidates.map((item) => placeName(item.recipe.cuisine)).filter(Boolean))];
  if (!place && places.length > 1) {
    return {
      recipe: null,
      ranked: [],
      relatedVideos,
      shares,
      sort: chosenSort,
      clarify: true,
      versions: places.map((name) => ({ label: `${name} ${String(query || '').trim()}`.replace(/\s+/g, ' ').trim(), name, cuisine: name })),
    };
  }
  const signal = chosenSort === 'most-liked' ? 'likes'
    : chosenSort === 'most-voted' ? 'votes'
    : candidates.some((item) => item.votes > 0) ? 'votes'
    : 'likes';
  const ranked = candidates.sort(compareBy(signal));
  const winner = ranked[0];
  const sourcePost = winner ? (winner.posts || []).slice().sort((left, right) => String(left.id).localeCompare(String(right.id)))[0] : null;
  const recipe = winner ? {
    ...winner.recipe,
    resolutionLabel: 'Community recipe',
    sourcePostId: sourcePost?.id || '',
    communitySort: chosenSort,
    communityVotes: winner.votes,
    communityLikes: winner.likes,
    communityCooked: winner.cooked,
    communityEngagement: signal,
    relatedVideos,
  } : null;
  return { recipe, ranked, relatedVideos, shares, sort: chosenSort, usedVotes: signal === 'votes', clarify: false, versions: [] };
}

// A generated plate is labeled and stored only on the generated recipe it was accepted for.
// It does not replace a cook's photo or a different recipe version.
export function generatedImageMayAttach(recipe, picture) {
  if (!recipe || recipe.source === 'community') return false;
  if (picture?.recipeId && recipe.id && picture.recipeId !== recipe.id) return false;
  if (picture?.revision != null && recipe.revision != null && String(picture.revision) !== String(recipe.revision)) return false;
  if (recipe.image && picture?.imageSource !== 'photograph') return false;
  return true;
}
