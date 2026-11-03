import { pantryReadiness } from '../../../shared/pantry-match';
import { STUDIO_TEMPLATES, autoEdit, discoverEligible, normalizeComposition, shotChecklist, splitClip } from '../../../shared/studio-edit';
import { RecipeLookup } from '@/features/search/RecipeLookup';
import { usePantryInventory } from '@/features/search/usePantryInventory';
import { Page } from '@/features/menu/ui';
import { canUseAccount } from '@/lib/accountAccess';
import { chefApi, Recipe } from '@/lib/chefApi';
import { feedCall } from '@/lib/feed';
import { addPantryGroceries } from '@/lib/pantryGroceries';
import { getSessionToken } from '@/lib/session';
import { studioYou } from '@/lib/studio';
import { videoSource } from '@/lib/media';
import { getApiUrl } from '@/utils/api';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ResizeMode, Video } from 'expo-av';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

type LocalClip = { id: string; name: string; url: string; file: Blob; duration: number; start: number; end: number; label: string; uploaded?: string };
type Audience = 'public' | 'followers' | 'private';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const mediaDuration = (url: string) => new Promise<number>((resolve) => {
  if (Platform.OS !== 'web') return resolve(0);
  const video = document.createElement('video');
  video.preload = 'metadata';
  video.onloadedmetadata = () => resolve(Number.isFinite(video.duration) ? video.duration : 0);
  video.onerror = () => resolve(0);
  video.src = url;
});

function draftDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('cuisine-studio', 1);
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains('drafts')) request.result.createObjectStore('drafts'); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function CookingVideoScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ recipe?: string }>();
  const inventory = usePantryInventory();
  const [clips, setClips] = useState<LocalClip[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [template, setTemplate] = useState<(typeof STUDIO_TEMPLATES)[number]>('Quick Recipe');
  const [caption, setCaption] = useState('');
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [lookup, setLookup] = useState('');
  const [audience, setAudience] = useState<Audience>('public');
  const [rights, setRights] = useState(false);
  const [status, setStatus] = useState('Camera stays off until you open it.');
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [exported, setExported] = useState('');
  const [preview, setPreview] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [skipped, setSkipped] = useState<string[]>([]);
  const you = useRef<{ id: string; name: string } | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const clipsRef = useRef<LocalClip[]>([]);
  const camera = useRef<HTMLVideoElement | null>(null);
  const chosen = clips.find((clip) => clip.id === selected) || clips[0];
  const review = recipe && inventory.data ? pantryReadiness(recipe, inventory.data.stock, { assumeStaples: inventory.data.preferences.assumeStaples }) : null;
  const shots = shotChecklist(recipe || { title: '', ingredients: [], steps: [] });
  const ink = { color: colors.text, fontFamily: 'Figtree_600SemiBold' as const, fontSize: 15 };
  const muted = { color: colors.textMuted, lineHeight: 22, fontSize: 14 };
  const button = { minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 14, alignItems: 'center' as const, justifyContent: 'center' as const };

  useEffect(() => { clipsRef.current = clips; }, [clips]);
  useEffect(() => () => { stream.current?.getTracks().forEach((track) => track.stop()); clipsRef.current.forEach((clip) => URL.revokeObjectURL(clip.url)); }, []);
  useEffect(() => { studioYou().then(async (person) => { you.current = person?.id ? { id: person.id, name: person.name } : null; setSignedIn(await canUseAccount(person)); }).catch(() => setSignedIn(false)); }, []);
  useEffect(() => { if (!params.recipe) return; chefApi.recipe(String(params.recipe)).then((body) => setRecipe(body.recipe)).catch(() => setStatus('That recipe is not available to attach.')); }, [params.recipe]);

  async function addFiles(files: File[]) {
    const next: LocalClip[] = [];
    for (const file of files) {
      if (!/^video\/(mp4|webm|quicktime)$/.test(file.type)) { setStatus('Use an MP4, MOV, or WebM video.'); continue; }
      if (file.size > 60 * 1024 * 1024) { setStatus(`${file.name} is over 60 MB.`); continue; }
      const url = URL.createObjectURL(file);
      const duration = await mediaDuration(url);
      if (duration <= 0 || duration > 180) { URL.revokeObjectURL(url); setStatus('Each clip needs to be a playable video of 3 minutes or less.'); continue; }
      next.push({ id: crypto.randomUUID(), name: file.name, url, file, duration, start: 0, end: duration, label: file.name });
    }
    if (next.length) { setClips((current) => [...current, ...next].slice(0, 8)); setStatus(`${next.length} clip${next.length === 1 ? '' : 's'} added.`); }
  }

  function pickFiles() {
    if (Platform.OS !== 'web') { setStatus('Upload and recording for a cooking video are in the browser.'); return; }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'video/mp4,video/quicktime,video/webm';
    input.multiple = true;
    input.style.display = 'none';
    document.body.appendChild(input);
    input.onchange = () => { const files = Array.from(input.files || []); input.remove(); void addFiles(files); };
    input.addEventListener('cancel', () => input.remove(), { once: true });
    input.click();
  }

  async function openCamera() {
    if (Platform.OS !== 'web' || !navigator.mediaDevices?.getUserMedia) { setStatus('This browser cannot open the camera. Upload clips instead.'); return; }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: true });
      if (camera.current) { camera.current.srcObject = stream.current; await camera.current.play(); }
      setCameraOn(true);
      setStatus('Camera is on. Record when the food is in frame.');
    } catch {
      setStatus('Camera access was not allowed. Upload clips instead.');
    }
  }

  function startRecord() {
    if (!stream.current) return;
    chunks.current = [];
    const mime = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((type) => MediaRecorder.isTypeSupported(type));
    try {
      const media = new MediaRecorder(stream.current, mime ? { mimeType: mime } : undefined);
      recorder.current = media;
      media.ondataavailable = (event) => { if (event.data.size) chunks.current.push(event.data); };
      media.onstop = () => { const blob = new Blob(chunks.current, { type: media.mimeType || 'video/webm' }); const file = new File([blob], `cooking-${Date.now()}.webm`, { type: blob.type || 'video/webm' }); void addFiles([file]); setRecording(false); };
      media.start(1000);
      setRecording(true);
      setStatus('Recording. Stop when this shot is done.');
    } catch {
      setStatus('Recording is not supported in this browser. Upload clips instead.');
    }
  }

  function stopRecord() { if (recorder.current?.state === 'recording') recorder.current.stop(); }

  function move(index: number, delta: number) {
    const next = index + delta;
    if (next < 0 || next >= clips.length) return;
    setClips((current) => { const copy = [...current]; [copy[index], copy[next]] = [copy[next], copy[index]]; return copy; });
  }

  function trim(id: string, field: 'start' | 'end', value: number) {
    setClips((current) => current.map((clip) => {
      if (clip.id !== id) return clip;
      const start = field === 'start' ? Math.max(0, Math.min(value, clip.end - 0.4)) : clip.start;
      const end = field === 'end' ? Math.min(clip.duration, Math.max(value, clip.start + 0.4)) : clip.end;
      return { ...clip, start, end };
    }));
    setExported('');
  }

  function splitSelected() {
    if (!chosen) return;
    try {
      const [left, right] = splitClip(chosen, (chosen.start + chosen.end) / 2);
      setClips((current) => current.flatMap((clip) => clip.id === chosen.id ? [{ ...left, id: crypto.randomUUID() }, { ...right, id: crypto.randomUUID(), file: clip.file, url: clip.url }] : [clip]));
      setExported('');
      setStatus('Clip split into two ranges. The original file stays intact.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'That clip could not be split.');
    }
  }

  function applyAutoEdit() {
    const edited = autoEdit(clips, recipe, template);
    setClips(edited.clips);
    setTemplate(edited.template);
    setStatus(edited.note);
  }

  async function saveDraft() {
    if (Platform.OS !== 'web' || !you.current) { setStatus('Sign in on this browser to keep a draft on this device.'); return; }
    try {
      const db = await draftDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('drafts', 'readwrite');
        tx.objectStore('drafts').put({ clips: clips.map((clip) => ({ ...clip, url: '' })), recipeId: recipe?.id || '', caption, template, audience }, you.current?.id);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      });
      setStatus('Draft saved on this device. It is not published.');
    } catch {
      setStatus('The draft could not be saved. Browser storage may be full.');
    }
  }

  async function loadDraft() {
    if (Platform.OS !== 'web' || !you.current) { setStatus('Sign in to open a draft saved on this device.'); return; }
    const db = await draftDb();
    const saved = await new Promise<any>((resolve, reject) => {
      const tx = db.transaction('drafts', 'readonly');
      const request = tx.objectStore('drafts').get(you.current?.id);
      request.onsuccess = () => { db.close(); resolve(request.result); };
      request.onerror = () => reject(request.error);
    });
    if (!saved?.clips?.length) { setStatus('No cooking-video draft is saved on this device.'); return; }
    clipsRef.current.forEach((clip) => URL.revokeObjectURL(clip.url));
    setClips(saved.clips.map((clip: LocalClip) => ({ ...clip, url: URL.createObjectURL(clip.file) })));
    setCaption(saved.caption || '');
    setTemplate(STUDIO_TEMPLATES.includes(saved.template) ? saved.template : 'Quick Recipe');
    setAudience(saved.audience || 'public');
    if (saved.recipeId) chefApi.recipe(saved.recipeId).then((body) => setRecipe(body.recipe)).catch(() => undefined);
    setStatus('Draft restored on this device.');
  }

  async function sendClip(file: Blob) {
    const endpoint = `${getApiUrl()}/api/media/videos?personId=${encodeURIComponent(you.current?.id || '')}`;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const token = await getSessionToken(endpoint);
      const response = await fetch(endpoint, { method: 'POST', headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': file.type || 'video/webm' }, body: file });
      const body = await response.json().catch(() => ({}));
      if (response.status === 429 && attempt === 0) { await sleep(2500); continue; }
      if (!response.ok) throw new Error(body.error || 'The clip could not be uploaded.');
      return String(body.url);
    }
    throw new Error('The clip could not be uploaded.');
  }

  async function renderVideo() {
    if (!signedIn || !you.current) { setStatus('Sign in before rendering a video.'); return; }
    if (!clips.length || busy) return;
    setBusy(true);
    setExported('');
    try {
      const uploaded = [];
      for (const clip of clips) {
        setStatus(`Uploading ${clip.name}…`);
        const url = clip.uploaded || await sendClip(clip.file);
        setClips((current) => current.map((item) => item.id === clip.id ? { ...item, uploaded: url } : item));
        uploaded.push({ url, start: clip.start, end: clip.end });
      }
      const plan = normalizeComposition({ clips: uploaded, title: recipe?.title || '', caption, template, steps: recipe?.steps || [], recipeId: recipe?.id || '' });
      setStatus('Rendering a vertical video and keeping the original sound…');
      const created = await feedCall<{ job: { id: string } }>('/media/compositions', { method: 'POST', body: JSON.stringify(plan) });
      for (let attempt = 0; attempt < 60; attempt += 1) {
        const { job } = await feedCall<{ job: { status: string; url?: string; previewUrl?: string; error?: string; burnedText?: boolean } }>(`/media/jobs/${created.job.id}`);
        if (job.status === 'ready' && job.url) {
          setExported(job.url);
          setPreview(job.previewUrl || job.url);
          setStatus(job.burnedText ? 'Video ready. The title and caption are in the picture, and the original sound is kept.' : 'Video ready. The original sound is kept. The title stays with the post.');
          return;
        }
        if (job.status === 'failed') throw new Error(job.error || 'The video could not be rendered.');
        await sleep(1000);
      }
      throw new Error('Rendering is still going. Try the export again in a moment.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The video could not be rendered.');
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    if (!signedIn || !you.current) { setStatus('Sign in before publishing.'); return; }
    if (!exported) { setStatus('Render the video before publishing. Nothing was posted.'); return; }
    if (!rights) { setStatus('Confirm you can share this video and its audio. Nothing was posted.'); return; }
    if (busy) return;
    setBusy(true);
    try {
      await feedCall('/feed', { method: 'POST', body: JSON.stringify({ personId: you.current.id, text: caption || recipe?.title || 'Cooking video', kind: 'meal', photos: [], video: { url: exported }, audience, recipeId: recipe?.id || '', recipeTitle: recipe?.title || '', rightsConfirmed: true }) });
      setStatus(discoverEligible(audience) ? 'Posted. A public video can appear in Community and Cooking Reels.' : 'Posted for the audience you chose. It stays off public Discover.');
      router.push(audience === 'public' ? '/shorts' : '/challenges/feed?lane=following');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The post could not be sent.');
    } finally {
      setBusy(false);
    }
  }

  return <Page wide title="Cooking video" subtitle="Record or upload a few shots. Cuisine keeps them in your order, links one recipe, and posts only when you publish.">
    <Text style={muted}>{status}</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      <Pressable accessibilityRole="button" onPress={pickFiles} style={[button, { backgroundColor: colors.accentFill }]}><Text style={{ ...ink, color: colors.onAccent }}>Upload clips</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={openCamera} style={button}><Text style={ink}>Open camera</Text></Pressable>
      {cameraOn ? <Pressable accessibilityRole="button" onPress={recording ? stopRecord : startRecord} style={button}><Text style={ink}>{recording ? 'Stop recording' : 'Record clip'}</Text></Pressable> : null}
      <Pressable accessibilityRole="button" onPress={loadDraft} style={button}><Text style={ink}>Open draft</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={saveDraft} style={button}><Text style={ink}>Save draft</Text></Pressable>
    </View>
    {Platform.OS === 'web' ? <video ref={(node) => { camera.current = node; }} muted playsInline style={{ width: cameraOn ? 180 : 0, height: cameraOn ? 320 : 0, borderRadius: 16, backgroundColor: '#101b17', objectFit: 'cover' }} /> : <Text style={muted}>Open Cuisine in a browser to record from the camera.</Text>}
    <Text style={ink}>Clips</Text>
    {clips.map((clip, index) => <View key={clip.id} style={{ gap: 6, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: chosen?.id === clip.id ? colors.accent : colors.line }}>
      <Pressable accessibilityRole="button" onPress={() => setSelected(clip.id)}><Text style={ink}>{index + 1}. {clip.label}</Text><Text style={muted}>{(clip.end - clip.start).toFixed(1)} seconds</Text></Pressable>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Move clip earlier" onPress={() => move(index, -1)} style={button}><Text style={ink}>Earlier</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Move clip later" onPress={() => move(index, 1)} style={button}><Text style={ink}>Later</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Remove clip" onPress={() => { setClips((current) => { const rest = current.filter((item) => item.id !== clip.id); if (!rest.some((item) => item.url === clip.url)) URL.revokeObjectURL(clip.url); return rest; }); setExported(''); }} style={button}><Text style={ink}>Remove</Text></Pressable>
      </View>
    </View>)}
    {chosen ? <View style={{ gap: 8 }}>
      <Text style={ink}>Trim {chosen.label}</Text>
      <Text style={muted}>Start {chosen.start.toFixed(1)}s · End {chosen.end.toFixed(1)}s</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Pressable accessibilityRole="button" onPress={() => trim(chosen.id, 'start', chosen.start + 0.5)} style={button}><Text style={ink}>Later start</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => trim(chosen.id, 'end', chosen.end - 0.5)} style={button}><Text style={ink}>Earlier end</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={splitSelected} style={button}><Text style={ink}>Split clip</Text></Pressable>
      </View>
      <Video key={chosen.url} source={{ uri: chosen.url }} style={{ width: 220, height: 390, borderRadius: 18, backgroundColor: '#101b17' }} resizeMode={ResizeMode.COVER} useNativeControls />
    </View> : <Text style={muted}>Upload clips or record the first shot.</Text>}
    <Text style={ink}>Style</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{STUDIO_TEMPLATES.map((item) => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: template === item }} onPress={() => { setTemplate(item); setExported(''); }} style={[button, template === item ? { backgroundColor: colors.accentSoft, borderColor: colors.accent } : null]}><Text style={ink}>{item}</Text></Pressable>)}</View>
    <Text style={muted}>A style changes the title and step text. It does not change the recipe.</Text>
    <Pressable accessibilityRole="button" onPress={applyAutoEdit} style={button}><Text style={ink}>Auto Edit</Text></Pressable>
    <Text style={ink}>Caption you write</Text>
    <TextInput value={caption} onChangeText={setCaption} placeholder="A line you want on the video" placeholderTextColor={colors.textMuted} accessibilityLabel="On-screen caption" style={{ minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, color: colors.text }} />
    <Text style={muted}>Speech is not transcribed. This caption is only the text you type.</Text>
    <Text style={ink}>Recipe</Text>
    {recipe ? <View style={{ gap: 8 }}>
      <Text style={ink}>{recipe.title}</Text>
      <Text style={muted}>{recipe.cuisine ? `${recipe.cuisine} · ` : ''}{recipe.steps?.length || 0} written steps. The video does not replace this recipe.</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={button}><Text style={ink}>View recipe</Text></Pressable>
      {shots.map((shot) => <Pressable key={shot.id} accessibilityRole="checkbox" accessibilityState={{ checked: skipped.includes(shot.id) }} onPress={() => setSkipped((current) => current.includes(shot.id) ? current.filter((id) => id !== shot.id) : [...current, shot.id])} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={muted}>{skipped.includes(shot.id) ? 'Skipped' : 'Suggested'} · {shot.prompt}</Text></Pressable>)}
      {review ? <Text style={muted}>{inventory.loading ? 'Checking your pantry…' : review.label}</Text> : <Text style={muted}>Pantry amounts appear when a pantry is saved on this device.</Text>}
      {review?.lines.filter((line) => line.state === 'missing').map((line) => <Text key={line.name} style={muted}>{line.text}</Text>)}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Pressable accessibilityRole="button" onPress={async () => { if (!review) return; setStatus(await addPantryGroceries(recipe.id, review)); }} style={button}><Text style={ink}>Add missing to grocery list</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push('/home/meal-plan')} style={button}><Text style={ink}>Open meal plan</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push(`/studio/host?recipe=${encodeURIComponent(recipe.id)}`)} style={button}><Text style={ink}>Cook together</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push(`/cookbook/create?source=${encodeURIComponent(recipe.id)}`)} style={button}><Text style={ink}>Customize recipe</Text></Pressable>
      </View>
      <Pressable accessibilityRole="button" onPress={() => setRecipe(null)}><Text style={{ ...ink, color: colors.accent }}>Choose a different recipe</Text></Pressable>
    </View> : <>
      <TextInput value={lookup} onChangeText={setLookup} placeholder="Search a published recipe" placeholderTextColor={colors.textMuted} accessibilityLabel="Find a recipe to attach" style={{ minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, color: colors.text }} />
      <RecipeLookup query={lookup} onQuery={setLookup} offerCreate={false} actionLabel="Attach" label="Published recipes" onPick={(item) => { setRecipe(item); setLookup(''); chefApi.recipe(item.id).then((body) => setRecipe(body.recipe)).catch(() => undefined); }} />
      <Text style={muted}>A video can be published without a recipe. Attaching one uses the written ingredients and steps.</Text>
    </>}
    {preview ? <Video source={{ uri: videoSource(preview) }} style={{ width: 220, height: 390, borderRadius: 18, backgroundColor: '#101b17' }} resizeMode={ResizeMode.COVER} useNativeControls /> : null}
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: rights }} onPress={() => setRights((value) => !value)} style={button}><Text style={ink}>{rights ? '✓' : '○'} I made this video or have permission to share it, including its audio.</Text></Pressable>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{(['public', 'followers', 'private'] as Audience[]).map((item) => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: audience === item }} onPress={() => setAudience(item)} style={[button, audience === item ? { backgroundColor: colors.accentSoft, borderColor: colors.accent } : null]}><Text style={ink}>{item === 'public' ? 'Public' : item === 'followers' ? 'Followers' : 'Only me'}</Text></Pressable>)}</View>
    <Text style={muted}>{discoverEligible(audience) ? 'A public post can be shown in Discover.' : 'Followers-only and private posts stay out of public Discover.'}</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      <Pressable accessibilityRole="button" disabled={!clips.length || busy} onPress={renderVideo} style={[button, { backgroundColor: colors.accentFill, opacity: clips.length && !busy ? 1 : 0.5 }]}><Text style={{ ...ink, color: colors.onAccent }}>{busy ? 'Working…' : 'Render video'}</Text></Pressable>
      <Pressable accessibilityRole="button" disabled={!exported || busy} onPress={publish} style={[button, { opacity: exported && !busy ? 1 : 0.5 }]}><Text style={ink}>Publish</Text></Pressable>
    </View>
  </Page>;
}
