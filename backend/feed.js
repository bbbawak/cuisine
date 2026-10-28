import fs from 'fs';
import path from 'path';

const AUDIENCES = ['public', 'friends', 'followers', 'private'];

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
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function samePerson(row, person) {
  if (!person?.id) return false;
  if (row.hostId && row.hostId === person.id) return true;
  if (person.username && row.hostUsername && row.hostUsername === person.username) return true;
  if (person.name && row.hostName && row.hostName.trim().toLowerCase() === person.name.trim().toLowerCase()) return true;
  return false;
}

function follows(rows, followerId, person) {
  return (rows || []).some((row) => row.followerId === followerId && row.status === 'accepted' && samePerson(row, person));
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

function present(post, viewer, rows) {
  const author = { id: post.authorId, name: post.authorName, username: post.username };
  return {
    id: post.id,
    authorId: post.authorId,
    authorName: post.authorName,
    username: post.username,
    text: post.text,
    photos: post.photos || [],
    recipeId: post.recipeId || '',
    recipeTitle: post.recipeTitle || '',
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
    if (!file) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(posts, null, 2));
  }

  function rows() {
    return typeof followRows === 'function' ? followRows() : (followRows || []);
  }

  function viewerOf(input) {
    return {
      id: String(input?.personId || input?.id || '').trim(),
      name: String(input?.name || '').trim(),
      username: String(input?.username || '').trim().toLowerCase(),
    };
  }

  return {
    posts,
    list(input, lane) {
      const viewer = viewerOf(input);
      const chosen = ['foryou', 'friends', 'following'].includes(lane) ? lane : 'foryou';
      return posts
        .filter((post) => laneMatch(post, viewer, rows(), chosen))
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .slice(0, 40)
        .map((post) => present(post, viewer, rows()));
    },
    create(author, input) {
      if (!author?.id || !author.username) throw problem(403, 'Create an account from Profile before posting.');
      const text = String(input.text || '').trim().slice(0, 500);
      const photos = (Array.isArray(input.photos) ? input.photos : []).map((item) => String(item || '')).filter(Boolean).slice(0, 3);
      if (!text && !photos.length) throw problem(400, 'Write what you cooked, or add a photo.');
      if (!aboutCooking(text)) throw problem(400, 'Keep the post about the meal. No links, phone numbers, or addresses.');
      if (photos.some((item) => !item.startsWith('data:image/'))) throw problem(400, 'Use a JPEG, PNG, or WebP photo.');
      if (photos.some((item) => item.length > 900000) || photos.join('').length > 2200000) throw problem(400, 'Use smaller photos. Three is the most this post can hold.');
      const audience = AUDIENCES.includes(input.audience) ? input.audience : 'public';
      const post = {
        id: `post-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        authorId: author.id,
        authorName: String(author.name || 'Cook').slice(0, 40),
        username: author.username,
        text,
        photos,
        recipeId: String(input.recipeId || '').trim().slice(0, 80),
        recipeTitle: String(input.recipeTitle || '').trim().slice(0, 80),
        audience,
        createdAt: new Date().toISOString(),
        likes: [],
        comments: [],
        reports: [],
      };
      posts.unshift(post);
      posts.splice(200);
      save();
      return present(post, { id: author.id, name: author.name, username: author.username }, rows());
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
    comment(id, viewer, text) {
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
      post.comments.push({
        id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        authorId: who.id,
        authorName: who.name.slice(0, 40),
        text: clean,
        createdAt: new Date().toISOString(),
      });
      post.comments = post.comments.slice(-40);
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
      if (!post || !who.id) throw problem(404, 'That post is not available.');
      post.reports = post.reports || [];
      if (!post.reports.some((item) => item.personId === who.id)) post.reports.push({ personId: who.id, at: new Date().toISOString() });
      save();
      return { ok: true };
    },
  };
}
