import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { GroupsBoard, PeopleFinder } from '@/features/community/GroupsBoard';
import { Suggestions } from '@/features/menu/complete';
import { Status, useLoad } from '@/features/menu/ui';
import { Icon } from '@/kit/Icon';
import { Rise, Tap } from '@/kit/Motion';
import { playClick } from '@/kit/click';
import { chefApi } from '@/lib/chefApi';
import { getApiUrl } from '@/utils/api';
import { kitchen } from '@/lib/kitchen';
import { studioApi, studioYou } from '@/lib/studio';

type Audience = 'public' | 'friends' | 'followers' | 'private';
type Lane = 'foryou' | 'friends' | 'following' | 'groups';
type Comment = { id: string; authorName: string; text: string; createdAt: string };
type Post = {
  id: string;
  authorName: string;
  username: string;
  text: string;
  photos: string[];
  recipeId: string;
  recipeTitle: string;
  audience: Audience;
  createdAt: string;
  friend: boolean;
  likes: number;
  liked: boolean;
  comments: Comment[];
  authorId: string;
  isPrivate?: boolean;
  youFollow?: boolean;
  youPending?: boolean;
};

const LANES: { id: Lane; label: string }[] = [
  { id: 'foryou', label: 'For you' },
  { id: 'friends', label: 'Friends' },
  { id: 'following', label: 'Following' },
  { id: 'groups', label: 'Groups' },
];

const AUDIENCES: { id: Audience; label: string; note: string }[] = [
  { id: 'public', label: 'Public', note: 'Anyone on Cuisine can see this.' },
  { id: 'friends', label: 'Friends', note: 'Only mutual friends can see and comment.' },
  { id: 'followers', label: 'Followers', note: 'People who follow you can see this.' },
  { id: 'private', label: 'Only me', note: 'A private note. Only you can see it.' },
];

const INK = '#1F2937';
const MUTED = '#6B6258';
const IVORY = '#F6F1E8';
const CARD = '#FFFFFF';
const LINE = '#E6E0D6';
const GREEN = '#147A4A';

