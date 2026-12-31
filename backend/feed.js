import { postFoodTags, postMatchesSearch } from '../shared/post-food-tags.js';
import { readJsonStore, writeJsonStore } from './durable-store.js';
import fs from 'fs';
import { randomUUID } from 'node:crypto';
import path from 'path';

const AUDIENCES = ['public', 'friends', 'followers', 'private'];

// Compare the exact same key in sorting and cursor filtering, independent of locale.
function compareFeedKey(a, b) {
  const leftDate = String(a.createdAt), rightDate = String(b.createdAt);
  const leftId = String(a.id), rightId = String(b.id);
  if (leftDate !== rightDate) return leftDate > rightDate ? -1 : 1;
  return leftId === rightId ? 0 : leftId > rightId ? -1 : 1;
}

function problem(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function aboutCooking(text) {
  const value = String(text || '').trim();
  if (!value) return true;
  const lower = value.toLowerCase();
  if (/https?:|www\.|@|\bwhatsapp\b|\btelegram\b|\bvenmo\b|\bpaypal\b|\bcash ?app\b|\bmy address\b|\bphone number\b/.test(lower)) return false;
  if (/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/.test(value)) return false;
  if (/\b[\w.+-]+@[\w.-]+\.\w{2,}\b/.test(value)) return false;
  return true;
}

function readFile(file) {
  try {
    const parsed = readJsonStore(file);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function samePerson(row, person) {
  if (!person?.id) return false;
  if (row.hostId) return row.hostId === person.id;
  if (person.username && row.hostUsername && row.hostUsername === person.username) return true;
  // A shared display name does not establish a private-content relationship.
  return false;
}

function follows(rows, followerId, person) {
  return (Array.isArray(rows) ? rows : []).some((row) => row && row.followerId === followerId && row.status === 'accepted' && samePerson(row, person));
}

function mutual(rows, left, right) {
  return follows(rows, left.id, right) && follows(rows, right.id, left);
}

export function canSee(post, viewer, rows) {
  if (!post || post.removed) return false;
  if ((post.reports || []).some((item) => item.personId === viewer.id)) return false;
  if (post.authorId && post.authorId === viewer.id) return true;
  if (post.audience === 'public') return true;
  const author = { id: post.authorId, name: post.authorName, username: post.username };
  if (post.audience === 'followers') return follows(rows, viewer.id, author);
  if (post.audience === 'friends') return mutual(rows, viewer, author);
  return false;
}

// Videos are uploaded separately and referenced by their server path, never embedded in the post.
// What a post is about. Older posts without a kind are meals someone cooked.
export const KINDS = ['meal', 'discussion', 'tip', 'question', 'story'];

export const VIDEO_PATH = /^\/(?:api\/)?media\/videos\/[a-z0-9-]{8,80}\.(mp4|webm|mov)$/;

function present(post, viewer, rows) {
  const author = { id: post.authorId, name: post.authorName, username: post.username };
  return {
    id: post.id,
    authorId: post.authorId,
    authorName: post.authorName,
    username: post.username,
    text: post.text,
    photos: post.photos || [],
    video: post.video || null,
    sourcePost: post.sourcePost || null,
    kind: KINDS.includes(post.kind) ? post.kind : 'meal',
    recipeId: post.recipeId || '',
    recipeRevision: post.recipeRevision || '',
    recipeTitle: post.recipeTitle || '',
    meal: ['breakfast', 'lunch', 'dinner'].includes(post.meal) ? post.meal : '',
    meals: post.meals || (post.meal ? [post.meal] : []),
    cuisine: post.cuisine || '',
    minutes: Number(post.minutes) || 0,
    audience: post.audience,
    createdAt: post.createdAt,
    friend: Boolean(viewer.id) && mutual(rows, viewer, author),
    likes: (post.likes || []).length,
    liked: (post.likes || []).includes(viewer.id),
    comments: (post.comments || []).map((item) => ({
      id: item.id,
      authorId: item.authorId,
      authorName: item.authorName,
      text: item.text,
      parentId: item.parentId || null,
      createdAt: item.createdAt,
    })),
  };
}

function laneMatch(post, viewer, rows, lane) {
  if (!canSee(post, viewer, rows)) return false;
  if (lane === 'foryou') return post.audience === 'public';
  const author = { id: post.authorId, name: post.authorName, username: post.username };
  if (lane === 'friends') return post.authorId === viewer.id || mutual(rows, viewer, author);
  if (lane === 'following') return post.authorId === viewer.id || follows(rows, viewer.id, author);
  return false;
}

export function createFeed({ file, follows: followRows } = {}) {
  const posts = file ? readFile(file) : [];

  function save() {
    if (file && writeJsonStore(file, posts)) return;
    if (!file) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(posts, null, 2));
  }

  function rows() {
    return typeof followRows === 'function' ? followRows() : (followRows || []);
  }

  function reload() {
    if (!file) return;
    try {
      const next = readFile(file);
      posts.splice(0, posts.length, ...(Array.isArray(next) ? next : []));
    } catch { /* Keep the posts already loaded when the store cannot be read. */ }
  }

  function viewerOf(input) {
    return {
      id: String(input?.personId || input?.id || '').trim(),
      name: String(input?.name || '').trim(),
      username: String(input?.username || '').trim().toLowerCase(),
    };
  }

  return {
    reload,
    videoVisible(mediaPath, input) { const viewer=viewerOf(input); return posts.some(item=>item.video?.url?.replace(/^\/media\//,'/api/media/')===mediaPath&&canSee(item,viewer,rows())); },
    posts,
    list(input, lane, options = {}) {
      const viewer = viewerOf(input);
      const chosen = ['foryou', 'friends', 'following'].includes(lane) ? lane : 'foryou';
      // The videos lane is every video the viewer may see — public ones, ones shared with them, and their own.
      const videos = lane === 'videos';
      return posts
        .filter((post) => (videos ? Boolean(post.video) && canSee(post, viewer, rows()) : laneMatch(post, viewer, rows(), chosen)))
        .filter(post=>postMatchesSearch(post,options.q))
        .filter(post=>!options.kind||options.kind==='all'||(options.kind==='posts'?!post.video:options.kind==='recipes'?Boolean(post.recipeId):options.kind==='photos'?Boolean(post.photos.length):(post.kind||'meal')===options.kind))
        .sort(compareFeedKey)
        .slice(0, options.all ? undefined : 40)
        .map((post) => present(post, viewer, rows()));
    },
    page(input, lane, options = {}) {
      const limit=Math.max(1,Math.min(40,Math.floor(Number(options.limit)||12)));
      let after=null;
      const scope=JSON.stringify([lane||'foryou',options.q||'',options.kind||'']);
      if(options.cursor){try{const value=JSON.parse(Buffer.from(String(options.cursor),'base64url').toString());if(value.scope!==scope||typeof value.date!=='string'||typeof value.id!=='string')throw Error();after=value;}catch{throw problem(400,'That feed page is no longer available. Refresh the feed.');}}
      const records=this.list(input,lane,{...options,all:true}).filter(post=>!after || compareFeedKey(post, { createdAt: after.date, id: after.id }) > 0);
      const page=records.slice(0,limit);const last=page[page.length-1];const hasMore=records.length>limit;
      return {posts:page,hasMore,nextCursor:hasMore?Buffer.from(JSON.stringify({scope,date:last.createdAt,id:last.id})).toString('base64url'):null};
    },
    create(author, input) {
      if (!author?.id || !author.username) throw problem(403, 'Create an account from Profile before posting.');
      const requestId = String(input.requestId || '').trim().slice(0, 80);
      if (requestId) {
        const existing = posts.find((post) => post.authorId === author.id && post.requestId === requestId);
        if (existing) return present(existing, { id: author.id, name: author.name, username: author.username }, rows());
      }
      const text = String(input.text || '').trim().slice(0, 500);
      const photos = (Array.isArray(input.photos) ? input.photos : []).map((item) => String(item || '')).filter(Boolean).slice(0, 3);
      const video = input.video && typeof input.video === 'object' ? { url: String(input.video.url || '') } : null;
      if (video && typeof input.video.cover === 'string') {
        const cover = input.video.cover;
        if (cover.length <= 140000 && /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(cover)) video.cover = cover;
      }
      if (video && Array.isArray(input.video.captions)) {
        const captions = input.video.captions.slice(0, 150).flatMap(cue => {
          const { start, end } = cue || {};
          const text = typeof cue?.text === 'string' ? cue.text.trim().slice(0, 300) : '';
          return Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end > start && end <= 3600 && text
            ? [{ start, end, text }] : [];
        });
        if (captions.length) {
          video.captions = captions;
          video.captionsBurnedIn = input.video.captionsBurnedIn === true;
        }
      }
      if (video && !VIDEO_PATH.test(video.url)) throw problem(400, 'Upload the video first, then post it.');
      if (video && photos.length) throw problem(400, 'A post holds photos or one video, not both.');
      if (!text && !photos.length && !video) throw problem(400, 'Write what you cooked, or add a photo or video.');
      if (!aboutCooking(text)) throw problem(400, 'Keep the post about the meal. No links, phone numbers, or addresses.');
      if (photos.some((item) => !item.startsWith('data:image/'))) throw problem(400, 'Use a JPEG, PNG, or WebP photo.');
      if (photos.some((item) => item.length > 900000) || photos.join('').length > 2200000) throw problem(400, 'Use smaller photos. Three is the most this post can hold.');
      const audience = AUDIENCES.includes(input.audience) ? input.audience : 'public';
      const post = {
        id: `post-${Date.now()}-${randomUUID()}`,
        authorId: author.id,
        authorName: String(author.name || 'Cook').slice(0, 40),
        username: author.username,
        text,
        photos,
        video,
        sourcePost: input.sourcePost || null,
        kind: KINDS.includes(input.kind) ? input.kind : 'meal',
        recipeId: String(input.recipeId || '').trim().slice(0, 80),
        recipeRevision: input.recipeId ? String(input.recipeRevision || '').trim().slice(0, 128) : '',
        recipeTitle: String(input.recipeTitle || '').trim().slice(0, 80),
        ...postFoodTags(input),
        audience,
        requestId: requestId || '',
        createdAt: new Date().toISOString(),
        likes: [],
        comments: [],
        reports: [],
      };
      posts.unshift(post);

      save();
      return present(post, { id: author.id, name: author.name, username: author.username }, rows());
    },
    get(id, viewer) {
      const post = posts.find((item) => item.id === id);
      const who = viewerOf(viewer);
      if (!post || !canSee(post, who, rows())) throw problem(404, 'That post is not available.');
      return present(post, who, rows());
    },
    like(id, viewer) {
      const post = posts.find((item) => item.id === id);
      const who = viewerOf(viewer);
      if (!post || !canSee(post, who, rows())) throw problem(404, 'That post is not available.');
      if (!who.id) throw problem(403, 'Create an account from Profile before liking.');
      post.likes = post.likes || [];
      post.likes = post.likes.includes(who.id) ? post.likes.filter((item) => item !== who.id) : [...post.likes, who.id];
      save();
      return present(post, who, rows());
    },
    comment(id, viewer, text, parentId) {
      const post = posts.find((item) => item.id === id);
      const who = viewerOf(viewer);
      if (!post || !canSee(post, who, rows())) throw problem(404, 'That post is not available.');
      if (!who.id || !who.name) throw problem(403, 'Create an account from Profile before commenting.');
      const clean = String(text || '').trim().slice(0, 280);
      if (!clean) throw problem(400, 'Write a comment about the meal.');
      if (!aboutCooking(clean)) throw problem(400, 'Keep comments about the meal. No links, phone numbers, or addresses.');
      const last = (post.comments || []).filter((item) => item.authorId === who.id).at(-1);
      if (last && Date.now() - Date.parse(last.createdAt) < 2000) throw problem(429, 'Wait a moment before another comment.');
      post.comments = post.comments || [];
      const parent=parentId?post.comments.find(item=>item.id===parentId):null;
      if(parentId&&!parent)throw problem(400,'That comment is unavailable.');
      post.comments.push({
        id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        authorId: who.id,
        authorName: who.name.slice(0, 40),
        text: clean,
        parentId: parent?.parentId || parent?.id || null,
        createdAt: new Date().toISOString(),
      });

      save();
      return present(post, who, rows());
    },
    remove(id, viewer) {
      const who = viewerOf(viewer);
      const post = posts.find((item) => item.id === id);
      if (!post || post.authorId !== who.id) throw problem(404, 'That post is not yours.');
      post.removed = true;
      save();
      return { ok: true };
    },
    report(id, viewer) {
      const post = posts.find((item) => item.id === id);
      const who = viewerOf(viewer);
      if (!who.id || !canSee(post, who, rows())) throw problem(404, 'That post is not available.');
      post.reports = post.reports || [];
      if (!post.reports.some((item) => item.personId === who.id)) post.reports.push({ personId: who.id, at: new Date().toISOString() });
      save();
      return { ok: true };
    },
  };
}
