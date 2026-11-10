import { requestJson } from '@/lib/http';
import { recordingCommand, spokenLabels, labelReview, studioDraft } from '../../../shared/studio-facts';
import { Icon } from '@/kit/Icon';
import { Craft, EMPTY_CRAFT, Range, StudioCraft } from '@/features/studio/StudioCraft';
import { pantryReadiness } from '../../../shared/pantry-match';
import { STUDIO_TEMPLATES, autoEdit, discoverEligible, filmLabels, normalizeComposition, recipeCover, shotChecklist, splitClip } from '../../../shared/studio-edit';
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
import { Image, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { recordEvent } from '@/lib/events';
import { useTheme } from '@/theme/ThemeProvider';

type LocalClip = { id: string; name: string; url: string; file: Blob; duration: number; start: number; end: number; label: string; uploaded?: string; kind?: 'video' | 'photo' };
type SpeechRecognition = { continuous:boolean; interimResults:boolean; onend?:()=>void; onerror?:()=>void; onresult:(event:SpeechRecognitionEvent)=>void; start:()=>void; stop:()=>void };
type SpeechRecognitionEvent = {results:ArrayLike<ArrayLike<{transcript:string}>>};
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
  const [labels, setLabels] = useState<{ kind: string; text: string; start: number; end: number; confirmed?: boolean; source?: string }[]>([]);
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [lookup, setLookup] = useState('');
  const [audience, setAudience] = useState<Audience>('public');
  const [rights, setRights] = useState(false);
  const [status, setStatus] = useState('Camera stays off until you open it.');
  const [busy, setBusy] = useState(false);
  const publishing = useRef(false);
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [stage, setStage] = useState<'start' | 'record' | 'review'>('start');
  const [cameraOn, setCameraOn] = useState(false);
  const [exported, setExported] = useState('');
  const [preview, setPreview] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [tool, setTool] = useState('Clips');
  const [advanced, setAdvanced] = useState(false);
  const [shareOptions, setShareOptions] = useState(false);
  const [renderJob, setRenderJob] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [handsFree,setHandsFree] = useState(false);
  const [visualConsent,setVisualConsent] = useState(false);
  const [mealTags,setMealTags]=useState<string[]>([]);
  const [cuisineTag,setCuisineTag]=useState('');
  const [cookingMinutes,setCookingMinutes]=useState('');
  const [questions,setQuestions] = useState<{text:string;answer:string}[]>([]);
  const [draftNote,setDraftNote] = useState('');
  const [previousClips,setPreviousClips] = useState<LocalClip[]|null>(null);
  const originalUrls=useRef(new Set<string>());
  const photoSeconds=useRef(5);
  const [skipped, setSkipped] = useState<string[]>([]);
  const you = useRef<{ id: string; name: string } | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const recordingRef = useRef(false);
  const pausedRef = useRef(false);
  const capturedAt=useRef(0);
  const captureLimit=useRef<ReturnType<typeof setTimeout>|null>(null);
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
  useEffect(() => { recordingRef.current = recording; }, [recording]);
  useEffect(() => { pausedRef.current = paused; }, [paused]);
  useEffect(() => { if (!cameraOn || !camera.current || !stream.current) return; camera.current.srcObject = stream.current; void camera.current.play().catch(() => undefined); }, [cameraOn]);
  useEffect(() => () => { if(captureLimit.current)clearTimeout(captureLimit.current);stream.current?.getTracks().forEach((track) => track.stop()); clipsRef.current.forEach((clip) => URL.revokeObjectURL(clip.url)); }, []);
  useEffect(() => { studioYou().then(async (person) => { you.current = person?.id ? { id: person.id, name: person.name } : null; setSignedIn(await canUseAccount(person)); }).catch(() => setSignedIn(false)); }, []);
  useEffect(() => { if (!params.recipe) return; chefApi.recipe(String(params.recipe)).then((body) => setRecipe(body.recipe)).catch(() => setStatus('That recipe is not available to attach.')); }, [params.recipe]);
  useEffect(() => {
    if (!cameraOn || !handsFree || Platform.OS !== 'web') return undefined;
    const Ctor = (window as unknown as { SpeechRecognition?: new () => SpeechRecognition; webkitSpeechRecognition?: new () => SpeechRecognition }).SpeechRecognition
      || (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognition }).webkitSpeechRecognition;
    if (!Ctor) return undefined;
    const heard = new Ctor();
    heard.continuous = true;
    heard.interimResults = false;
    heard.onend=()=>setHandsFree(false);
    heard.onerror=()=>{setHandsFree(false);setStatus('Voice cues stopped. Recording buttons remain available.');};
    heard.onresult = (event: SpeechRecognitionEvent) => {
      const said = Array.from(event.results).slice(-1)[0]?.[0]?.transcript.toLowerCase() || '';
      const action=recordingCommand(said);
      if(action==='pause')pauseSegment();
      else if(action==='continue')continueSegment();
    };
    try { heard.start(); } catch { setStatus('Voice cues are unavailable here. Use the Pause and Record buttons.'); }
    return () => { try { heard.stop(); } catch { /* already stopped */ } };
  }, [cameraOn,handsFree]);

  async function addFiles(files: File[], recordedDuration=0) {
    const next: LocalClip[] = [];
    for (const file of files) {
      if (/^image\/(jpeg|png|webp)$/.test(file.type)) {
        if (file.size > 8 * 1024 * 1024) { setStatus(`${file.name} is over 8 MB.`); continue; }
        const url = URL.createObjectURL(file);
        next.push({ id: crypto.randomUUID(), name: file.name, url, file, duration: 4, start: 0, end: 4, label: file.name, kind: 'photo' });
        continue;
      }
      if (!/^video\/(mp4|webm|quicktime)$/.test(file.type)) { setStatus('Use an MP4, MOV, or WebM video, or a JPEG, PNG, or WebP photo.'); continue; }
      if (file.size > 60 * 1024 * 1024) { setStatus(`${file.name} is over 60 MB.`); continue; }
      const url = URL.createObjectURL(file);
      const duration = (await mediaDuration(url)) || recordedDuration;
      if (duration < 0.4 || duration > 180) { URL.revokeObjectURL(url); setStatus('Each clip needs to be a playable video of 3 minutes or less.'); continue; }
      next.push({ id: crypto.randomUUID(), name: file.name, url, file, duration, start: 0, end: duration, label: file.name });
    }
    if (next.length) { setClips((current) => [...current, ...next].slice(0, 8)); setStatus(`${next.length} clip${next.length === 1 ? '' : 's'} added.`); }
  }

  function pickFiles(accept = 'video/mp4,video/quicktime,video/webm', after?: 'review') {
    if (Platform.OS !== 'web') { setStatus('Upload and recording for a cooking video are in the browser.'); return; }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = true;
    input.style.display = 'none';
    document.body.appendChild(input);
    input.onchange = () => { const files = Array.from(input.files || []); input.remove(); void addFiles(files).then(() => { if (after) setStage(after); }); };
    input.addEventListener('cancel', () => input.remove(), { once: true });
    input.click();
  }

  async function openCamera() {
    if (Platform.OS !== 'web' || !navigator.mediaDevices?.getUserMedia) { setStatus('This browser cannot open the camera. Upload clips instead.'); return; }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: true });
      setCameraOn(true);
      setStatus('Camera is on. Record when the food is in frame.');
    } catch {
      setStatus('Camera access was not allowed. Upload clips instead.');
    }
  }

  function startRecord() {
    if (!stream.current || recorder.current?.state==='recording') return;
    chunks.current = [];
    const mime = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((type) => MediaRecorder.isTypeSupported(type));
    try {
      const media = new MediaRecorder(stream.current, mime ? { mimeType: mime } : undefined);
      recorder.current = media;
      media.ondataavailable = (event) => { if (event.data.size) chunks.current.push(event.data); };
      media.onstop = () => { if(captureLimit.current)clearTimeout(captureLimit.current); const elapsed=Math.min(180,(Date.now()-capturedAt.current)/1000); recordingRef.current=false; const blob = new Blob(chunks.current, { type: media.mimeType || 'video/webm' }); const file = new File([blob], `cooking-${Date.now()}.webm`, { type: blob.type || 'video/webm' }); void addFiles([file],elapsed); setRecording(false); };
      media.start(1000); capturedAt.current=Date.now();recordingRef.current=true;
      captureLimit.current=setTimeout(()=>{stopRecord();setPaused(true);setStatus('Three-minute segment captured. Continue with another step when ready.');},179000);
      setRecording(true);
      setPaused(false);
      setStatus('Recording. Say “Cuisine, pause” or tap Pause between steps.');
    } catch {
      setStatus('Recording is not supported in this browser. Upload clips instead.');
    }
  }

  function beep() {
    if (Platform.OS !== 'web') return;
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
    osc.onended = () => void ctx.close();
  }

  function stopRecord() { if (recorder.current?.state === 'recording') recorder.current.stop(); }

  function pauseSegment() {
    if (!recordingRef.current) { setPaused(true); setStatus('Paused. Say “Cuisine, continue” or tap Record for the next step. This wait is not recorded.'); beep(); return; }
    stopRecord();
    setPaused(true);
    // Feedback is delayed until the recorder has stopped so it stays out of the segment.
    setTimeout(beep, 200);
    setStatus('Paused. The wait stays out of the video. Say “Cuisine, continue” when you are ready.');
  }

  function continueSegment() {
    if (recordingRef.current) return;
    setPaused(false);
    startRecord();
  }

  function move(index: number, delta: number) {
    const next = index + delta;
    if (next < 0 || next >= clips.length) return;
    setPreviousClips(clips); setClips((current) => { const copy = [...current]; [copy[index], copy[next]] = [copy[next], copy[index]]; return copy; });
  }

  function trim(id: string, field: 'start' | 'end', value: number) {
    setPreviousClips(clips); setClips((current) => current.map((clip) => {
      if (clip.id !== id) return clip;
      const start = field === 'start' ? Math.max(0, Math.min(value, clip.end - 0.4)) : clip.start;
      const end = field === 'end' ? Math.min(clip.duration, Math.max(value, clip.start + 0.4)) : clip.end;
      return { ...clip, start, end, ...(clip.kind==='photo'?{uploaded:undefined}:{}) };
    }));
    setExported('');
  }

  function splitSelected() {
    if (!chosen) return;
    try {
      setPreviousClips(clips);
      const [left, right] = splitClip(chosen, (chosen.start + chosen.end) / 2);
      setClips((current) => current.flatMap((clip) => clip.id === chosen.id ? [{ ...left, id: crypto.randomUUID() }, { ...right, id: crypto.randomUUID(), file: clip.file, url: clip.url }] : [clip]));
      setExported('');
      setStatus('Clip split into two ranges. The original file stays intact.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'That clip could not be split.');
    }
  }

  function makeFilm() {
    if (!recipe && !craft.captions.length) { setTool('Voice'); setStatus('Transcribe your speech or link a recipe before proposing labels. Missing amounts are never guessed.'); return; }
    if (!clips.length) { setStatus('Add at least one clip. Photos become still-image segments; they do not demonstrate an unrecorded action.'); return; }
    const cover = ''; // Only creator-selected media belongs in this video.
    const total = clips.reduce((sum, clip) => sum + Math.max(0, clip.end - clip.start), 0) + (cover ? 2.5 : 0);
    const next=craft.captions.length?spokenLabels(craft.captions):filmLabels(recipe,total).map(label=>({...label,source:'recipe',confirmed:false}));
    setLabels(next); setTool('Labels');
    setTemplate('Step-by-Step');
    setExported('');
    setStatus(next.length ? 'Review the labels. They stay in the project. This host does not write them onto the video.' : 'This recipe has no title, ingredients, or steps to place on the video.');
  }

  function applyAutoEdit() {
    const edited = autoEdit(clips, recipe, template);
    setClips(edited.clips);
    setTemplate(edited.template);
    setStatus(edited.note);
  }

  async function saveDraft() {
    if (Platform.OS !== 'web' || !you.current) { setStatus('Sign in on this browser to keep a draft on this device.'); return; }
    const draftOwner = you.current.id;
    try {
      const db = await draftDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('drafts', 'readwrite');
        tx.objectStore('drafts').put(studioDraft({clips,recipe,caption,template,audience,labels,craft,skipped,questions,foodTags:{meals:mealTags,cuisine:cuisineTag,minutes:cookingMinutes}}), draftOwner);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      });
      setDraftNote('Draft saved on this device. It is not published.');
    } catch {
      setDraftNote('Draft not saved. Browser storage may be full.');
    }
  }

  async function loadDraft() {
    if (Platform.OS !== 'web' || !you.current) { setStatus('Sign in to open a draft saved on this device.'); return; }
    const draftOwner = you.current.id;
    const db = await draftDb();
    const saved = await new Promise<any>((resolve, reject) => {
      const tx = db.transaction('drafts', 'readonly');
      const request = tx.objectStore('drafts').get(draftOwner);
      request.onsuccess = () => { db.close(); resolve(request.result); };
      request.onerror = () => reject(request.error);
    });
    if (!Array.isArray(saved?.clips)) { setStatus('No cooking-video draft is saved on this device.'); return; }
    clipsRef.current.forEach((clip) => URL.revokeObjectURL(clip.url));
    setClips(saved.clips.map((clip: LocalClip) => ({ ...clip, url: URL.createObjectURL(clip.file) })));
    setMealTags(saved.foodTags?.meals||[]);setCuisineTag(saved.foodTags?.cuisine||'');setCookingMinutes(String(saved.foodTags?.minutes||''));
    setQuestions(saved.questions||[]);setLabels(saved.labels||[]);setCraft(saved.craft||EMPTY_CRAFT);setSkipped(saved.skipped||[]);setRecipe(saved.recipe||null);
    setCaption(saved.caption || '');
    setTemplate(STUDIO_TEMPLATES.includes(saved.template) ? saved.template : 'Quick Recipe');
    setAudience(saved.audience || 'public');
    setStage('review');
    if (saved.recipeId && !saved.recipe) {
      chefApi.recipe(saved.recipeId).then((body) => {
        if (you.current?.id === draftOwner) setRecipe((current) => current || body.recipe);
      }).catch(() => undefined);
    }
    setPreviousClips(null);setStatus('Draft restored on this device.');
  }

  async function sendClip(file: Blob) {
    const endpoint=/^image\//.test(file.type)?`${getApiUrl()}/api/media/photo-clips?seconds=${photoSeconds.current}`:`${getApiUrl()}/api/media/videos?personId=${encodeURIComponent(you.current?.id || '')}`;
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

  const [craft, setCraft] = useState<Craft>(EMPTY_CRAFT);
  useEffect(()=>{ if((!clips.length&&!previousClips)||!you.current||Platform.OS!=='web')return; const timer=setTimeout(()=>void saveDraft(),1000);return()=>clearTimeout(timer); },[clips,caption,template,audience,labels,craft,skipped,recipe,questions,mealTags,cuisineTag,cookingMinutes]);
  const editSignature=JSON.stringify([clips.map(({id,start,end,label})=>({id,start,end,label})),labels,craft,recipe?.id,caption,template]);
  const editSignatureRef=useRef(editSignature);
  useEffect(()=>{editSignatureRef.current=editSignature;setExported('');setPreview('');},[editSignature]);
  useEffect(()=>{clips.forEach(clip=>originalUrls.current.add(clip.url));},[clips]);
  useEffect(()=>()=>originalUrls.current.forEach(url=>URL.revokeObjectURL(url)),[]);

  // Upload each clip once; render and the smart tools both work from the uploaded copies.
  async function uploadClips(): Promise<Range[]> {
    if (!signedIn || !you.current) throw new Error('Sign in before editing with Studio tools.');
    if (!clips.length) throw new Error('Add a clip first.');
    const ranges: Range[] = [];
    for (const clip of clips) {
      setStatus(`Uploading ${clip.name}…`);
      photoSeconds.current=clip.end-clip.start;
      const url = clip.uploaded || await sendClip(clip.file);
      setClips((current) => current.map((item) => item.id === clip.id ? { ...item, uploaded: url } : item));
      ranges.push({ url, start:clip.kind==='photo'?0:clip.start, end:clip.kind==='photo'?clip.end-clip.start:clip.end });
    }
    return ranges;
  }
  // A smart edit returns new ranges of the same uploads; they become the clip list.
  function applyClips(ranges: Range[]) {
    if (editSignature !== editSignatureRef.current) throw new Error('Your project changed while preparing the cut. Try again.');
    if (labels.length || craft.captions.length || craft.narration) {
      throw new Error('Remove timed labels, captions, or narration before applying a smart cut.');
    }
    setPreviousClips(clipsRef.current);
    setClips((current) => ranges.map((range, index) => { const source = current.find((item) => item.uploaded === range.url); return source ? { ...source, id: `${source.id}-${index}-${range.start}`, start: range.start, end: range.end, label: `${source.label}` } : null; }).filter((item): item is LocalClip => Boolean(item)));
    setExported('');
  }

  async function reviewFootage() {
    if(!visualConsent){setStatus('Confirm sending sampled frames and speech captions first.');return;}
    if(busy)return;setBusy(true);
    try {const uploaded=await uploadClips();const result=await requestJson<{questions:string[];note:string}>(`${getApiUrl()}/api/media/label-review`,{method:'POST',body:JSON.stringify({clips:uploaded,captions:craft.captions,consent:true})},'Footage review failed.',120000);setQuestions(result.questions.map(text=>({text,answer:''})));setStatus(result.note);}catch(error){setStatus(error instanceof Error?error.message:'Footage review failed.');}finally{setBusy(false);}
  }

  async function proposeFirstCut() {
    if (busy || !clips.length) return;
    if (labels.length || craft.captions.length || craft.narration) {
      setStatus('This project has timed labels, captions, or narration. Review those tracks in Advanced Editor before changing the cut.');
      return;
    }
    setBusy(true);
    const signature = editSignatureRef.current;
    try {
      const ranges = await uploadClips();
      const result = await requestJson<{ clips: Range[]; note: string }>(`${getApiUrl()}/api/media/smart-edit`, {
        method: 'POST',
        body: JSON.stringify({ mode: 'highlights', clips: ranges, target: 30 }),
      }, 'A first cut could not be prepared.', 120000);
      if (signature !== editSignatureRef.current) throw new Error('Your project changed while preparing the cut. Try again.');
      if (!result.clips.length) throw new Error('No usable highlights were found. Your clips are still available.');
      applyClips(result.clips);
      setStatus('First cut ready. Review the clips or undo the cut before rendering.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'A first cut could not be prepared.');
    } finally {
      setBusy(false);
    }
  }

  async function downloadVideo() {
    if (Platform.OS !== 'web' || !exported || !renderJob || downloading) return;
    setDownloading(true);
    try {
      const { job } = await feedCall<{ job: { status: string; previewUrl?: string; url?: string } }>(`/media/jobs/${encodeURIComponent(renderJob)}`);
      if (job.status !== 'ready' || job.url !== exported || !job.previewUrl) {
        throw new Error('This export is unavailable. Render the video again.');
      }
      const response = await fetch(videoSource(job.previewUrl));
      if (!response.ok || !response.headers.get('content-type')?.startsWith('video/')) {
        throw new Error('The MP4 could not be downloaded. Try again.');
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'cuisine-studio.mp4';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      setStatus('MP4 download started.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The MP4 could not be downloaded.');
    } finally {
      setDownloading(false);
    }
  }

  async function renderVideo() {
    if (!signedIn || !you.current) { setStatus('Sign in before rendering a video.'); return; }
    if (!clips.length || busy) return;
    if(labels.some(label=>!label.text.trim())||labelReview(labels).length){setTool('Labels');setStatus('Confirm or remove proposed labels before rendering.');return;}
    setBusy(true);
    const renderingSignature=editSignatureRef.current;
    setExported('');
    try {
      const uploaded = await uploadClips();
      const plan = normalizeComposition({ clips: uploaded, title: recipe?.title || '', caption, template, steps: [], recipeId: recipe?.id || '', labels, cover: '', ...craft });
      setStatus('Rendering your vertical video…');
      const created = await feedCall<{ job: { id: string } }>('/media/compositions', { method: 'POST', body: JSON.stringify(plan) });
      for (let attempt = 0; attempt < 60; attempt += 1) {
        const { job } = await feedCall<{ job: { status: string; url?: string; previewUrl?: string; error?: string; burnedText?: boolean; coverUsed?: boolean } }>(`/media/jobs/${created.job.id}`);
        if (job.status === 'ready' && job.url) {
          if(renderingSignature!==editSignatureRef.current)throw new Error('Your project changed during rendering. Render the updated version before publishing.');
          setRenderJob(created.job.id);
          setExported(job.url);
          setPreview(job.previewUrl || job.url);
          setStatus('Video ready with your selected labels and sound settings. Review the rendered preview before publishing.');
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
    if(!recipe&&cookingMinutes.trim()&&(!Number.isFinite(Number(cookingMinutes))||Number(cookingMinutes)<0||Number(cookingMinutes)>1440)){setStatus('Cooking time must be between 0 and 1440 minutes.');return;}
    if (!exported) { setStatus('Render the video before publishing. Nothing was posted.'); return; }
    if (!rights) { setStatus('Confirm you can share this video and its audio. Nothing was posted.'); return; }
    if (busy || publishing.current) return;
    publishing.current = true;
    setBusy(true);
    try {
      await feedCall('/feed', { method: 'POST', body: JSON.stringify({ personId: you.current.id, text: caption || recipe?.title || 'Cooking video', kind: 'meal', photos: [], video: { url: exported }, audience, recipeId: recipe?.id || '', recipeTitle: recipe?.title || '', meals:recipe?.meals||mealTags,meal:mealTags[0]||'',cuisine:recipe?.cuisine||cuisineTag,minutes:recipe?.minutes||Number(cookingMinutes)||0, rightsConfirmed: true }) });
      recordEvent('video.published', 'recipe', recipe?.id || '');
      setStatus(discoverEligible(audience) ? 'Posted. A public video can appear in Community and Cooking Reels.' : 'Posted for the audience you chose. It stays off public Discover.');
      router.push(audience === 'public' ? '/shorts' : '/challenges/feed?lane=following');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The post could not be sent.');
    } finally {
      publishing.current = false;
      setBusy(false);
    }
  }

  const stepLine = recipe?.steps?.[clips.length]?.slice(0, 72) || 'Preparing ingredients';
  const vague = (recipe?.ingredients || []).filter((item) => /^(oil|stock|pepper|rice)$/i.test(item.name) && !item.note);
  return <Page wide title="Cuisine Studio" subtitle="Record or upload. Review your cut, then download or share it.">
    {stage === 'start' ? <View style={{ gap: 14, maxWidth: 520 }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 28, lineHeight: 34 }}>Start with the food</Text>
      <Text style={muted}>The dish name can wait. Camera stays off until you open it. A photo stays a still frame and is not played as a cooking technique.</Text>
      <Pressable accessibilityRole="button" onPress={() => setStage('record')} style={{ minHeight: 64, borderRadius: 20, backgroundColor: colors.accentFill, justifyContent: 'center', paddingHorizontal: 18 }}><Text style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Record a step</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={() => pickFiles('video/mp4,video/quicktime,video/webm,image/jpeg,image/png,image/webp', 'review')} style={{ minHeight: 64, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, justifyContent: 'center', paddingHorizontal: 18 }}><Text style={{ ...ink, fontSize: 18 }}>Upload video or photos</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={()=>setTool('Recipe')} style={{...button,minHeight:64}}><Text style={{...ink,fontSize:18}}>Use a recipe</Text></Pressable>
      {tool==='Recipe'?<View style={{gap:8}}><TextInput accessibilityLabel="Find a recipe before recording" value={lookup} onChangeText={setLookup} placeholder="Search saved or published recipes" placeholderTextColor={colors.textMuted} style={{...button,color:colors.text}}/><RecipeLookup query={lookup} onQuery={setLookup} offerCreate={false} actionLabel="Use recipe" onPick={item=>{setRecipe(item);setLookup('');setTool('Clips');setStatus(`${item.title} linked. Record or upload when ready.`);}}/></View>:null}
      {recipe?<Text style={ink}>Linked recipe · {recipe.title}</Text>:null}
      <Pressable accessibilityRole="button" onPress={()=>void loadDraft().catch(()=>setStatus('The saved draft could not be opened.'))} style={{ minHeight: 48, justifyContent: 'center' }}><Text style={{ ...ink, color: colors.accent }}>Open a saved draft</Text></Pressable>
    </View> : null}
    {stage === 'record' ? <View style={{ gap: 12, maxWidth: 480 }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Step {clips.length + 1} · {stepLine}</Text>
      {paused ? <Text accessibilityLiveRegion="polite" style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Paused</Text> : null}
      {cameraOn && Platform.OS === 'web' ? <video ref={(node) => { camera.current = node; }} muted playsInline style={{ width: '100%', aspectRatio: '9 / 16', maxHeight: 520, borderRadius: 24, backgroundColor: '#1B1914', objectFit: 'cover' }} /> : <View style={{ width: '100%', aspectRatio: '9 / 16', maxHeight: 520, borderRadius: 24, backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center', padding: 24 }}><Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18, textAlign: 'center' }}>Camera preview</Text><Text style={[muted, { textAlign: 'center' }]}>The camera stays off until you open it. Nothing is recorded yet.</Text></View>}
      {!cameraOn ? <Pressable accessibilityRole="button" onPress={openCamera} style={{ minHeight: 56, borderRadius: 28, backgroundColor: colors.accentFill, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold', fontSize: 17 }}>Open camera</Text></Pressable> : <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable accessibilityRole="button" onPress={recording ? undefined : continueSegment} style={{ flex: 1, minHeight: 56, borderRadius: 28, backgroundColor: recording ? colors.surfaceSoft : colors.accentFill, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: recording ? colors.textMuted : colors.onAccent, fontFamily: 'Figtree_700Bold' }}>{recording ? '● Recording' : 'Record'}</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={pauseSegment} style={{ flex: 1, minHeight: 56, borderRadius: 28, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}><Text style={ink}>Pause</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => { if(recording)stopRecord();stream.current?.getTracks().forEach(track=>track.stop());stream.current=null;setCameraOn(false);setHandsFree(false);setStage('review'); }} style={{ flex: 1, minHeight: 56, borderRadius: 28, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}><Text style={ink}>Finish</Text></Pressable>
      </View>}
      <Pressable accessibilityRole="checkbox" accessibilityState={{checked:handsFree}} aria-checked={handsFree} onPress={()=>setHandsFree(value=>!value)} style={button}><Text style={ink}>{handsFree?'✓':'○'} Hands-free voice commands</Text></Pressable>
      <Text style={muted}>Optional voice commands may send audio to your browser’s speech service. Review command words in your clips before export.</Text>
      <Text style={muted}>Say “Cuisine, pause” between steps and “Cuisine, continue” when you are ready. The buttons do the same thing. A short beep confirms it. The wait is not recorded.</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>{clips.map((clip, index) => <Pressable key={clip.id} accessibilityRole="button" accessibilityLabel={`Remove step ${index + 1}`} onPress={() => setClips((current) => current.filter((item) => item.id !== clip.id))} style={{ width: 64, height: 84, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center' }}>{clip.kind === 'photo' ? <Image source={{ uri: clip.url }} style={{ width: 64, height: 84 }} /> : <Text style={muted}>{index + 1}</Text>}</Pressable>)}</View>
    </View> : null}
    <Text accessibilityLiveRegion="polite" style={muted}>{status}</Text>{draftNote?<Text style={muted}>{draftNote}</Text>:null}
    {stage === 'review' && (clips.length || cameraOn) ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      <Pressable accessibilityRole="button" onPress={() => pickFiles('video/mp4,video/quicktime,video/webm,image/jpeg,image/png,image/webp')} style={[button, { backgroundColor: colors.accentFill }]}><Text style={{ ...ink, color: colors.onAccent }}>Add clips or photos</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={() => setStage('record')} style={button}><Text style={ink}>Record another step</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={saveDraft} style={button}><Text style={ink}>Save draft</Text></Pressable>
    </View> : null}
    {stage === 'review' ? <Text style={muted}>Preview → Fix labels → Choose sound → Publish. Labels use the written recipe or words you type. They are not guessed from the picture.</Text> : null}
    {stage === 'review' && vague.length ? <View style={{ gap: 4 }}>{vague.map((item) => <Text key={item.name} style={muted}>Confirm this ingredient: {item.name}. The recipe does not say which kind.</Text>)}</View> : null}
    {stage === 'review' && labels.length ? <Text style={ink}>Review proposed labels. Speech takes priority; no quantities are inferred from pictures.</Text> : null}
    {stage === 'review' ? <>
    {previousClips?<Pressable accessibilityRole="button" onPress={()=>{setClips(previousClips);setPreviousClips(null);}} style={button}><Text style={ink}>Undo clip edit</Text></Pressable>:null}
    </> : null}
    {/* Later steps appear once there is footage and the cook taps Finish. */}
    {stage === 'review' && clips.length ? <>
    {chosen?(chosen.kind==='photo'?<Image source={{uri:chosen.url}} style={{width:'100%',maxWidth:480,height:400,borderRadius:22}} resizeMode="contain" accessibilityLabel="Still photo preview"/>:<Video source={{uri:chosen.url}} style={{width:'100%',maxWidth:480,height:400,borderRadius:22,backgroundColor:'#101b17'}} resizeMode={ResizeMode.CONTAIN} useNativeControls/>):null}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: !advanced }} onPress={() => { setAdvanced(false); setTool('Clips'); }} style={button}><Text style={ink}>Quick Create</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityState={{ selected: advanced }} onPress={() => setAdvanced(true)} style={button}><Text style={ink}>Advanced Editor</Text></Pressable>
    </View>
    {!advanced && tool !== 'Publish' ? <View style={{ gap: 8 }}>
      <Text style={ink}>{clips.length} {clips.length === 1 ? 'clip' : 'clips'} · {Math.round(clips.reduce((total, clip) => total + clip.end - clip.start, 0))} s</Text>
      <Text style={muted}>Start with a suggested cut of up to 30 seconds, or render your current clips. Open Advanced Editor to refine the same project.</Text>
      <Pressable accessibilityRole="button" disabled={busy} onPress={proposeFirstCut} style={button}><Text style={ink}>Suggest a first cut</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={() => setTool('Publish')} style={button}><Text style={ink}>Preview and export</Text></Pressable>
    </View> : null}
    {advanced ? <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{['Clips','Labels','Voice','Sound','Style','Recipe','Publish'].map(item=><Pressable key={item} accessibilityRole="button" accessibilityState={{selected:tool===item}} onPress={()=>setTool(item)} style={[button,tool===item?{backgroundColor:colors.accentSoft,borderColor:colors.accent}:null]}><Text style={ink}>{item}</Text></Pressable>)}</View> : null}
    {advanced && tool==='Clips'?<>
    <View style={{ gap: 2, marginTop: 10 }}><Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>2. Arrange your clips</Text><Text style={muted}>Put them in cooking order and trim the start and end.</Text></View>
    <Text style={ink}>Clips</Text>
    {clips.map((clip, index) => <View key={clip.id} style={{ gap: 6, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: chosen?.id === clip.id ? colors.accent : colors.line }}>
      <Pressable accessibilityRole="button" onPress={() => setSelected(clip.id)}><Text style={ink}>{index + 1}. {clip.label}</Text><Text style={muted}>{(clip.end - clip.start).toFixed(1)} seconds</Text></Pressable>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Move clip earlier" onPress={() => move(index, -1)} style={button}><Text style={ink}>Earlier</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Move clip later" onPress={() => move(index, 1)} style={button}><Text style={ink}>Later</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Remove clip" onPress={() => { setPreviousClips(clips); setClips((current) => { const rest = current.filter((item) => item.id !== clip.id);  return rest; }); setExported(''); }} style={button}><Text style={ink}>Remove</Text></Pressable>
      </View>
    </View>)}
    {chosen ? <View style={{ gap: 8 }}>
      <Text style={ink}>{chosen.kind==='photo'?'Photo duration':'Trim'} {chosen.label}</Text>
      {chosen.kind==='photo'?<View style={{flexDirection:'row',gap:8}}>{[3,5,8,12,20,30].map(seconds=><Pressable key={seconds} accessibilityRole="button" onPress={()=>{setPreviousClips(clips);setClips(current=>current.map(item=>item.id===chosen.id?{...item,start:0,end:seconds,duration:seconds,uploaded:undefined}:item));}} style={button}><Text style={ink}>{seconds}s</Text></Pressable>)}</View>:null}
      <Text style={muted}>Start {chosen.start.toFixed(1)}s · End {chosen.end.toFixed(1)}s</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Pressable accessibilityRole="button" onPress={() => trim(chosen.id, 'start', chosen.start + 0.5)} style={button}><Text style={ink}>Later start</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={() => trim(chosen.id, 'end', chosen.end - 0.5)} style={button}><Text style={ink}>Earlier end</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={splitSelected} style={button}><Text style={ink}>Split clip</Text></Pressable>
      </View>

    </View> : <Text style={muted}>Upload clips or record the first shot.</Text>}
    </>:null}{tool==='Recipe'?<>
    <View style={{ gap: 2, marginTop: 10 }}><Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>3. Attach a recipe</Text><Text style={muted}>Optional. The first draft uses its written title, amounts and steps.</Text></View>
    <Text style={ink}>Recipe</Text>
    {recipe ? <View style={{ gap: 8 }}>
      <Text style={ink}>{recipe.title}</Text>
      <Text style={muted}>{recipe.cuisine ? `${recipe.cuisine} · ` : ''}{recipe.steps?.length || 0} written steps. The video does not replace this recipe.</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={button}><Text style={ink}>View recipe</Text></Pressable>
      {shots.map((shot) => <Pressable key={shot.id} accessibilityRole="checkbox" aria-checked={skipped.includes(shot.id)} accessibilityState={{ checked: skipped.includes(shot.id) }} onPress={() => setSkipped((current) => current.includes(shot.id) ? current.filter((id) => id !== shot.id) : [...current, shot.id])} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={muted}>{skipped.includes(shot.id) ? 'Skipped' : 'Suggested'} · {shot.prompt}</Text></Pressable>)}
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
    </>:null}{tool==='Style'||tool==='Labels'?<>
    <View style={{ gap: 2, marginTop: 10 }}><Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>4. Style and first draft</Text><Text style={muted}>Cooking labels come from a linked recipe or from words you type. Speech is not turned into labels on this host.</Text></View>
    {tool==='Style'?<>
    <Text style={ink}>Style</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{STUDIO_TEMPLATES.map((item) => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: template === item }} onPress={() => { setTemplate(item); setExported(''); }} style={[button, template === item ? { backgroundColor: colors.accentSoft, borderColor: colors.accent } : null]}><Text style={ink}>{item}</Text></Pressable>)}</View>
    <Text style={muted}>A style changes the presentation. It does not change the recipe.</Text>
    </>:null}
    <Pressable accessibilityRole="button" onPress={makeFilm} style={[button, { backgroundColor: colors.accentFill }]}><Text style={{ ...ink, color: colors.onAccent }}>Suggest cooking labels</Text></Pressable>
    <Pressable accessibilityRole="button" onPress={applyAutoEdit} style={button}><Text style={ink}>Name clips after the recipe steps</Text></Pressable>
    {recipe?.image ? <View style={{ gap: 6 }}><Image source={{ uri: recipe.image }} style={{ width: 220, height: 280, borderRadius: 18 }} accessibilityLabel={`${recipe.title} cover`} /><Text style={muted}>{'Linked recipe reference image. It is not inserted into your video; use your own photos in the clip strip.'}</Text></View> : null}
    {tool==='Labels'?<View style={{gap:10}}><Text style={muted}>Speech captions stay verbatim. Proposed cooking labels use your words first; recipe-only suggestions need their timing checked.</Text><Pressable accessibilityRole="checkbox" accessibilityState={{checked:visualConsent}} aria-checked={visualConsent} onPress={()=>setVisualConsent(value=>!value)} style={button}><Text style={ink}>{visualConsent?'✓':'○'} Send sampled frames and speech captions to OpenAI for review</Text></Pressable><Pressable accessibilityRole="button" disabled={busy} onPress={reviewFootage} style={button}><Text style={ink}>{busy?'Reviewing…':'Ask about unclear cooking moments'}</Text></Pressable>{questions.map((question,index)=><View key={index} style={{gap:6}}><Text style={ink}>{question.text}</Text><TextInput accessibilityLabel={`Answer review question ${index+1}`} value={question.answer} onChangeText={answer=>setQuestions(current=>current.map((item,i)=>i===index?{...item,answer}:item))} placeholder="Your answer · leave unknown facts unspecified" placeholderTextColor={colors.textMuted} style={{...button,color:colors.text}}/></View>)}</View>:null}
    {tool==='Labels'?<Pressable accessibilityRole="button" onPress={()=>{if(labels.length>=8){setStatus('Use up to eight cooking labels.');return;}setLabels(current=>[...current,{kind:'step',text:'',start:0,end:Math.max(.4,Math.min(3,clips.reduce((sum,clip)=>sum+clip.end-clip.start,0))),source:'creator',confirmed:false}]);}} style={button}><Text style={ink}>Add my own cooking label</Text></Pressable>:null}
    {labels.map((label,index)=><View key={index} style={{gap:8,padding:12,borderWidth:1,borderColor:colors.line,borderRadius:16}}><Text style={muted}>{label.start.toFixed(1)}–{label.end.toFixed(1)}s · {label.source==='speech'?'From your speech':label.source==='creator'?'Your own label':'From recipe · check placement'}</Text><TextInput accessibilityLabel={`Cooking label ${index+1}`} value={label.text} onChangeText={text=>setLabels(current=>current.map((item,i)=>i===index?{...item,text,confirmed:false}:item))} style={{...button,color:colors.text}}/><View style={{flexDirection:'row',gap:8}}>{(['start','end'] as const).map(field=><TextInput key={field} accessibilityLabel={`Cooking label ${index+1} ${field} seconds`} defaultValue={String(label[field])} keyboardType="decimal-pad" onEndEditing={event=>{const value=Number(event.nativeEvent.text);if(!Number.isFinite(value)||value<0||value>180||(field==='start'?value>label.end-.4:value<label.start+.4)){setStatus('Use a label range of at least 0.4 seconds within your video.');return;}setLabels(current=>current.map((item,i)=>i===index?{...item,[field]:value,confirmed:false}:item));}} style={{...button,color:colors.text,minWidth:90}}/>)}</View><Pressable accessibilityRole="checkbox" accessibilityState={{checked:label.confirmed===true}} aria-checked={label.confirmed===true} onPress={()=>setLabels(current=>current.map((item,i)=>i===index?{...item,confirmed:!item.confirmed}:item))} style={button}><Text style={ink}>{label.confirmed?'✓ Confirmed':'Confirm wording and timing'}</Text></Pressable><Pressable accessibilityRole="button" onPress={()=>setLabels(current=>current.filter((_,i)=>i!==index))} style={button}><Text style={ink}>Remove label</Text></Pressable></View>)}
    </>:null}{tool==='Voice'||tool==='Sound'||tool==='Style'?<>
    <View style={{ gap: 2, marginTop: 10 }}><Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>5. Captions, voice and music</Text></View>
    <Text style={ink}>Caption you write</Text>
    <TextInput value={caption} onChangeText={setCaption} placeholder="A line you want on the video" placeholderTextColor={colors.textMuted} accessibilityLabel="On-screen caption" style={{ minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, color: colors.text }} />
    <Text style={muted}>This line is the text you type. Captions from speech are in Studio tools below.</Text>
    <StudioCraft craft={craft} setCraft={setCraft} uploadClips={uploadClips} applyClips={applyClips} script={recipe ? [recipe.title, ...(recipe.steps || []).slice(0, 4)].join('. ') : caption} signedIn={signedIn} panel={tool} onStatus={setStatus} />
    </>:null}{tool==='Publish'?<>
    <View style={{ gap: 2, marginTop: 10 }}><Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>6. Preview and publish</Text></View>
    {preview ? <Video source={{ uri: videoSource(preview) }} style={{ width: 220, height: 390, borderRadius: 18, backgroundColor: '#101b17' }} resizeMode={ResizeMode.COVER} useNativeControls /> : null}
    {!advanced && !shareOptions ? <Pressable accessibilityRole="button" onPress={() => setShareOptions(true)} style={button}><Text style={ink}>Show publishing options</Text></Pressable> : null}
    {advanced || shareOptions ? <>
    {recipe?<Text style={muted}>Meal, cuisine and cooking time come from {recipe.title}.</Text>:<View style={{gap:8}}><Text style={ink}>Help cooks find this video</Text><View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{['breakfast','lunch','dinner'].map(meal=><Pressable key={meal} accessibilityRole="checkbox" accessibilityState={{checked:mealTags.includes(meal)}} aria-checked={mealTags.includes(meal)} onPress={()=>setMealTags(current=>current.includes(meal)?current.filter(item=>item!==meal):[...current,meal])} style={button}><Text style={ink}>{meal}</Text></Pressable>)}</View><TextInput accessibilityLabel="Video cuisine" value={cuisineTag} onChangeText={setCuisineTag} placeholder="Cuisine or tradition" style={{...button,color:colors.text}}/><TextInput accessibilityLabel="Dish total cooking minutes" value={cookingMinutes} onChangeText={setCookingMinutes} placeholder="Dish total minutes · leave unknown times blank" keyboardType="numeric" style={{...button,color:colors.text}}/></View>}
    <Pressable accessibilityRole="checkbox" aria-checked={rights} accessibilityState={{ checked: rights }} onPress={() => setRights((value) => !value)} style={button}><Text style={ink}>{rights ? '✓' : '○'} I made this video or have permission to share it, including its audio.</Text></Pressable>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{(['public', 'followers', 'private'] as Audience[]).map((item) => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: audience === item }} onPress={() => setAudience(item)} style={[button, audience === item ? { backgroundColor: colors.accentSoft, borderColor: colors.accent } : null]}><Text style={ink}>{item === 'public' ? 'Public' : item === 'followers' ? 'Followers' : 'Only me'}</Text></Pressable>)}</View>
    <Text style={muted}>{discoverEligible(audience) ? 'A public post can be shown in Discover.' : 'Followers-only and private posts stay out of public Discover.'}</Text>
    </> : null}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      <Pressable accessibilityRole="button" disabled={!clips.length || busy} onPress={renderVideo} style={[button, { backgroundColor: colors.accentFill, opacity: clips.length && !busy ? 1 : 0.5 }]}><Text style={{ ...ink, color: colors.onAccent }}>{busy ? 'Working…' : 'Render video'}</Text></Pressable>
      {Platform.OS === 'web' && exported ? <Pressable accessibilityRole="button" disabled={downloading || busy} onPress={downloadVideo} style={button}><Text style={ink}>{downloading ? 'Downloading…' : 'Download MP4'}</Text></Pressable> : null}
      {advanced || shareOptions ? <Pressable accessibilityRole="button" disabled={!exported || busy} onPress={publish} style={[button, { opacity: exported && !busy ? 1 : 0.5 }]}><Text style={ink}>Publish to Cuisine</Text></Pressable> : null}
    </View>
    </>:null}
    </> : null}  </Page>;
}