function ago(iso: string) {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return '';
  const minutes = Math.max(0, Math.round((Date.now() - then) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

async function feedCall<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${getApiUrl()}/api${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'The feed could not be updated.');
  return body as T;
}

export function FeedScreen() {
  const router = useRouter();
  const [lane, setLane] = useState<Lane>('foryou');
  const [text, setText] = useState('');
  const [recipeName, setRecipeName] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [audience, setAudience] = useState<Audience>('friends');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [openComments, setOpenComments] = useState<string>('');
  const load = React.useCallback(async () => {
    const you = await studioYou();
    const blocked = await kitchen.blocked();
    const saved = await kitchen.saved();
    setSavedIds(saved);
    const requests = you.username ? (await studioApi.inbox(you)).requests || [] : [];
    const catalog = await chefApi.recipes();
    const images: Record<string, { uri: string; label: string }> = {};
    catalog.recipes.forEach((recipe) => {
      if (recipe.image) images[recipe.id] = { uri: recipe.image, label: recipe.imageLabel || '' };
    });
    if (lane === 'groups') return { you, posts: [] as Post[], blocked, requests, images };
    const body = await feedCall<{ posts: Post[] }>(`/feed?personId=${encodeURIComponent(you.id)}&name=${encodeURIComponent(you.name)}&username=${encodeURIComponent(you.username || '')}&lane=${lane}`);
    return { you, posts: body.posts.filter((post) => !blocked.some((name) => name.toLowerCase() === post.authorName.toLowerCase())), blocked, requests, images };
  }, [lane]);
  const { data, error, loading, reload } = useLoad(load);
  const you = data?.you;
  const audienceNote = AUDIENCES.find((item) => item.id === audience)?.note || '';

  async function addPhoto() {
    if (Platform.OS !== 'web') {
      setNote('A photo can be added from the browser.');
      return;
    }
    if (photos.length >= 3) {
      setNote('Three photos is the most on one post.');
      return;
    }
    const file = await new Promise<File | null>((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/jpeg,image/png,image/webp';
      input.onchange = () => resolve(input.files?.[0] || null);
      input.click();
    });
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      setNote('Choose a JPEG, PNG, or WebP photo.');
      return;
    }
    const image = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('read'));
      reader.readAsDataURL(file);
    });
    const smaller = await shrink(image);
    if (smaller.length > 900000) {
      setNote('That photo is too large.');
      return;
    }
    setPhotos((current) => [...current, smaller].slice(0, 3));
  }

  async function publish() {
    if (!you?.username) {
      setNote('Create an account from Profile before posting.');
      return;
    }
    setBusy(true);
    setNote('');
    try {
      let recipeId = '';
      let recipeTitle = '';
      const wanted = recipeName.trim();
      if (wanted) {
        const found = await chefApi.search(wanted);
        const match = found.recipes.find((recipe) => recipe.title.toLowerCase() === wanted.toLowerCase()) || found.recipes[0];
        if (!match) {
          setNote('No recipe matches that name, so nothing was posted.');
          return;
        }
        recipeId = match.id;
        recipeTitle = match.title;
      }
      await feedCall('/feed', {
        method: 'POST',
        body: JSON.stringify({ personId: you.id, text, photos, audience, recipeId, recipeTitle }),
      });
      setText('');
      setRecipeName('');
      setPhotos([]);
      setNote('Posted.');
      reload();
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'The post could not be sent.');
    } finally {
      setBusy(false);
    }
  }

  async function followAuthor(post: Post) {
    if (!you?.username || !post.username) {
      setNote('Create an account from Profile before following.');
      return;
    }
    const on = !(post.youFollow || post.youPending);
    try {
      const body = await studioApi.follow(you, post.authorName, on, post.username);
      setNote(body.status === 'pending' ? `Request sent to ${post.authorName}. They approve new follows.` : on ? `You follow ${post.authorName}.` : `You unfollowed ${post.authorName}.`);
      reload();
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Could not update that follow.');
    }
  }

  async function like(post: Post) {
    if (!you?.username) {
      setNote('Create an account from Profile before liking.');
      return;
    }
    await feedCall(`/feed/${post.id}/like`, { method: 'POST', body: JSON.stringify({ personId: you.id }) });
    reload();
  }

  async function comment(post: Post) {
    const value = (drafts[post.id] || '').trim();
    if (!value || !you?.username) {
      setNote(you?.username ? 'Write a comment about the meal.' : 'Create an account from Profile before commenting.');
      return;
    }
    try {
      await feedCall(`/feed/${post.id}/comments`, { method: 'POST', body: JSON.stringify({ personId: you.id, text: value }) });
      setDrafts((current) => ({ ...current, [post.id]: '' }));
      reload();
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'The comment could not be sent.');
    }
  }

  async function savePost(post: Post) {
    if (post.recipeId) {
      const next = savedIds.includes(post.recipeId) ? savedIds.filter((id) => id !== post.recipeId) : [...savedIds, post.recipeId];
      await kitchen.saveSaved(next);
      setSavedIds(next);
      setNote(next.includes(post.recipeId) ? `Saved ${post.recipeTitle || 'the recipe'}.` : 'Removed from saved.');
      return;
    }
    setNote('Link a recipe when you post, then Save keeps that recipe.');
  }

  async function report(post: Post) {
    if (!you?.username) return;
    await feedCall(`/feed/${post.id}/report`, { method: 'POST', body: JSON.stringify({ personId: you.id }) });
    setNote('Reported. This post is hidden for you.');
    reload();
  }

  async function remove(post: Post) {
    if (!you?.username) return;
    await feedCall(`/feed/${post.id}`, { method: 'DELETE', body: JSON.stringify({ personId: you.id }) });
    reload();
  }

  const posts = data?.posts || [];

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.page}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.back}>
          <View style={{ transform: [{ rotate: '180deg' }] }}><Icon name="chev" color={INK} /></View>
        </Pressable>
        <Text style={styles.kicker}>Cuisine</Text>
        <Text style={styles.title}>Friends</Text>
        <Text style={styles.sub}>Good food brings us together.</Text>
        <View style={styles.lanes}>
          {LANES.map((item) => (
            <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: lane === item.id }} accessibilityLabel={lane === item.id ? `${item.label}, selected` : item.label} onPress={() => { playClick(); setLane(item.id); }} style={[styles.lane, lane === item.id && styles.laneOn]}>
              <Text style={[styles.laneText, lane === item.id && styles.laneTextOn]}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
        {lane === 'groups' ? <GroupsBoard /> : (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Post what you cooked</Text>
            <TextInput value={text} onChangeText={setText} placeholder="The story of the meal" placeholderTextColor={MUTED} multiline style={styles.input} />
            <TextInput value={recipeName} onChangeText={setRecipeName} placeholder="Recipe name" placeholderTextColor={MUTED} style={styles.input} />
            <Suggestions value={recipeName} kind="food" onPick={setRecipeName} />
            <View style={styles.row}>
              {photos.map((uri) => <Image key={uri.slice(-24)} source={{ uri }} style={styles.thumb} />)}
            </View>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" accessibilityLabel="Add a photo" onPress={addPhoto} style={styles.quiet}><Text style={styles.quietText}>Add a photo</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityState={{ disabled: true }} disabled accessibilityLabel="Video is not available yet" style={styles.quiet}><Text style={styles.disabled}>Video is not available yet</Text></Pressable>
            </View>
            <Text style={styles.label}>Who can see this post?</Text>
            <View style={styles.lanes}>
              {AUDIENCES.map((item) => (
                <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: audience === item.id }} accessibilityLabel={audience === item.id ? `${item.label}, selected` : item.label} onPress={() => { playClick(); setAudience(item.id); }} style={[styles.lane, audience === item.id && styles.laneOn]}>
                  <Text style={[styles.laneText, audience === item.id && styles.laneTextOn]}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.body}>{audienceNote}</Text>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} onPress={publish} style={styles.green}><Text style={styles.greenText}>{busy ? 'Posting…' : 'Post'}</Text></Pressable>
          </View>
        )}
        {note ? <Text style={styles.note}>{note}</Text> : null}
        {lane === 'groups' ? null : <PeopleFinder you={you} />}
        {lane === 'groups' ? null : (data?.requests || []).map((item) => (
          <View key={item.followerId} style={styles.card}>
            <Text style={styles.cardTitle}>{item.followerName} asked to follow you</Text>
            <View style={styles.actions}>
              <Tap accessibilityLabel={`Accept ${item.followerName}`} onPress={() => you && studioApi.reviewFollow(you, item.followerId, true).then(reload)} style={styles.green}><Text style={styles.greenText}>Accept</Text></Tap>
              <Tap accessibilityLabel={`Decline ${item.followerName}`} onPress={() => you && studioApi.reviewFollow(you, item.followerId, false).then(reload)} style={styles.quiet}><Text style={styles.quietText}>Decline</Text></Tap>
            </View>
          </View>
        ))}
        <Text style={styles.later}>A post stays on Cuisine. Sharing it outside the app, and private messages, are not available yet.</Text>
        {lane === 'groups' ? null : (
          <Status loading={loading} error={error ? "Couldn't load the feed." : ''} onRetry={reload}>
            {posts.length ? posts.map((post, index) => {
              const dish = !post.photos.length && post.recipeId ? data?.images?.[post.recipeId] : undefined;
              const followLabel = post.youFollow ? 'Following' : post.youPending ? 'Requested' : post.isPrivate ? 'Request' : 'Follow';
              return (
              <Rise key={post.id} index={index}>
              <View style={styles.card}>
                <View style={styles.author}>
                  <View style={styles.avatar}><Text style={styles.avatarText}>{(post.authorName || 'C').slice(0, 1).toUpperCase()}</Text></View>
                  <Pressable accessibilityRole="button" accessibilityLabel={`${post.authorName} profile`} onPress={() => post.username && router.push(`/studio/chef/${post.username}`)} style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{post.authorName}</Text>
                    <Text style={styles.meta}>{post.friend ? 'Your friend · ' : ''}{post.username ? `@${post.username} · ` : ''}{ago(post.createdAt)} · {AUDIENCES.find((item) => item.id === post.audience)?.label}</Text>
                  </Pressable>
                  {you?.id !== post.authorId && post.username ? (
                    <Tap accessibilityLabel={`${followLabel} ${post.authorName}`} onPress={() => followAuthor(post)} style={styles.quiet}><Text style={styles.quietText}>{followLabel}</Text></Tap>
                  ) : null}
                </View>
                {post.text ? <Text style={styles.body}>{post.text}</Text> : null}
                {post.photos.map((uri) => <Image key={uri.slice(-32)} source={{ uri }} style={styles.photo} />)}
                {dish ? (
                  <View style={{ gap: 6 }}>
                    <Image source={{ uri: dish.uri }} style={styles.photo} />
                    {dish.label ? <Text style={styles.meta}>{dish.label}</Text> : null}
                  </View>
                ) : null}
                {post.recipeTitle ? <Text style={styles.recipe}>{post.recipeTitle}</Text> : null}
                <Text style={styles.meta}>{post.likes === 1 ? '1 like' : `${post.likes} likes`} · {post.comments.length === 1 ? '1 comment' : `${post.comments.length} comments`}</Text>
                <View style={styles.actions}>
                  <Pressable accessibilityRole="button" accessibilityLabel={post.liked ? 'Unlike' : 'Like'} onPress={() => like(post)}><Text style={styles.action}>{post.liked ? 'Liked' : 'Like'}</Text></Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel="Comment" onPress={() => setOpenComments(openComments === post.id ? '' : post.id)}><Text style={styles.action}>Comment</Text></Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel="Save recipe" onPress={() => savePost(post)}><Text style={styles.action}>{post.recipeId && savedIds.includes(post.recipeId) ? 'Saved' : 'Save'}</Text></Pressable>
                  <Pressable accessibilityRole="button" accessibilityState={{ disabled: true }} disabled accessibilityLabel="Share, not available yet"><Text style={styles.disabled}>Share</Text></Pressable>
                </View>
                {post.recipeId ? (
                  <View style={styles.actions}>
                    <Pressable accessibilityRole="button" accessibilityLabel="I want to cook this" onPress={() => router.push(`/explore/recipe/${post.recipeId}`)} style={styles.green}><Text style={styles.greenText}>I want to cook this</Text></Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel="Cook together" onPress={() => router.push(`/studio/host?recipe=${post.recipeId}`)} style={styles.quiet}><Text style={styles.quietText}>Cook together</Text></Pressable>
                  </View>
                ) : null}
                {openComments === post.id ? (
                  <View style={{ gap: 8 }}>
                    {post.comments.map((item) => (
                      <Text key={item.id} style={styles.body}><Text style={styles.cardTitle}>{item.authorName}. </Text>{item.text}</Text>
                    ))}
                    <TextInput value={drafts[post.id] || ''} onChangeText={(value) => setDrafts((current) => ({ ...current, [post.id]: value }))} placeholder="Comment on the meal" placeholderTextColor={MUTED} style={styles.input} />
                    <Pressable accessibilityRole="button" onPress={() => comment(post)}><Text style={styles.action}>Send comment</Text></Pressable>
                  </View>
                ) : null}
                <View style={styles.actions}>
                  {you?.id === post.authorId ? <Pressable accessibilityRole="button" onPress={() => remove(post)}><Text style={styles.meta}>Remove</Text></Pressable> : (
                    <Pressable accessibilityRole="button" onPress={() => report(post)}><Text style={styles.meta}>Report</Text></Pressable>
                  )}
                </View>
              </View>
              </Rise>
              );
            }) : <Text style={styles.body}>{lane === 'friends' ? 'No meals from mutual friends yet. Search a cook above, follow them, and their meals show here.' : lane === 'following' ? 'No meals from people you follow yet.' : 'No public meals yet. Post what you cooked. The card shows the cook, the photo, and who can see it.'}</Text>}
          </Status>
        )}
      </ScrollView>
    </View>
  );
}

function shrink(uri: string) {
  return new Promise<string>((resolve) => {
    const image = new window.Image();
    image.onload = () => {
      const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.72));
    };
    image.onerror = () => resolve(uri);
    image.src = uri;
  });
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'rgba(246, 241, 232, 0.72)' },
  page: { padding: 22, paddingBottom: 120, gap: 14, maxWidth: 720, width: '100%', alignSelf: 'center' },
  back: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: LINE, backgroundColor: CARD, alignItems: 'center', justifyContent: 'center' },
  kicker: { color: GREEN, fontFamily: 'Figtree_700Bold', fontSize: 13, letterSpacing: 0.6 },
  title: { color: INK, fontFamily: 'Figtree_700Bold', fontSize: 34, lineHeight: 40 },
  sub: { color: MUTED, fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 22 },
  lanes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  lane: { borderRadius: 16, borderWidth: 1, borderColor: LINE, backgroundColor: CARD, paddingHorizontal: 12, paddingVertical: 8 },
  laneOn: { backgroundColor: GREEN, borderColor: GREEN },
  laneText: { color: INK, fontFamily: 'Figtree_700Bold', fontSize: 14 },
  laneTextOn: { color: '#FFFFFF' },
  card: { backgroundColor: CARD, borderRadius: 18, borderWidth: 1, borderColor: LINE, padding: 14, gap: 10 },
  author: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#DCFCE7', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: GREEN, fontFamily: 'Figtree_700Bold', fontSize: 18 },
  cardTitle: { color: INK, fontFamily: 'Figtree_700Bold', fontSize: 18, lineHeight: 24 },
  body: { color: INK, fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 22 },
  meta: { color: MUTED, fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 18 },
  recipe: { color: GREEN, fontFamily: 'Figtree_700Bold', fontSize: 16 },
  input: { color: INK, backgroundColor: IVORY, borderColor: LINE, borderWidth: 1, borderRadius: 12, fontFamily: 'Figtree_500Medium', fontSize: 16, paddingHorizontal: 12, paddingVertical: 10, minHeight: 44 },
  label: { color: INK, fontFamily: 'Figtree_700Bold', fontSize: 15 },
  row: { flexDirection: 'row', gap: 8 },
  thumb: { width: 72, height: 72, borderRadius: 12 },
  photo: { width: '100%', height: 220, borderRadius: 14 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' },
  action: { color: GREEN, fontFamily: 'Figtree_700Bold', fontSize: 15 },
  quiet: { borderRadius: 16, borderWidth: 1, borderColor: LINE, paddingHorizontal: 12, paddingVertical: 8 },
  quietText: { color: INK, fontFamily: 'Figtree_700Bold', fontSize: 14 },
  disabled: { color: MUTED, fontFamily: 'Figtree_700Bold', fontSize: 14 },
  green: { backgroundColor: GREEN, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  greenText: { color: '#FFFFFF', fontFamily: 'Figtree_700Bold', fontSize: 15 },
  note: { color: GREEN, fontFamily: 'Figtree_700Bold', fontSize: 15 },
  later: { color: MUTED, fontSize: 13, lineHeight: 18 },
});
