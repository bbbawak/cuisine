import { CommunityMessages } from '@/features/community/CommunityMessages';
import { LinearGradient } from 'expo-linear-gradient';
import { Glass } from '@/kit/Glass';
import { DurableReelComposer } from '@/features/community/DurableReelComposer';
import { durableReels } from '@/lib/durableReels';
import { DestinationHeading } from '@/kit/DestinationHeading';
import { postMatchesSearch } from '../../../shared/post-food-tags';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { pantryReadiness } from '../../../shared/pantry-match';
import { addPantryGroceries } from '@/lib/pantryGroceries';
import { loadSavedRecipes } from '@/lib/catalog';
import { saveRecipeDraft } from '@/lib/recipeDrafts';
import { Sheet } from '@/kit/Sheet';
import { Icon } from '@/kit/Icon';
import { canUseAccount } from '@/lib/accountAccess';
import { ResultPager, useResultPage } from '@/kit/ResultPager';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GroupsBoard, PeopleFinder } from '@/features/community/GroupsBoard';
import { RecipeLookup } from '@/features/search/RecipeLookup';
import { BrandBar } from '@/kit/BrandBar';
import { useWindowDimensions } from '@/kit/appWindow';
import { Status, useLoad } from '@/features/menu/ui';
import { Rise, Tap } from '@/kit/Motion';
import { VerifiedMark } from '@/kit/VerifiedCreator';
import { playClick } from '@/kit/click';
import { chefApi } from '@/lib/chefApi';
import { Audience, feedCall, Post, threadComments, POST_KINDS, PostKind } from '@/lib/feed';
import { kitchen } from '@/lib/kitchen';
import { publishCookShelf } from '@/lib/publishShelf';
import { studioApi, studioYou, StudioCard } from '@/lib/studio';
import { useTheme } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/tokens';
import { pickPhoto } from '@/lib/photo';
import { shareLink, chooseVideo, uploadVideoFile, videoSource, processUploadedVideo, discoverClipPath, publicCuisineLink, stageReelForStudio, VideoOptions } from '@/lib/media';
import { addToPlan, startOf, todayIn, Week } from '@/lib/plan';
import { ResizeMode, Video } from 'expo-av';
import { useLocalSearchParams } from 'expo-router';
import type { LibraryRecipe } from '@/lib/library';
import type { Recipe } from '@/lib/chefApi';

type FeedPage = {posts:Post[];hasMore?:boolean;nextCursor?:string|null};
type Lane = 'foryou' | 'following' | 'videos' | 'groups' | 'live';

const LANES: { id: Lane; label: string }[] = [
  { id: 'foryou', label: 'For you' },
  { id: 'following', label: 'Following' },
  { id: 'groups', label: 'Groups' },
  { id: 'live', label: 'Live' },
  { id: 'videos', label: 'Reels' },
];

const AUDIENCES: { id: Audience; label: string; note: string }[] = [
  { id: 'public', label: 'Public', note: 'Anyone on Cuisine can see this.' },
  { id: 'friends', label: 'Friends', note: 'Only mutual friends can see and comment.' },
  { id: 'followers', label: 'Followers', note: 'People who follow you can see this.' },
  { id: 'private', label: 'Only me', note: 'A private note. Only you can see it.' },
];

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

export function FeedScreen() {
  const { width } = useWindowDimensions();
  const styles = useStyles();
  const router = useRouter();
  const [searching, setSearching] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [updates, setUpdates] = useState<Record<string, Post>>({});
  const [freshFollowing,setFreshFollowing]=useState<Post[]|null>(null);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [lane, setLane] = useState<Lane>('foryou');
  const [writing, setWriting] = useState(false);const [kindsOpen,setKindsOpen]=useState(false);const [suggesting,setSuggesting]=useState(false);const [aiConsent,setAiConsent]=useState(false);
  const [text, setText] = useState('');
  const [postMeal, setPostMeal] = useState<'' | 'breakfast' | 'lunch' | 'dinner'>('');
  const [postCuisine, setPostCuisine] = useState('');
  const [postMinutes, setPostMinutes] = useState('');
  const [recipeName, setRecipeName] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [video, setVideo] = useState('');const [originalVideo,setOriginalVideo]=useState('');const [videoSettings,setVideoSettings]=useState(false);const [trimStart,setTrimStart]=useState('0');const [trimEnd,setTrimEnd]=useState('');const [videoMute,setVideoMute]=useState(false);const [videoLook,setVideoLook]=useState<'natural'|'warm'|'contrast'>('natural');
  const videoOptions:VideoOptions={start:Number(trimStart)||0,end:Number(trimEnd)||0,muted:videoMute,look:videoLook};
  const [videoPreview, setVideoPreview] = useState('');
  const [cover, setCover] = useState('');
  const [readyDraftKey, setReadyDraftKey] = useState('');
  const [publishedReel, setPublishedReel] = useState<Post | null>(null);
  const [retryVideo, setRetryVideo] = useState(false);
  const pendingVideo = React.useRef<Blob | null>(null);
  const postRequest = React.useRef('');
  const [recipeLinkOpen, setRecipeLinkOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [uploading, setUploading] = useState(false);const [uploadStatus,setUploadStatus]=useState('');const [rights,setRights]=useState(false);
  const [attached, setAttached] = useState<{ id: string; title: string; revision?: string } | null>(null);
  const [savedPostIds, setSavedPostIds] = useState<string[]>([]);
  const params = useLocalSearchParams<{ compose?: string; intent?: string; post?: string; q?: string; format?: string; recipe?: string; lane?: string; chef?: string; people?: string; replyTo?:string }>();
  const [findingPeople, setFindingPeople] = useState(false);
  const [messagesOpen, setMessagesOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [showPast, setShowPast] = useState(false);
  const composeEntry = React.useRef('');
  React.useEffect(() => {
    if (LANES.some((item) => item.id === params.lane)) setLane(params.lane as Lane);
    if (params.q) {
      setFinder(params.q);
      setSearching(true);
      setFilter(params.format === 'posts' ? 'posts' : 'all');
    }
    if (params.chef || params.people === '1') { setLane('following'); setFindingPeople(true); }
  }, [params.lane, params.chef, params.people, params.q, params.format]);
  const switchLane = (next: Lane) => {
    setLane(next);
    setWriting(false);
    setFilter('all');
    setFinder('');
    setMoreId('');
    setOpenComments('');
  };
  const [shared, setShared] = useState<Post | null>(null);
  const scroller = React.useRef<ScrollView>(null);
  const [audience, setAudience] = useState<Audience>('public');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const actions = React.useRef(new Set<string>());
  async function perform(key: string, action: () => Promise<void>) {
    if (actions.current.has(key)) return;
    actions.current.add(key);
    try { await action(); } catch (err) { setNote(err instanceof Error ? err.message : 'Could not complete that action. Please try again.'); }
    finally { actions.current.delete(key); }
  }
  const [replyTargets,setReplyTargets]=useState<Record<string,{id:string;name:string}>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [openComments, setOpenComments] = useState<string>('');
  const [moreId, setMoreId] = useState('');
  const [filter, setFilter] = useState<'all' | 'posts' | 'recipes' | 'photos' | PostKind>('all');
  const [kind, setKind] = useState<PostKind>('meal');
  const [finder, setFinder] = useState('');
  const [debouncedFinder,setDebouncedFinder]=useState('');
  React.useEffect(()=>{const timer=setTimeout(()=>setDebouncedFinder(finder.trim()),250);return()=>clearTimeout(timer);},[finder]);
  const [extraPosts,setExtraPosts]=useState<Record<string,Post[]>>({});
  const [morePages,setMorePages]=useState<Record<string,string>>({});
  const [fetchingMore,setFetchingMore]=useState(false);
  const moreLock=React.useRef(false);const feedKey=React.useRef('');

  const load = React.useCallback(async () => {
    const you = await studioYou();
    const signedIn = await canUseAccount(you);
    setUpdates({});setFreshFollowing(null);
    const requestKey=JSON.stringify([debouncedFinder,filter]);feedKey.current=requestKey;setExtraPosts({});
    const blocked = await kitchen.blocked();
    const saved = await kitchen.saved();
    setSavedIds(saved);
    setSavedPostIds(await kitchen.savedPosts());
    const query = `personId=${encodeURIComponent(you.id)}&name=${encodeURIComponent(you.name)}&username=${encodeURIComponent(you.username || '')}`;
    const feedOptions=`&limit=12&q=${encodeURIComponent(debouncedFinder)}&kind=${encodeURIComponent(filter)}`;
    const [postsResult, followingResult, videosResult, inboxResult, durableResult] = await Promise.allSettled([
      feedCall<FeedPage>(`/feed?${query}&lane=foryou${feedOptions}`),
      feedCall<FeedPage>(`/feed?${query}&lane=following${feedOptions}`),
      feedCall<FeedPage>(`/feed?${query}&lane=videos${feedOptions}`),
      you.username ? studioApi.inbox(you).then((body) => body.requests || []) : Promise.resolve([]),
      feedCall<{reels:Post[]}>('/reels').catch(()=>({reels:[]})),
    ]);
    const visible = (posts: Post[]) => posts.filter((post) => !blocked.some((name) => name.toLowerCase() === post.authorName.toLowerCase()));
    if(feedKey.current===requestKey)setMorePages({foryou:postsResult.status==='fulfilled'?postsResult.value.nextCursor||'':'',following:followingResult.status==='fulfilled'?followingResult.value.nextCursor||'':'',videos:videosResult.status==='fulfilled'?videosResult.value.nextCursor||'':''});
    return {
      you, signedIn, blocked,
      requests: inboxResult.status === 'fulfilled' ? inboxResult.value : [],
      posts: visible(postsResult.status === 'fulfilled' ? postsResult.value.posts : []),
      followingPosts: visible(followingResult.status === 'fulfilled' ? followingResult.value.posts : []),
      videos: visible([...(durableResult.status==='fulfilled'?durableResult.value.reels.filter(post=>post.durable&&post.audience==='public'):[]),...(videosResult.status==='fulfilled'?videosResult.value.posts:[])]).filter((post,index,all)=>all.findIndex(x=>x.id===post.id)===index),
      failures: { posts: postsResult.status === 'rejected', following: followingResult.status === 'rejected', videos: videosResult.status === 'rejected', inbox: inboxResult.status === 'rejected' },
    };
  }, [debouncedFinder,filter]);
  const { data, error, loading, reload: reloadFeed } = useLoad(load);
  // Posts render as soon as their own request settles. Only enrich the recipe IDs
  // actually present in this visible window, never download the global catalog.
  const linkedIds = JSON.stringify([...new Set([...(data?.posts || []), ...(data?.followingPosts || []),
    ...(data?.videos || []), ...Object.values(extraPosts).flat(), ...(shared ? [shared] : [])]
    .map(post => post.recipeId).filter(Boolean))].slice(0, 50));
  const [linkedRecipes,setLinkedRecipes]=useState<Record<string,Recipe>>({});
  React.useEffect(()=>{let active=true;const ids=JSON.parse(linkedIds) as string[];setLinkedRecipes({});
    if(ids.length)void loadSavedRecipes(ids).then(result=>{if(active)setLinkedRecipes(Object.fromEntries(result.recipes.map(recipe=>[recipe.id,recipe])));}).catch(()=>undefined);
    return()=>{active=false;};
  },[linkedIds]);
  // Live rooms must not wait for unrelated recipe, inbox or post requests.
  const loadRooms = React.useCallback(async () => studioApi.sessions(await studioYou()), []);
  const roomData = useLoad(loadRooms);
  const reload = React.useCallback(() => { reloadFeed(); roomData.reload(); }, [reloadFeed, roomData.reload]);
  const focusedOnce = React.useRef(false);
  useFocusEffect(React.useCallback(() => {
    if (focusedOnce.current) reload();
    else focusedOnce.current = true;
  }, [reload]));
  const you = data?.you;
  const quickReel = params.compose === 'video';
  const [durableCapability,setDurableCapability]=useState<boolean|null>(null);
  const [capabilityRetry,setCapabilityRetry]=useState(0);
  React.useEffect(()=>{if(!quickReel||!you?.id||!data?.signedIn){setDurableCapability(false);return;}let active=true;setDurableCapability(null);durableReels.capability().then(value=>{if(active)setDurableCapability(value);});return()=>{active=false;};},[quickReel,you?.id,data?.signedIn,capabilityRetry]);
  // Legacy video drafts reference process-local files; only the durable composer may restore reels.
  const draftKey: string = '';
  React.useEffect(() => {
    if (!draftKey) return;
    let active = true;
    AsyncStorage.getItem(draftKey).then(raw => {
      if (!active || !raw) return;
      const draft = JSON.parse(raw);
      setText(draft.text || '');
      setVideo(draft.video || '');
      setOriginalVideo(draft.originalVideo || '');
      setVideoPreview(draft.videoPreview || '');
      setCover(draft.cover || '');
      setAttached(draft.attached || null);
      setRecipeName(draft.attached?.title || '');
      setRights(draft.rights === true);
      setTrimStart(draft.trimStart || '0');
      setTrimEnd(draft.trimEnd || '');
      setAudience(draft.audience || 'public');
      setPostMeal(draft.postMeal || '');
      setPostCuisine(draft.postCuisine || '');
      setPostMinutes(draft.postMinutes || '');
      postRequest.current = draft.requestId || '';
      setRetryVideo(Boolean(draft.originalVideo && !draft.video));
    }).catch(() => undefined).finally(() => { if (active) setReadyDraftKey(draftKey); });
    return () => { active = false; };
  }, [draftKey]);
  React.useEffect(() => {
    if (!draftKey || readyDraftKey !== draftKey || publishedReel) return;
    const draft = { text, video, originalVideo, videoPreview, cover, attached, rights, trimStart, trimEnd, audience, postMeal, postCuisine, postMinutes, requestId: postRequest.current };
    void AsyncStorage.setItem(draftKey, JSON.stringify(draft)).catch(() => undefined);
  }, [draftKey, readyDraftKey, publishedReel, text, video, originalVideo, videoPreview, cover, attached, rights, trimStart, trimEnd, audience, postMeal, postCuisine, postMinutes]);
  function requireAccount(){if(data?.signedIn&&you?.username)return true;setNote('Posting and reactions are unavailable in guest mode. You can browse and save locally.');return false;}
  async function loadMorePosts(){
    const cursor=morePages[lane];if(!cursor||moreLock.current||!you)return;moreLock.current=true;setFetchingMore(true);const key=feedKey.current;const requestedLane=lane;
    try{const result=await feedCall<FeedPage>(`/feed?personId=${encodeURIComponent(you.id)}&lane=${lane}&limit=12&q=${encodeURIComponent(debouncedFinder)}&kind=${encodeURIComponent(filter)}&cursor=${encodeURIComponent(cursor)}`);if(key!==feedKey.current)return;const visible=result.posts.filter(post=>!data?.blocked.some(name=>name.toLowerCase()===post.authorName.toLowerCase()));setExtraPosts(previous=>{const current=previous[requestedLane]||[];return {...previous,[requestedLane]:[...current,...visible.filter(post=>!current.some(item=>item.id===post.id))]};});setMorePages(previous=>({...previous,[requestedLane]:result.nextCursor||''}));}
    catch(err){setNote(err instanceof Error?err.message:'More posts could not load. Try again.');}
    finally{moreLock.current=false;setFetchingMore(false);}
  }

  const audienceNote = AUDIENCES.find((item) => item.id === audience)?.note || '';

  async function addPhoto() {
    if (photos.length >= 3) {
      setNote('Three photos is the most on one post.');
      return;
    }
    const picked = await pickPhoto(500000);
    if (!picked) return;
    if ('error' in picked) {
      setNote(picked.error);
      return;
    }
    const image = picked.image;
    // Shared preparation keeps three full photos inside the post payload limit.
    const smaller = image;
    if (smaller.length > 900000) {
      setNote('That photo is too large.');
      return;
    }
    setVideo('');
    setPhotos((current) => [...current, smaller].slice(0, 3));
  }

  async function prepareReel(file: Blob | null, source: string) {
    if (!you || uploading || actions.current.has('video')) return;
    actions.current.add('video');
    setUploading(true);
    let uploaded = source;
    try {
      if (!uploaded && file) {
        setUploadStatus('Uploading your video…');
        const result = await uploadVideoFile(you.id, file);
        if ('error' in result) throw Error(result.error);
        uploaded = result.url;
        setOriginalVideo(uploaded);
        pendingVideo.current = null;
      }
      if (!uploaded) return;
      const ready = await processUploadedVideo(uploaded, videoOptions, setUploadStatus);
      if ('error' in ready) throw Error(ready.error);
      setPhotos([]);
      setVideo(ready.url);
      setVideoPreview(ready.previewUrl || ready.url);
      setRetryVideo(false);
      setNote('Video ready to preview.');
    } catch (error) {
      setRetryVideo(Boolean(uploaded || pendingVideo.current));
      setNote(error instanceof Error ? error.message : 'The video could not be prepared.');
    } finally {
      actions.current.delete('video');
      setUploading(false);
    }
  }

  async function addVideo(record = false) {
    if (!requireAccount() || uploading) return;
    try {
      const file = await chooseVideo(record);
      if (!file) return;
      if ('error' in file) { setNote(file.error); return; }
      pendingVideo.current = file;
      setNote('');
      setVideo('');
      setOriginalVideo('');
      setVideoPreview('');
      setCover('');
      setRights(false);
      postRequest.current = '';
      await prepareReel(file, '');
    } catch { setNote('The video could not be opened. Try recording or choosing it again.'); }
  }

  async function chooseCover() {
    const picked = await pickPhoto(90000);
    if (picked && 'image' in picked) setCover(picked.image);
    else if (picked) setNote(picked.error);
  }

  // A shared link opens that post at the top of the feed, if the viewer may see it.
  React.useEffect(() => {
    let live = true;
    setShared(null);
    if (!params.post || !data?.you) return;
    feedCall<{ post: Post }>(`/feed/${params.post}?personId=${encodeURIComponent(data.you.id)}&name=${encodeURIComponent(data.you.name)}&username=${encodeURIComponent(data.you.username || '')}`)
      .then((body) => { if (live) setShared(body.post); })
      .catch(() => { if (live) { setShared(null); setNote('That post is no longer available.'); } });
    return () => { live = false; };
  }, [params.post, data?.you.id, data?.you.name, data?.you.username]);

  // Other screens open the composer: ?compose=video, or ?compose=post&recipe=<id> with that recipe linked.
  React.useEffect(() => {
    if (!params.compose || !data) return;
    const entry = `${params.compose}:${params.recipe || ''}:${params.intent || ''}`;
    if (composeEntry.current === entry) return;
    composeEntry.current = entry;
    setWriting(true);
    setPublishedReel(null);
    if (params.compose === 'text') setKind('discussion');
    if (params.compose === 'photo' || params.compose === 'recipe') {
      setVideo('');
      setVideoPreview('');
      setOriginalVideo('');
      setCover('');
      setAttached(null);
      setRecipeName('');
      setRights(false);
      setText('');
      setPhotos([]);
      pendingVideo.current = null;
      postRequest.current = '';
    }
    setLane('foryou');
    if (params.recipe) chefApi.recipe(String(params.recipe)).then(result=>{setAttached({id:result.recipe.id,title:result.recipe.title,revision:result.recipe.revision});setRecipeName(result.recipe.title);}).catch(()=>setNote('That recipe is unavailable for sharing.'));
  }, [params.compose, params.recipe, params.intent, data]);

  async function publish() {
    if(!requireAccount() || quickReel || video)return;
    if (!you?.username) {
      setNote('Create an account from Profile before posting.');
      return;
    }
    if(actions.current.has('publish'))return;
    actions.current.add('publish');
    setBusy(true);
    setNote('');
    try {
      // A post links to an existing catalog recipe that was picked from the list, never a guess.
      if (recipeName.trim() && !attached) {
        setNote('Pick the recipe from the list so the post links to the right one.');
        return;
      }
      if(postMinutes.trim()&&(!Number.isFinite(Number(postMinutes))||Number(postMinutes)<0||Number(postMinutes)>1440)){setNote('Use a cooking time from 0 to 1440 minutes.');return;}
      if (video && !attached && (!postMeal || !postCuisine.trim() || !(Number(postMinutes) > 0))) {
        setNote('Choose a meal, enter the cuisine, and add the total time before posting the reel.');
        return;
      }
      const recipeId = attached?.id || '';
      const recipeTitle = attached?.title || '';
      if(video&&!rights){setNote('Confirm you have permission to share this video and its audio.');return;}
      if (!postRequest.current) postRequest.current = `post-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const requestId = postRequest.current;
      if (draftKey) await AsyncStorage.setItem(draftKey, JSON.stringify({ text, video, originalVideo, videoPreview, cover, attached, rights, trimStart, trimEnd, audience, postMeal, postCuisine, postMinutes, requestId })).catch(() => undefined);
      const result = await feedCall<{ post: Post }>('/feed', {
        method: 'POST',
        body: JSON.stringify({ requestId, personId: you.id, text, kind, photos, video: video ? { url: video, cover } : undefined, audience, recipeId, recipeTitle, recipeRevision: attached?.revision, meal: postMeal, cuisine: postCuisine.trim(), minutes: Number(postMinutes) || 0, rightsConfirmed:rights,replyTo:params.replyTo }),
      });
      if (video) {
        setPublishedReel(result.post);
        if (draftKey) await AsyncStorage.removeItem(draftKey).catch(() => undefined);
      }
      postRequest.current = '';
      pendingVideo.current = null;
      setCover('');
      setOriginalVideo('');
      setRetryVideo(false);
      setPreviewOpen(false);
      setText('');
      setPostMeal('');
      setPostCuisine('');
      setPostMinutes('');
      setRecipeName('');
      setPhotos([]);
      setVideo(''); setVideoPreview('');setRights(false);setUploadStatus('');
      setAttached(null);
      setKind('meal');
      const where = audience === 'public'
        ? (video ? 'Posted. Your video is in Cooking Reels and on For you.' : 'Posted. It is on For you.')
        : audience === 'private'
          ? 'Posted. Only you can see it, under Following.'
          : `Posted. ${AUDIENCES.find((item) => item.id === audience)?.label || 'That audience'} can see it under Following.`;
      setLane(audience === 'public' ? 'foryou' : 'following');
      setFilter('all');
      setFinder('');
      setNote(where);
      scroller.current?.scrollTo({ y: 0, animated: true });
      setWriting(false);
      reload();
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'The post could not be sent.');
    } finally {
      actions.current.delete('publish');
      setBusy(false);
    }
  }

  async function followAuthor(post: Post) {
    if(!requireAccount())return;
    if (!you?.username || !post.username) {
      setNote('Create an account from Profile before following.');
      return;
    }
    const on = !(post.youFollow || post.youPending);
    try {
      const body = await studioApi.follow(you, post.authorName, on, post.username);
      setNote(body.status === 'pending' ? `Request sent to ${post.authorName}. They approve new follows.` : on ? `You follow ${post.authorName}.` : `You unfollowed ${post.authorName}.`);
      setUpdates(previous=>{const next={...previous};[...(data?.posts||[]),...(data?.followingPosts||[]),...Object.values(extraPosts).flat()].filter(item=>item.username===post.username).forEach(item=>{next[item.id]={...(previous[item.id]||item),youFollow:body.status==='accepted',youPending:body.status==='pending'};});return next;});
      const refreshed=await feedCall<FeedPage>(`/feed?lane=following&limit=12&q=${encodeURIComponent(debouncedFinder)}&kind=${encodeURIComponent(filter)}`);setFreshFollowing(refreshed.posts);setExtraPosts(previous=>({...previous,following:[]}));setMorePages(previous=>({...previous,following:refreshed.nextCursor||''}));
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Could not update that follow.');
    }
  }

  async function like(post: Post) {
    if(!requireAccount())return;
    if (!you?.username) {
      setNote('Create an account from Profile before liking.');
      return;
    }
    const result = await feedCall<{post: Post}>(`/feed/${post.id}/like`, { method: 'POST', body: JSON.stringify({ personId: you.id }) });
    setUpdates(current => ({...current, [post.id]: {...post,...result.post}}));
    if (result.post?.liked && post.recipeId) {
      void publishCookShelf([], [{ id: post.recipeId, title: post.recipeTitle || post.recipeId }]).catch(() => undefined);
    }
  }

  async function comment(post: Post) {
    if(!requireAccount())return;
    const value = (drafts[post.id] || '').trim();
    if (!value || !you?.username) {
      setNote(you?.username ? 'Write a comment about the meal.' : 'Create an account from Profile before commenting.');
      return;
    }
    try {
      const result = await feedCall<{post: Post}>(`/feed/${post.id}/comments`, { method: 'POST', body: JSON.stringify({ personId: you.id, text: value,parentId:replyTargets[post.id]?.id }) });
      setReplyTargets(current=>{const next={...current};delete next[post.id];return next;});
      setDrafts((current) => ({ ...current, [post.id]: '' }));
      setUpdates(current => ({...current, [post.id]: {...post,...result.post}}));
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'The comment could not be sent.');
    }
  }

  async function addWeek(post: Post) {
    if (!post.recipeId) {
      setNote('Link a recipe when you post, then it can go on the week.');
      return;
    }
    const recipe = (await chefApi.recipe(post.recipeId)).recipe;
    if (!recipe?.id) {
      setNote('That recipe could not be opened, so it was not added.');
      return;
    }
    // Same planner as everywhere else: the first open dinner from today, a day later if it needs a long soak.
    const week = ((await kitchen.mealPlan()) as Week) || {};
    const days = week.days || [];
    const soak = (recipe.waitMinutes || 0) >= 240 ? 1 : 0;
    const first = (days.length ? todayIn(startOf(week)) : 0) + soak;
    const open = [0, 1, 2, 3, 4, 5, 6].find((day) => day >= first && !days.some((row) => row.day === day + 1 && (row.meal || 'dinner') === 'dinner'));
    if (open === undefined) {
      setNote('Every dinner this week is planned. Open Plan to swap one.');
      return;
    }
    const next = await addToPlan(recipe, open, 'dinner');
    const date = new Date(startOf(next).getTime());
    date.setDate(date.getDate() + open);
    setNote(`${recipe.title} is dinner on ${date.toLocaleDateString(undefined, { weekday: 'long' })}. Your shopping list was updated.`);
  }

  async function grocery(post: Post) {
    if (!post.recipeId) {
      setNote('Link a recipe when you post, then missing ingredients can go on the list.');
      return;
    }
    const recipe = (await chefApi.recipe(post.recipeId)).recipe;
    if (!recipe?.ingredients) {
      setNote('That recipe has no ingredient list, so nothing was added.');
      return;
    }
    const [pantry,preferences] = await Promise.all([kitchen.pantry(),kitchen.discoveryPrefs()]);
    const review = pantryReadiness(recipe,pantry,{assumeStaples:preferences.assumeStaples});
    setNote(await addPantryGroceries(recipe.id,review));
  }

  async function saveLinkedRecipe(post: Post) {
    if (post.recipeId) {
      const next = savedIds.includes(post.recipeId) ? savedIds.filter((id) => id !== post.recipeId) : [...savedIds, post.recipeId];
      await kitchen.saveSaved(next);
      setSavedIds(next);
      setNote(next.includes(post.recipeId) ? `Saved ${post.recipeTitle || 'the recipe'}.` : 'Removed from saved.');
      return;
    }
  }
  async function savePost(post: Post) {
    const next = savedPostIds.includes(post.id) ? savedPostIds.filter(id=>id!==post.id) : [...savedPostIds,post.id];
    await kitchen.saveSavedPosts(next);setSavedPostIds(next);setNote(next.includes(post.id)?'Saved in Recipes → Saved posts & reels.':'Removed from saved posts.');
  }

  async function share(post: Post) {
    const message = await shareLink(post.recipeTitle ? `${post.recipeTitle} by ${post.authorName}` : `A post by ${post.authorName}`, post.video ? `/shorts?start=${post.id}` : `/challenges/feed?post=${post.id}`);
    if (message) setNote(message);
  }

  async function report(post: Post) {
    if (!you?.username) return;
    await feedCall(`/feed/${post.id}/report`, { method: 'POST', body: JSON.stringify({ personId: you.id }) });
    if (shared?.id === post.id) setShared(null);
    setNote('Reported. This post is hidden for you.');
    reload();
  }

  async function remove(post: Post) {
    if (!you?.username) return;
    await feedCall(`/feed/${post.id}`, { method: 'DELETE', body: JSON.stringify({ personId: you.id }) });
    if (shared?.id === post.id) setShared(null);
    reload();
  }

  const initialPosts = lane === 'following' ? freshFollowing || data?.followingPosts || [] : data?.posts || [];
  const lanePosts=[...initialPosts,...(extraPosts[lane]||[]).filter(post=>!initialPosts.some(item=>item.id===post.id))];
  const source = shared && lane === 'foryou' ? [shared, ...lanePosts.filter((post) => post.id !== shared.id)] : lanePosts;
  const needle = finder.trim().toLowerCase();
  const posts = source.map(post=>updates[post.id] || post).filter((post) => {
    if (filter === 'recipes' && !post.recipeId) return false;
    if (filter === 'photos' && !post.photos.length) return false;
    if (filter === 'posts' && post.video) return false;
    if (['discussion', 'tip', 'question', 'story'].includes(filter) && (post.kind || 'meal') !== filter) return false;
    return postMatchesSearch(post, finder);
  });
  const sessions = roomData.data?.sessions || [];
  const liveNow = sessions.filter((item) => item.status === 'live');
  const upcoming = sessions.filter((item) => item.status === 'scheduled');
  const past = sessions.filter((item) => item.status === 'ended');
  const postLane = lane === 'foryou' || lane === 'following';
  const canPublish = (!video||rights)&&Boolean(data?.signedIn && you?.username && (text.trim() || photos.length || video)) && !busy && !uploading && !loading;
  const videoPosts = [...(data?.videos||[]),...(extraPosts.videos||[])].filter(post => postMatchesSearch(post, finder));
  const videoPage = useResultPage(videoPosts, 12, finder);
  const matchesRoom = (item: StudioCard) => !needle || `${item.title} ${item.hostName} ${item.cuisine}`.toLowerCase().includes(needle);
  function joinRoom() {
    const code = joinCode.trim().toUpperCase();
    if (code) router.push(`/studio/${encodeURIComponent(code)}`);
  }

  return (
    <View style={[styles.screen, { backgroundColor: 'transparent' }]}>
      <ScrollView ref={scroller} style={{ flex: 1 }} contentContainerStyle={[styles.page, { paddingTop: Math.max(20, insets.top + 8) }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.main}>
        <View style={{ gap: 8 }}>
        <BrandBar />
        <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10,paddingTop:8}}>
          <View style={{flex:1,minWidth:0,gap:3}}>
            <Text style={{fontFamily:'Figtree_600SemiBold',fontSize:12,color:colors.accent}}>COOK WITH PEOPLE</Text>
            <Text accessibilityRole="header" style={{fontFamily:'Figtree_700Bold',fontSize:30,color:colors.text,lineHeight:35,letterSpacing:-1}}>Community</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={writing ? 'Close composer' : 'Create post'} onPress={() => { playClick(); if (!postLane) { switchLane('foryou'); setWriting(true); } else setWriting((value) => !value); }} style={[styles.green,{backgroundColor:colors.accentFill,borderRadius:26,paddingHorizontal:14}]}>
            <Icon name={writing?'close':'plus'} size={19} color={colors.onAccent}/><Text style={[styles.greenText,{color:colors.onAccent}]}>{writing?'Close':'Create post'}</Text>
          </Pressable>
        </View>
        {!writing && lane !== 'live'?<View style={{gap:10,padding:14,borderRadius:20,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.line}}><View style={{flexDirection:'row',alignItems:'center',gap:9}}><View style={{width:38,height:38,borderRadius:14,backgroundColor:colors.accentSoft,alignItems:'center',justifyContent:'center'}}><Icon name="user" color={colors.accent}/></View><Pressable accessibilityRole="button" accessibilityLabel="Share what you cooked" style={{flex:1,paddingVertical:10}} onPress={()=>{switchLane('foryou');setWriting(true)}}><Text style={{color:colors.textMuted,fontSize:15}}>What’s cooking in your kitchen?</Text></Pressable></View><View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>{([{label:'Reel',icon:'play',onPress:()=>router.push('/studio/create')},{label:'Recipe',icon:'book',onPress:()=>router.push('/cookbook/create')},{label:'Live',icon:'users',onPress:()=>switchLane('live')},{label:'Host',icon:'plus',onPress:()=>router.push('/studio/host')}] as const).map(action=><Pressable key={action.label} accessibilityRole="button" onPress={action.onPress} style={{flex:1,minHeight:38,borderRadius:12,backgroundColor:colors.surfaceSoft,alignItems:'center',justifyContent:'center',flexDirection:'row',gap:5}}><Icon name={action.icon} size={16} color={colors.accent}/><Text style={{fontFamily:'Figtree_600SemiBold',fontSize:12,color:colors.text}}>{action.label}</Text></Pressable>)}</View></View>:null}


        <View style={{borderBottomWidth:1,borderBottomColor:colors.line}}><ScrollView horizontal style={{ flexGrow: 0 }} showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.tabs, { borderBottomColor: colors.line }]}>
          {LANES.map((item) => (
            <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: lane === item.id }} accessibilityLabel={lane === item.id ? `${item.label}, selected` : item.label} onPress={() => { playClick(); switchLane(item.id); }} style={({ pressed }) => [styles.tab,{borderBottomWidth:lane===item.id?3:0,borderBottomColor:colors.accent,backgroundColor:pressed?colors.surfaceSoft:'transparent'}]}>
              <Text style={[styles.laneText,{color:lane===item.id?colors.accent:colors.textMuted}]}>{item.label}</Text>
            </Pressable>
          ))}
        </ScrollView></View>
        {lane !== 'groups' && !writing ? <View style={styles.tools}><Pressable accessibilityRole="button" accessibilityLabel={searching?'Close community search':'Search community'} onPress={()=>{setSearching(value=>!value);setFinder('');}} style={styles.tool}><Icon name="search" color={colors.textMuted} size={18}/><Text style={styles.meta}>Search {lane==='live'?'rooms':lane==='videos'?'reels':'community'}</Text></Pressable>{postLane?<Pressable accessibilityRole="button" accessibilityLabel="Filter posts" accessibilityState={{expanded:showFilters}} onPress={()=>setShowFilters(value=>!value)} style={styles.tool}><Icon name="filter" size={18} color={colors.textMuted}/><Text style={styles.meta}>{filter==='all'?'Filter':filter==='posts'?'Posts only':filter}</Text></Pressable>:null}</View>:null}
        {lane !== 'groups' && !writing && searching ? <View style={{ gap: 10 }}><TextInput value={finder} onChangeText={setFinder} placeholder={lane === 'live' ? 'Search rooms by dish or host' : lane === 'videos' ? 'Search cooking videos' : 'Search posts, @usernames, and recipes'} placeholderTextColor={colors.textMuted} accessibilityLabel={lane === 'live' ? 'Search rooms' : lane === 'videos' ? 'Search cooking videos' : 'Search community posts'} autoCapitalize="none" style={styles.input} />{finder.trim().length >= 2 && lane !== 'live' && lane !== 'videos' && filter !== 'posts' ? <PeopleFinder you={you} initialQuery={finder} embedded /> : null}{finder.trim().length >= 2 && lane !== 'videos' && filter !== 'posts' ? <RecipeLookup query={finder} onQuery={setFinder} label="Recipes in Cuisine" /> : null}</View> : null}
        {postLane && !writing && showFilters ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {([['all', 'All posts'], ['posts', 'Posts only'], ['recipes', 'Recipes'], ['photos', 'Photos'], ['question', 'Questions'], ['tip', 'Tips'], ['discussion', 'Discussions'], ['story', 'Stories']] as const).map(([id, label]) => (
              <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: filter === id }} aria-pressed={filter === id} onPress={() => setFilter(id)} style={[styles.lane, filter === id && styles.laneOn]}>
                <Text style={[styles.laneText, filter === id && styles.laneTextOn]}>{label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        {postLane && !writing ? <>
          <View style={[styles.discoveryLinks,{flexWrap:'wrap'}]}>
            {data?.signedIn&&you?.id?<Pressable accessibilityRole="button" onPress={()=>setMessagesOpen(true)} style={styles.tool}><Icon name="chat" size={16} color={colors.accent}/><Text style={styles.discoveryText}>Messages</Text></Pressable>:null}
            <Pressable accessibilityRole="button" accessibilityLabel={findingPeople?'Close cook search':'Find cooks'} onPress={()=>setFindingPeople(value=>!value)} style={styles.tool}><Icon name="users" size={16} color={colors.accent}/><Text style={styles.discoveryText}>{findingPeople?'Close cook search':'Find cooks'}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={()=>router.push({pathname:'/explore',params:{mode:'all',source:'community'}})} style={styles.tool}><Text style={styles.discoveryText}>Community recipes</Text><Icon name="chev" size={14} color={colors.accent}/></Pressable>
          </View>
          {messagesOpen&&data?.signedIn&&you?.id?<CommunityMessages key={you.id} personId={you.id} onClose={()=>setMessagesOpen(false)}/>:null}
          {findingPeople?<View style={styles.card}><PeopleFinder key={params.chef||'finder'} you={you} initialQuery={params.chef||''}/></View>:null}
        </> : null}
        </View>
        {lane === 'videos' ? (
          <Status loading={loading} loadingLabel="Loading cooking videos…" error={error || data?.failures.videos ? "Couldn't load videos." : ''} onRetry={reload}>
          <View style={{ gap: 12 }}>
            <View style={[styles.card, { backgroundColor: colors.wash, borderColor: colors.wash, gap: 10 }]}>
              <Text style={[styles.cardTitle, { color: colors.washInk, fontSize: 22 }]}>{needle === 'breakfast' ? 'Breakfast reels' : 'Cooking reels'}</Text>
              <Text style={[styles.body, { color: colors.washMuted }]}>{videoPosts.length ? 'Swipe through short cooking videos. Tap Cook this to open the recipe without losing your place.' : needle ? 'Try another meal, cuisine, or cooking time.' : 'No cooking clips yet. Discover still has full-screen recipe reels you can swipe.'}</Text>
              <View style={styles.actions}>
                {videoPosts.length && !needle ? <Pressable accessibilityRole="button" accessibilityLabel="Watch Cooking Reels" onPress={() => router.push('/shorts')} style={[styles.green, { backgroundColor: colors.washInk }]}><Text style={[styles.greenText, { color: colors.wash }]}>Watch</Text></Pressable> : null}
                {!videoPosts.length && !needle ? <Pressable accessibilityRole="button" accessibilityLabel="Open Discover reels" onPress={() => router.push('/home/discover')} style={[styles.green, { backgroundColor: colors.washInk }]}><Text style={[styles.greenText, { color: colors.wash }]}>Open Discover</Text></Pressable> : null}
                <Pressable accessibilityRole="button" accessibilityLabel="Post a video" onPress={() => router.push('/challenges/feed?compose=video')} style={[styles.quiet, { borderColor: colors.washMuted }]}><Text style={[styles.quietText, { color: colors.washInk }]}>Post a video</Text></Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Create a cooking video" onPress={() => router.push('/studio/create')} style={[styles.quiet, { borderColor: colors.washMuted }]}><Text style={[styles.quietText, { color: colors.washInk }]}>Create a cooking video</Text></Pressable>
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {videoPage.items.map((post) => (
                <Pressable key={post.id} accessibilityRole="button" accessibilityLabel={`Watch ${post.recipeTitle || post.text || 'video'} by ${post.authorName}`} onPress={() => router.push(`/shorts?start=${post.id}`)} style={styles.videoTile}>
                  {post.video?.cover
                    ? <Image source={{ uri: post.video.cover }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                    : post.video ? <Video source={{ uri: videoSource(post.video.url) }} style={StyleSheet.absoluteFill} resizeMode={ResizeMode.COVER} isMuted shouldPlay={false} /> : null}
                  <View style={styles.videoShade}>
                    <Text numberOfLines={2} style={{ color: '#FFFFFF', fontFamily: 'Figtree_700Bold', fontSize: 13 }}>{post.recipeTitle || post.text}</Text>
                    <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.8)', fontSize: 12 }}>@{post.username}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
            <ResultPager page={videoPage} label="videos" />{morePages.videos?<Pressable accessibilityRole="button" disabled={fetchingMore} onPress={loadMorePosts} style={styles.quiet}><Text style={styles.quietText}>{fetchingMore?'Loading…':'Load more reels'}</Text></Pressable>:null}
            {!videoPosts.length && needle ? <Text style={styles.body}>No reels match your search.</Text> : null}
          </View>
          </Status>
        ) : null}
        {lane === 'live' ? (
          <View style={{ gap: 18 }}>
            <View style={[styles.card, { backgroundColor: colors.surfaceSoft }]}>
              <Text style={styles.cardTitle}>A table for everyone</Text>
              <Text style={styles.body}>Pick a recipe and invite people to cook with you. Camera and microphone start off.</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Host a room" onPress={() => router.push('/studio/host')} style={styles.green}><Text style={styles.greenText}>Host a room</Text></Pressable>
              <View style={styles.author}>
                <TextInput value={joinCode} onChangeText={setJoinCode} autoCapitalize="characters" autoCorrect={false} placeholder="Enter a room code" accessibilityLabel="Room code" placeholderTextColor={colors.textMuted} onSubmitEditing={joinRoom} style={[styles.input, { flex: 1, minWidth: 0 }]} />
                <Pressable accessibilityRole="button" accessibilityLabel="Join room" accessibilityState={{ disabled: !joinCode.trim() }} disabled={!joinCode.trim()} onPress={joinRoom} style={[styles.quiet, { opacity: joinCode.trim() ? 1 : 0.5 }]}><Text style={styles.quietText}>Join</Text></Pressable>
              </View>
            </View>
            <Status loading={roomData.loading} loadingLabel="Loading cooking rooms…" error={roomData.error ? "Cooking rooms could not be reached. This is a connection or service problem, not a count of available rooms. Try again." : ''} onRetry={roomData.reload}>
              {sessions.some((item) => item.status === 'draft' && item.hostId === you?.id && matchesRoom(item)) ? <SessionList title="Your drafts" empty="" items={sessions.filter((item) => item.status === 'draft' && item.hostId === you?.id && matchesRoom(item))} onOpen={(code) => router.push(`/studio/${code}`)} /> : null}
              <SessionList title="Live now" empty={needle ? 'No live rooms match your search.' : 'No live rooms right now.'} items={liveNow.filter(matchesRoom)} onOpen={(code) => router.push(`/studio/${code}`)} />
              {upcoming.filter(matchesRoom).length ? <SessionList title="Coming up" empty="" items={upcoming.filter(matchesRoom)} onOpen={(code) => router.push(`/studio/${code}`)} /> : null}
              {past.filter(matchesRoom).length ? <View style={{ gap: 10 }}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: showPast }} accessibilityLabel={showPast ? 'Hide earlier sessions' : 'Show earlier sessions'} onPress={() => setShowPast((value) => !value)} style={styles.quiet}><Text style={styles.quietText}>{showPast ? 'Hide earlier sessions' : `Earlier sessions (${past.filter(matchesRoom).length})`}</Text></Pressable>
                {showPast ? <SessionList title="Earlier sessions" empty="" items={past.filter(matchesRoom)} onOpen={(code) => router.push(`/studio/${code}`)} /> : null}
              </View> : null}
            </Status>
          </View>
        ) : null}
        {lane === 'groups' ? <GroupsBoard /> : null}
        {writing && (lane === 'foryou' || lane === 'following') && quickReel && durableCapability===null ? <Text style={styles.meta}>Checking private reel storage…</Text> : null}
        {writing && (lane === 'foryou' || lane === 'following') && quickReel && durableCapability===true && you?.id ? <DurableReelComposer key={you.id} personId={you.id} initialRecipe={params.recipe?String(params.recipe):undefined} onSubmitted={reload}/> : null}
        {writing && postLane && quickReel && durableCapability===false ? <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.cardTitle}>Create a cooking reel</Text>
          <Text style={styles.body}>{data?.signedIn ? 'Private reel storage is temporarily unavailable. Your original video stays on your device. Try again before uploading.' : 'Sign in to record, preview and submit a cooking reel.'}</Text>
          {data?.signedIn ? <Pressable accessibilityRole="button" onPress={()=>setCapabilityRetry(n=>n+1)} style={styles.quiet}><Text style={styles.action}>Retry reel availability</Text></Pressable> : <Pressable accessibilityRole="button" onPress={()=>router.push('/profile' as never)} style={styles.quiet}><Text style={styles.action}>Open Profile to sign in</Text></Pressable>}
          <Pressable accessibilityRole="button" onPress={()=>router.replace('/challenges/feed?compose=post' as never)} style={styles.quiet}><Text style={styles.action}>Share a meal photo or recipe instead</Text></Pressable>
        </View> : null}
        {writing && postLane && !quickReel ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{params.compose === 'photo' ? 'Post a food photo' : params.compose === 'recipe' ? 'Share a recipe' : params.compose === 'text' ? 'Start a discussion' : 'Share what you cooked'}</Text>
            {!text.trim() && !photos.length && !attached && (!params.compose || params.compose === 'post') ? <View style={{gap:8}}>
              <Text style={styles.meta}>What would you like to share?</Text>
              <View style={styles.actions}>
                {([{label:'Meal or text',mode:'text'},{label:'Food photo',mode:'photo'},{label:'Recipe',mode:'recipe'},{label:'Cooking reel',mode:'video'}] as const).map(item=><Pressable key={item.mode} accessibilityRole="button" accessibilityLabel={`Create ${item.label.toLowerCase()}`} onPress={()=>router.push(`/challenges/feed?compose=${item.mode}` as never)} style={styles.quiet}><Text style={styles.action}>{item.label}</Text></Pressable>)}
              </View>
            </View> : null}
            {!data?.signedIn && !loading ? <Text style={styles.meta}>Posting is unavailable in guest mode.</Text> : null}
            <TextInput value={text} onChangeText={setText} placeholder={params.compose === 'recipe' ? 'Tell us why you recommend this recipe' : 'What did you cook, discover, or want to ask?'} placeholderTextColor={colors.textMuted} accessibilityLabel="Post text" multiline style={styles.input} />
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: kindsOpen }} onPress={() => setKindsOpen((value) => !value)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={styles.action}>{kindsOpen ? 'Hide post type' : `Post type · ${POST_KINDS.find((item) => item.id === kind)?.label || 'Cooked this'}`}</Text></Pressable>
            {kindsOpen ? <View style={styles.lanes}>
              {POST_KINDS.map((item) => (
                <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: kind === item.id }} onPress={() => setKind(item.id)} style={[styles.lane, kind === item.id && styles.laneOn]}>
                  <Text style={[styles.laneText, kind === item.id && styles.laneTextOn]}>{item.label}</Text>
                </Pressable>
              ))}
            </View> : null}
            <>
            <Text style={styles.label}>{quickReel ? 'Meal, cuisine, and total time' : 'Meal, time, and cuisine'}</Text>{attached?<Text style={styles.meta}>The linked recipe supplies its meal, cooking time and cuisine tags.</Text>:null}
            <View style={styles.lanes}>
              {(['breakfast', 'lunch', 'dinner'] as const).map((meal) => (
                <Pressable key={meal} accessibilityRole="button" accessibilityState={{ selected: postMeal === meal }} onPress={() => setPostMeal(postMeal === meal ? '' : meal)} style={[styles.lane, postMeal === meal && styles.laneOn]}>
                  <Text style={[styles.laneText, postMeal === meal && styles.laneTextOn, { textTransform: 'capitalize' }]}>{meal}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.row}>
              <TextInput value={postCuisine} onChangeText={setPostCuisine} placeholder="Cuisine" accessibilityLabel="Cuisine" placeholderTextColor={colors.textMuted} style={[styles.input, { flex: 1 }]} />
              <TextInput value={postMinutes} onChangeText={setPostMinutes} placeholder="Cooking min" accessibilityLabel="Total cooking minutes" keyboardType="numeric" placeholderTextColor={colors.textMuted} style={[styles.input, { width: 110 }]} />
            </View>
            </>
            {quickReel && !attached && !recipeLinkOpen ? <Pressable accessibilityRole="button" onPress={() => setRecipeLinkOpen(true)} style={styles.quiet}><Text style={styles.action}>Link a recipe (optional)</Text></Pressable> : attached ? (
              <View style={[styles.row, { alignItems: 'center' }]}>
                <Text style={[styles.body, { flex: 1 }]}>Recipe: <Text style={{ fontFamily: 'Figtree_700Bold' }}>{attached.title}</Text></Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Remove the linked recipe" onPress={() => { setAttached(null); setRecipeName(''); }}><Text style={styles.action}>Change</Text></Pressable>
              </View>
            ) : (
              <>
                <TextInput value={recipeName} onChangeText={setRecipeName} placeholder="Add a recipe (optional)" placeholderTextColor={colors.textMuted} accessibilityLabel="Add a recipe" style={styles.input} />
                {recipeName.trim().length >= 2 ? <RecipeLookup query={recipeName} onQuery={setRecipeName} onPick={(item) => { setAttached(null); setRecipeName(item.title); void chefApi.recipe(item.id).then(({ recipe }) => { setAttached({id:recipe.id,title:recipe.title,revision:recipe.revision}); setRecipeName(recipe.title); if (recipe?.minutes) setPostMinutes(String(recipe.minutes)); if (recipe?.cuisine) setPostCuisine(recipe.cuisine); const meal = (recipe?.meals || []).find((value) => value === 'breakfast' || value === 'lunch' || value === 'dinner'); if (meal) setPostMeal(meal); }).catch(() => undefined); }} actionLabel="Add recipe" label="Add a recipe" offerCreate={false} /> : null}
              </>
            )}
            <View style={styles.row}>
              {photos.map((uri,index) => <View key={`${index}:${uri.slice(-24)}`}><Image source={{uri}} style={styles.thumb}/><Pressable accessibilityRole="button" accessibilityLabel={`Remove photo ${index+1}`} onPress={()=>setPhotos(current=>current.filter((_,at)=>at!==index))} style={{position:'absolute',right:0,top:0,padding:6,borderRadius:14,backgroundColor:colors.surface}}><Icon name="close" size={14} color={colors.text}/></Pressable></View>)}
              {video&&!quickReel?<Pressable accessibilityRole="button" onPress={()=>setAiConsent(true)}><Text style={styles.action}>Draft a recipe from my video</Text></Pressable>:null}
              {uploading?<Text accessibilityLiveRegion="polite" style={styles.body}>{uploadStatus||'Preparing video…'}</Text>:null}
              {video?<Pressable accessibilityRole="checkbox" accessibilityState={{checked:rights}} {...(Platform.OS==='web'?{'aria-checked':rights}:{})} onPress={()=>setRights(value=>!value)} style={{padding:12,borderWidth:1,borderColor:colors.line,borderRadius:12}}><Text style={styles.body}>{rights?'✓':'○'} I made this video or have permission to share it, including its audio.</Text></Pressable>:null}
              {video ? (
                <View style={[styles.thumb, { overflow: 'hidden', backgroundColor: '#000' }]}>
                  <Video source={{ uri: videoSource(videoPreview || video) }} style={StyleSheet.absoluteFill} resizeMode={ResizeMode.COVER} isMuted shouldPlay={false} />
                </View>
              ) : null}
            </View>
            <View style={styles.actions}>
              {!quickReel ? <Pressable accessibilityRole="button" accessibilityLabel="Add a photo" onPress={addPhoto} style={styles.quiet}><Text style={styles.quietText}>Photo</Text></Pressable> : null}
              {quickReel ? <Pressable accessibilityRole="button" disabled={uploading} onPress={() => void addVideo(true)} style={styles.quiet}><Text style={styles.quietText}>Record</Text></Pressable> : null}
              {!params.compose || params.compose === 'post' ? <Pressable accessibilityRole="button" accessibilityLabel="Create a cooking reel instead" onPress={()=>router.push('/challenges/feed?compose=video' as never)} style={styles.quiet}><Text style={styles.quietText}>Create reel</Text></Pressable> : null}
              {retryVideo ? <Pressable accessibilityRole="button" disabled={uploading} onPress={() => void prepareReel(pendingVideo.current, originalVideo)} style={styles.quiet}><Text style={styles.quietText}>Retry video</Text></Pressable> : null}
              {video || originalVideo ? <Pressable accessibilityRole="button" onPress={() => setVideoSettings(true)} style={styles.quiet}><Text style={styles.quietText}>Trim video</Text></Pressable> : null}
              {video && quickReel ? <Pressable accessibilityRole="button" onPress={() => void chooseCover()} style={styles.quiet}><Text style={styles.quietText}>{cover ? 'Change cover' : 'Add cover'}</Text></Pressable> : null}
              {quickReel ? <Pressable accessibilityRole="button" onPress={() => {
                if (video && Platform.OS === 'web') stageReelForStudio({ previewUrl: videoPreview || video, caption: text, recipeId: attached?.id, recipeRevision: attached?.revision });
                router.push(video && Platform.OS === 'web' ? '/studio/create?reel=1' : '/studio/create');
              }} style={styles.quiet}><Text style={styles.quietText}>Edit in Studio</Text></Pressable> : null}
              {video && !quickReel ? <Pressable accessibilityRole="button" onPress={() => setVideo('')} style={styles.quiet}><Text style={styles.quietText}>Remove video</Text></Pressable> : null}
            </View>
            {cover && quickReel ? <Image source={{ uri: cover }} accessibilityLabel="Selected reel cover" style={styles.thumb} /> : null}
            <Text style={styles.label}>Who can see this post?</Text>
            <View style={styles.lanes}>
              {AUDIENCES.map((item) => (
                <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: audience === item.id }} accessibilityLabel={audience === item.id ? `${item.label}, selected` : item.label} onPress={() => { playClick(); setAudience(item.id); }} style={[styles.lane, audience === item.id && styles.laneOn]}>
                  <Text style={[styles.laneText, audience === item.id && styles.laneTextOn]}>{item.label}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.body}>{audienceNote}</Text>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: !canPublish, busy: busy || uploading }} disabled={!canPublish || (quickReel && !video) || (params.compose === 'photo' && !photos.length) || (params.compose === 'recipe' && !attached)} onPress={quickReel ? () => setPreviewOpen(true) : publish} style={[styles.green, { backgroundColor: colors.accentFill, opacity: canPublish ? 1 : 0.5 }]}><Text style={styles.greenText}>{busy ? 'Posting…' : quickReel ? 'Preview Reel' : 'Post'}</Text></Pressable>
          </View>
        ) : null}
        {publishedReel ? <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.cardTitle}>Reel published</Text>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" style={styles.quiet} onPress={() => router.push((publishedReel.audience === 'public' ? discoverClipPath(publishedReel.id) : `/challenges/feed?post=${encodeURIComponent(publishedReel.id)}`) as never)}><Text style={styles.action}>View Reel</Text></Pressable>
            {publishedReel.audience === 'public' ? <Pressable accessibilityRole="button" style={styles.quiet} onPress={async () => {
              const link = publicCuisineLink(discoverClipPath(publishedReel.id));
              try {
                if (Platform.OS === 'web' && navigator.clipboard) { await navigator.clipboard.writeText(link); setNote('Link copied.'); }
                else setNote(link);
              } catch { setNote(link); }
            }}><Text style={styles.action}>{Platform.OS === 'web' ? 'Copy link' : 'Show link'}</Text></Pressable> : null}
          </View>
        </View> : null}
        {note ? <Text selectable accessibilityLiveRegion="polite" style={[styles.note, { color: colors.accent }]}>{note}</Text> : null}
        {lane !== 'following' || writing ? null : (data?.requests || []).map((item) => (
          <View key={item.followerId} style={styles.card}>
            <Text style={styles.cardTitle}>{item.followerName} asked to follow you</Text>
            <View style={styles.actions}>
              <Tap accessibilityLabel={`Accept ${item.followerName}`} onPress={() => you && studioApi.reviewFollow(you, item.followerId, true).then(reload)} style={styles.green}><Text style={styles.greenText}>Accept</Text></Tap>
              <Tap accessibilityLabel={`Decline ${item.followerName}`} onPress={() => you && studioApi.reviewFollow(you, item.followerId, false).then(reload)} style={styles.quiet}><Text style={styles.quietText}>Decline</Text></Tap>
            </View>
          </View>
        ))}
        {!postLane || writing ? null : (
          <Status loading={loading} loadingLabel="Loading community posts…" error={error || (lane === 'following' ? data?.failures.following : data?.failures.posts) ? "Couldn't load the feed." : ''} onRetry={reload}>
            {posts.length ? posts.map((post, index) => {
              const linkedRecipe = post.recipeId ? linkedRecipes[post.recipeId] : undefined;
              const dish = !post.photos.length && !post.video && linkedRecipe?.image ? {uri:linkedRecipe.image,label:linkedRecipe.imageLabel||''} : undefined;
              const followLabel = post.youFollow ? 'Following' : post.youPending ? 'Requested' : post.isPrivate ? 'Request' : 'Follow';
              return (
              <Rise key={post.id} index={index}>
              <View style={styles.postCard}>
                <View style={[styles.author,{paddingHorizontal:20,paddingTop: 14,paddingBottom:12}]}>
                  <View style={styles.avatar}><Text style={styles.avatarText}>{(post.authorName || 'C').slice(0, 1).toUpperCase()}</Text></View>
                  <Pressable accessibilityRole="button" accessibilityLabel={`${post.authorName} profile`} onPress={() => post.username && router.push(`/studio/chef/${post.username}`)} style={{ flex: 1 }}>
                    <Text style={styles.authorName}>{post.authorName}</Text>
                    <VerifiedMark username={post.username} />
                    <Text style={styles.meta}>@{post.username} · {ago(post.createdAt)}{post.audience!=='public'?` · ${AUDIENCES.find(item=>item.id===post.audience)?.label}`:''}</Text>
                  </Pressable>
                  {you?.id !== post.authorId && post.username ? (
                    <Tap accessibilityLabel={`${followLabel} ${post.authorName}`} onPress={() => perform('followAuthor:' + post.id, () => followAuthor(post))} style={styles.quiet}><Text style={styles.quietText}>{followLabel}</Text></Tap>
                  ) : null}
                  <Pressable accessibilityRole="button" accessibilityLabel={moreId===post.id?'Close more actions':'More actions'} accessibilityState={{expanded:moreId===post.id}} onPress={()=>setMoreId(moreId===post.id?'':post.id)} style={styles.iconAction}><Icon name="more" color={colors.textMuted}/></Pressable>
                </View>
                <PostPhotos photos={post.photos} author={post.authorName}/>
                {post.video ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Watch this video full screen" onPress={() => router.push(`/shorts?start=${post.id}`)} style={[styles.photo, { overflow: 'hidden', backgroundColor: '#141516', aspectRatio: 4 / 5, height: undefined }]}>
                    <Video source={{ uri: videoSource(post.video.url) }} style={StyleSheet.absoluteFill} resizeMode={ResizeMode.COVER} isMuted shouldPlay={false} />
                    <View style={styles.playBadge}><Text style={{ color: '#FFFFFF', fontSize: 22 }}>▶</Text></View>
                  </Pressable>
                ) : null}
                {dish ? (
                  <Image source={{ uri: dish.uri }} accessibilityLabel={dish.label || "Linked recipe image"} resizeMode="cover" style={[styles.photo, { height: 280 }]} />
                ) : null}
                {post.sourcePost?<Pressable accessibilityRole="button" onPress={()=>router.push(post.sourcePost?.video?`/shorts?start=${post.sourcePost.id}`:`/challenges/feed?post=${post.sourcePost?.id}`)} style={{paddingHorizontal:20,paddingVertical:8}}><Text style={styles.action}>In response to {post.sourcePost.authorName} · View original</Text></Pressable>:null}
                {post.kind && post.kind !== 'meal' ? <Text style={[styles.meta, { paddingHorizontal:20, color: colors.accent, fontFamily: 'Figtree_700Bold', textTransform: 'none', letterSpacing: 0 }]}>{POST_KINDS.find((item) => item.id === post.kind)?.label.replace(/^A /, '')}</Text> : null}
                {post.text ? <Text style={[styles.body,{paddingHorizontal:20,paddingBottom:4,fontSize:16,lineHeight:25}]}>{post.text}</Text> : null}
                {post.meal || post.cuisine || post.minutes ? <Text style={[styles.meta, { paddingHorizontal: 20, paddingBottom: 8 }]}>{[post.meal, post.cuisine, post.minutes ? `${post.minutes} min` : ''].filter(Boolean).join(' · ')}</Text> : null}
                {post.recipeId ? (
                  <View style={styles.recipeLink}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Open recipe ${post.recipeTitle||''}`} onPress={()=>router.push(`/home/recipe/${post.recipeId}`)} style={styles.recipeOpen}>
                      <View style={styles.recipeIcon}><Icon name="book" size={20} color={colors.accent} /></View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.authorName}>{post.recipeTitle || 'Linked recipe'}</Text>
                        {linkedRecipe?.cuisine || post.cuisine ? <Text style={styles.meta}>{linkedRecipe?.cuisine || post.cuisine}</Text> : null}
                      </View>
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={savedIds.includes(post.recipeId) ? 'Unsave linked recipe' : 'Save linked recipe'} accessibilityState={{ selected: savedIds.includes(post.recipeId) }} onPress={() => perform('saveRecipe:' + post.id, () => saveLinkedRecipe(post))} style={styles.iconAction}>
                      <Icon name="bookmark" size={21} color={savedIds.includes(post.recipeId) ? colors.accent : colors.textMuted} strokeWidth={savedIds.includes(post.recipeId) ? 2.5 : 1.7} />
                    </Pressable>
                  </View>
                ) : null}
                <View style={styles.socialActions}>
                  <Pressable accessibilityRole="button" accessibilityLabel={post.liked?'Unlike':'Like'} accessibilityState={{selected:post.liked}} onPress={()=>perform('like:'+post.id,()=>like(post))} style={styles.socialButton}><Icon name="heart" size={24} color={post.liked?colors.accent:colors.text} strokeWidth={post.liked?2.5:1.7}/>{post.likes>0?<Text style={styles.socialCount}>{post.likes}</Text>:null}</Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel="Comment" accessibilityState={{expanded:openComments===post.id}} onPress={()=>setOpenComments(openComments===post.id?'':post.id)} style={styles.socialButton}><Icon name="chat" size={23} color={colors.text} strokeWidth={1.7}/>{post.comments.length>0?<Text style={styles.socialCount}>{post.comments.length}</Text>:null}</Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel="Share this post" onPress={()=>perform('share:'+post.id,()=>share(post))} style={styles.iconAction}><Icon name="share" size={23} color={colors.text} strokeWidth={1.7}/></Pressable>
                  <View style={{flex:1}}/>
                  <Pressable accessibilityRole="button" accessibilityLabel={savedPostIds.includes(post.id)?'Unsave post':'Save post'} accessibilityState={{selected:savedPostIds.includes(post.id)}} aria-pressed={savedPostIds.includes(post.id)} onPress={()=>perform('savePost:'+post.id,()=>savePost(post))} style={styles.iconAction}><Icon name="bookmark" size={23} color={savedPostIds.includes(post.id)?colors.accent:colors.text} strokeWidth={savedPostIds.includes(post.id)?2.5:1.7}/></Pressable>
                </View>
                {moreId === post.id ? (
                  <View style={styles.expanded}>
                    {post.recipeId ? (
                      <>
                        <Pressable accessibilityRole="button" accessibilityLabel="Add to my week" onPress={() => perform('addWeek:' + post.id, () => addWeek(post))}><Text style={styles.action}>Add to my week</Text></Pressable>
                        <Pressable accessibilityRole="button" accessibilityLabel="Add missing ingredients to the grocery list" onPress={() => perform('grocery:' + post.id, () => grocery(post))}><Text style={styles.action}>Grocery list</Text></Pressable>
                        <Pressable accessibilityRole="button" accessibilityLabel="Cook together" onPress={() => router.push(`/studio/host?recipe=${post.recipeId}`)}><Text style={styles.action}>Cook Together</Text></Pressable>
                      </>
                    ) : null}
                    {you?.id === post.authorId ? <Pressable accessibilityRole="button" onPress={() => perform('remove:' + post.id, () => remove(post))}><Text style={styles.meta}>Remove</Text></Pressable> : (
                      <Pressable accessibilityRole="button" onPress={() => perform('report:' + post.id, () => report(post))}><Text style={styles.meta}>Report</Text></Pressable>
                    )}
                  </View>
                ) : null}
                {openComments === post.id ? (
                  <View style={styles.expanded}>
                    {threadComments(post.comments).map((item) => (
                      <View key={item.id} style={{marginLeft:item.parentId?18:0,gap:5}}><Text style={styles.body}><Text style={styles.cardTitle}>{item.authorName}. </Text>{item.text}</Text><Pressable accessibilityRole="button" accessibilityLabel={`Reply to ${item.authorName}`} onPress={()=>setReplyTargets(current=>({...current,[post.id]:{id:item.parentId||item.id,name:item.authorName}}))}><Text style={styles.action}>Reply</Text></Pressable></View>
                    ))}
                    {replyTargets[post.id]?<Pressable accessibilityRole="button" accessibilityLabel="Cancel reply" onPress={()=>setReplyTargets(current=>{const next={...current};delete next[post.id];return next;})}><Text style={styles.meta}>Replying to {replyTargets[post.id].name} · Cancel</Text></Pressable>:null}
                    <TextInput value={drafts[post.id] || ''} onChangeText={(value) => setDrafts((current) => ({ ...current, [post.id]: value }))} placeholder="Comment on the meal" placeholderTextColor={colors.textMuted} accessibilityLabel="Comment on the meal" onSubmitEditing={()=>perform('comment:'+post.id,()=>comment(post))} style={styles.input} />
                    <Pressable accessibilityRole="button" onPress={() => perform('comment:' + post.id, () => comment(post))}><Text style={styles.action}>Send comment</Text></Pressable>
                  </View>
                ) : null}
              </View>
              </Rise>
              );
            }) : loading ? null : <View style={styles.emptyFeed}>
              <View style={styles.emptyArt}><Icon name={needle?'search':lane==='following'?'users':'chat'} size={32} color={colors.accent}/></View>
              <Text style={styles.emptyTitle}>{needle?'No matching conversations':lane==='following'?'A little quiet in your circle':filter!=='all'?'Start a new conversation':'Good food brings people together.'}</Text>
              <Text style={styles.emptyBody}>{needle?'No posts use those words. Recipe matches stay in the search above.':lane==='following'?'Find cooks you connect with. Their meals, questions, and kitchen moments will appear here.':'Share a meal, swap a tip, or ask the question you have been saving for another cook.'}</Text>
              {needle||lane==='following'?<Pressable accessibilityRole="button" onPress={()=>needle?setFinder(''):setFindingPeople(true)} style={styles.green}><Icon name={needle?'close':'users'} color="#FFFFFF" size={17}/><Text style={styles.greenText}>{needle?'Clear search':'Find cooks'}</Text></Pressable>:null}
            </View>}
            {morePages[lane]?<Pressable accessibilityRole="button" accessibilityLabel="Load more posts" disabled={fetchingMore} onPress={loadMorePosts} style={styles.quiet}><Text style={[styles.quietText,{textAlign:'center'}]}>{fetchingMore?'Loading…':'Load more posts'}</Text></Pressable>:posts.length>0?<Text style={[styles.meta,{textAlign:'center',padding:18}]}>You’re up to date. There’s always another kitchen to discover.</Text>:null}
          </Status>
        )}
        </View>
        </View>
      </ScrollView>
      <Sheet visible={aiConsent} onClose={()=>{if(!suggesting)setAiConsent(false);}} title="Create a recipe draft"><Text style={styles.body}>This sends three frames from your video and your caption to OpenAI. Only request this for a video you have permission to use. Suggestions can miss ingredients and cannot establish exact quantities, allergens, or cooking times. You review the private draft before saving or publishing.</Text><Pressable accessibilityRole="button" disabled={suggesting} style={styles.green} onPress={async()=>{if(!you||!video)return;setSuggesting(true);try{const result=await feedCall<{recipe:Partial<Recipe>}>('/media/recipe-suggestion',{method:'POST',body:JSON.stringify({url:video,caption:text,consent:true})});const key=`video-draft-${Date.now()}`;await saveRecipeDraft({key,ownerId:you.id,updatedAt:new Date().toISOString(),recipe:{...result.recipe,privacy:'private',sourceRecipeId:attached?.id} as Partial<LibraryRecipe>,sourceId:attached?.id});setAiConsent(false);router.push(`/cookbook/create?draft=${encodeURIComponent(key)}`);}catch(error){setNote(error instanceof Error?error.message:'A draft could not be prepared.');}finally{setSuggesting(false);}}}><Text style={styles.greenText}>{suggesting?'Preparing a draft…':'Send frames & create a private draft'}</Text></Pressable><Pressable accessibilityRole="button" style={styles.quiet} onPress={()=>{setAiConsent(false);router.push('/cookbook/create');}}><Text style={styles.action}>Write it myself</Text></Pressable></Sheet>
      <Sheet visible={previewOpen} onClose={() => { if (!busy) setPreviewOpen(false); }} title="Preview Reel">
        {previewOpen && video ? <Video useNativeControls source={{ uri: videoSource(videoPreview || video) }} posterSource={cover ? { uri: cover } : undefined} usePoster={Boolean(cover)} style={{ width: '100%', height: 240 }} resizeMode={ResizeMode.CONTAIN} /> : null}
        {text.trim() ? <Text style={styles.body}>{text.trim()}</Text> : null}
        {attached ? <Text style={styles.body}>Linked recipe: {attached.title}</Text> : null}
        <Text style={styles.meta}>{AUDIENCES.find(item => item.id === audience)?.label}</Text>
        {note ? <Text accessibilityLiveRegion="polite" style={styles.body}>{note}</Text> : null}
        <Pressable accessibilityRole="button" disabled={busy || !video || !rights} style={styles.green} onPress={() => void publish()}><Text style={styles.greenText}>{busy ? 'Publishing…' : 'Publish Reel'}</Text></Pressable>
      </Sheet>
      <Sheet visible={videoSettings} onClose={()=>setVideoSettings(false)} title="Video tools"><Text style={styles.body}>Keep your original audio or mute it. Add your caption in the post. These settings prepare a separate copy of the video.</Text><Text style={styles.label}>Trim start · seconds</Text><TextInput accessibilityLabel="Video trim start seconds" value={trimStart} onChangeText={setTrimStart} keyboardType="decimal-pad" style={styles.input}/><Text style={styles.label}>Trim end · seconds (blank keeps the end)</Text><TextInput accessibilityLabel="Video trim end seconds" value={trimEnd} onChangeText={setTrimEnd} keyboardType="decimal-pad" style={styles.input}/><Pressable accessibilityRole="checkbox" accessibilityState={{checked:videoMute}} {...(Platform.OS==='web'?{'aria-checked':videoMute}:{})} onPress={()=>setVideoMute(v=>!v)}><Text style={styles.action}>{videoMute?'✓':'○'} Mute original audio</Text></Pressable><View style={{flexDirection:'row',gap:12}}>{(['natural','warm','contrast'] as const).map(look=><Pressable key={look} accessibilityRole="radio" accessibilityState={{checked:videoLook===look}} {...(Platform.OS==='web'?{'aria-checked':videoLook===look}:{})} onPress={()=>setVideoLook(look)} style={styles.quiet}><Text style={styles.action}>{videoLook===look?'✓ ':''}{look}</Text></Pressable>)}</View><Pressable accessibilityRole="button" disabled={uploading} style={styles.green} onPress={async()=>{if(!originalVideo){setVideoSettings(false);setNote('Video settings are ready. Choose a video to apply them.');return;}setUploading(true);try{const result=await processUploadedVideo(originalVideo,videoOptions,setUploadStatus);if('error' in result){setNote(result.error);return;}setVideo(result.url);setVideoPreview(result.previewUrl||result.url);setVideoSettings(false);setNote('Video tools applied. Review your clip before posting.');}finally{setUploading(false);}}}><Text style={styles.greenText}>{uploading?'Preparing…':originalVideo?'Apply to this video':'Use for my next video'}</Text></Pressable></Sheet>
    </View>
  );
}

function PostPhotos({photos,author}:{photos:string[];author:string}) {
  const [width,setWidth]=React.useState(0);const [index,setIndex]=React.useState(0);
  if(!photos.length)return null;
  return <View onLayout={event=>setWidth(event.nativeEvent.layout.width)} style={{width:'100%',aspectRatio:4/3,backgroundColor:'#E8EBE5'}}>
    {width>0?<ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={32} onScroll={event=>setIndex(Math.max(0,Math.min(photos.length-1,Math.round(event.nativeEvent.contentOffset.x/width))))}>{photos.map((uri,at)=><Image key={`${at}:${uri.slice(-24)}`} source={{uri}} accessibilityLabel={`Photo ${at+1} of ${photos.length} from ${author}`} resizeMode="cover" style={{width,height:'100%'}}/>)}</ScrollView>:null}
    {photos.length>1?<View pointerEvents="none" style={{position:'absolute',right:14,top:14,backgroundColor:'rgba(0,0,0,.52)',paddingHorizontal:10,paddingVertical:6,borderRadius:20}}><Text style={{color:'#FFFFFF',fontFamily:'Figtree_600SemiBold',fontSize:11}}>{index+1} / {photos.length}</Text></View>:null}
  </View>;
}

function SessionList({ title, empty, items, onOpen }: { title: string; empty: string; items: StudioCard[]; onOpen: (code: string) => void }) {
  const page = useResultPage(items, 6, title);
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text style={[styles.cardTitle, { color: colors.text }]}>{title}</Text>
      {items.length ? page.items.map((item) => (
        <Pressable key={item.code} accessibilityRole="button" accessibilityLabel={`${item.status === 'live' ? 'Watch' : 'Open'} ${item.title}`} onPress={() => onOpen(item.code)} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <Text style={[styles.meta, { color: item.status === 'live' ? colors.orange : colors.textMuted }]}>{item.status === 'live' ? `Live · ${item.here === 1 ? '1 person here' : `${item.here} people here`}` : item.startsAt ? new Date(item.startsAt).toLocaleString() : item.status === 'ended' ? 'Ended' : item.status === 'draft' ? 'Draft' : 'Scheduled'}</Text>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{item.title}</Text>
          <Text style={[styles.meta, { color: colors.textMuted }]}>{item.hostName}{item.cuisine ? ` · ${item.cuisine}` : ''}</Text>
        </Pressable>
      )) : <Text style={[styles.body, { color: colors.textMuted }]}>{empty}</Text>}
      <ResultPager page={page} label="sessions" />
    </View>
  );
}

// Styles follow the theme so the feed reads correctly in light and dark mode.
function makeStyles(c: ThemeColors) {
  return StyleSheet.create({
  tools:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},tool:{flexDirection:'row',alignItems:'center',gap:7,minHeight:44,paddingHorizontal:3},
  discoveryLinks:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},discoveryText:{color:c.accent,fontFamily:'Figtree_600SemiBold',fontSize:12},
  postCard:{backgroundColor:c.surface,borderRadius:13,borderWidth:0,overflow:'hidden',gap:10,marginBottom:4,shadowOpacity:0,elevation:0},authorName:{color:c.text,fontFamily:'Figtree_700Bold',fontSize:14,lineHeight:20},iconAction:{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'},recipeLink:{flexDirection:'row',alignItems:'center',marginHorizontal:16,paddingHorizontal:10,borderRadius:14,backgroundColor:c.surfaceSoft},recipeOpen:{flex:1,minWidth:0,minHeight:58,flexDirection:'row',alignItems:'center',gap:10},recipeIcon:{width:40,height:40,borderRadius:12,backgroundColor:c.accentSoft,alignItems:'center',justifyContent:'center'},socialActions:{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:12,paddingBottom:10},socialButton:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,minHeight:44,minWidth:44},socialCount:{color:c.text,fontFamily:'Figtree_600SemiBold',fontSize:12},expanded:{gap:10,backgroundColor:c.surfaceSoft,padding:20,borderTopWidth:1,borderTopColor:c.line},
  emptyFeed:{alignItems:'center',paddingHorizontal:28,paddingVertical:42,gap:16,borderWidth:0,borderRadius:24,backgroundColor:c.accentSoft},emptyArt:{width:76,height:76,borderRadius:28,backgroundColor:c.surface,alignItems:'center',justifyContent:'center',marginBottom:4},emptyTitle:{color:c.text,fontFamily:'Figtree_700Bold',fontSize:28,lineHeight:34,textAlign:'center',maxWidth:360},emptyBody:{color:c.textMuted,fontFamily:'Figtree_400Regular',fontSize:14,lineHeight:23,textAlign:'center',maxWidth:340},
  videoTile: { width: '31.5%', aspectRatio: 9 / 16, borderRadius: 16, overflow: 'hidden', backgroundColor: c.wash, justifyContent: 'flex-end' },
  videoShade: { padding: 8, backgroundColor: 'rgba(0,0,0,0.35)', gap: 2 },
  playBadge: { position: 'absolute', top: '42%', alignSelf: 'center', width: 56, height: 56, borderRadius: 28, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  screen: { flex: 1, backgroundColor: c.background },
  page: { padding: 16, paddingTop: 20, paddingBottom: 120, gap: 14, width: '100%', maxWidth: 760, alignSelf: 'center' },
  pageWide: { maxWidth: 820 },
  main: { flex: 1, gap: 12, minWidth: 0 },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 4 },
  tab: { minHeight:44,justifyContent:'center',paddingHorizontal:9,paddingVertical:9 },
  filterRow: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8, minHeight: 44, justifyContent: 'center' },
  stories: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  story: { alignItems: 'center', gap: 4, width: 72 },
  storyRing: { width: 64, height: 64, borderRadius: 32, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  back: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  kicker: { color: c.accentFill, fontFamily: 'Figtree_700Bold', fontSize: 11, lineHeight: 20, letterSpacing: 1.5 },
  sub: { color: c.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 22 },
  lanes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  lane: { borderRadius: 999, borderWidth: 0, backgroundColor: c.accentSoft, paddingHorizontal: 14, paddingVertical: 8, minHeight: 44, justifyContent: 'center' },
  laneOn: { backgroundColor: c.accentFill, borderColor: c.accentFill },
  laneText: { color: c.text, fontFamily: 'Figtree_700Bold', fontSize: 14 },
  laneTextOn: { color: '#FFFFFF' },
  card: { backgroundColor:c.surface,borderRadius:14,borderWidth:1,borderColor:c.line,padding:18,gap:14, shadowColor: '#252820', shadowOpacity: 0.035, shadowRadius: 16, shadowOffset: { width: 0, height: 5 } },
  author: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: c.accent, fontFamily: 'Figtree_700Bold', fontSize: 18 },
  cardTitle: { color: c.text, fontFamily: 'Figtree_700Bold', fontSize: 18, lineHeight: 24 },
  body: { color: c.text, fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 22 },
  meta: { color: c.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 18 },
  recipe: { color: c.accent, fontFamily: 'Figtree_700Bold', fontSize: 16 },
  input: { color: c.text, backgroundColor: c.background, borderColor: c.line, borderWidth: 1, borderRadius: 12, fontFamily: 'Figtree_500Medium', fontSize: 16, paddingHorizontal: 12, paddingVertical: 10, minHeight: 44 },
  label: { color: c.text, fontFamily: 'Figtree_700Bold', fontSize: 15 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumb: { width: 72, height: 72, borderRadius: 12 },
  photo: { width:'100%',aspectRatio:4/3,backgroundColor:c.surfaceSoft },
  shorts: { minHeight: 520, justifyContent: 'center', borderRadius: 24 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' },
  action: { minHeight: 44, paddingVertical: 12, color: c.accent, fontFamily: 'Figtree_700Bold', fontSize: 15 },
  quiet: { borderRadius: 16, borderWidth: 1, borderColor: c.line, paddingHorizontal: 12, paddingVertical: 8, minHeight: 44, justifyContent: 'center' },
  quietText: { color: c.text, fontFamily: 'Figtree_700Bold', fontSize: 14 },
  disabled: { color: c.textMuted, fontFamily: 'Figtree_700Bold', fontSize: 14 },
  green: { flexDirection:'row', alignItems:'center', justifyContent:'center', gap:7, minHeight:44, backgroundColor: c.accentFill, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  greenText: { color: '#FFFFFF', fontFamily: 'Figtree_700Bold', fontSize: 15 },
  note: { color: c.accentFill, fontFamily: 'Figtree_700Bold', fontSize: 15 },
  later: { color: c.textMuted, fontSize: 13, lineHeight: 18 },
});
}

function useStyles() {
  const { colors } = useTheme();
  return React.useMemo(() => makeStyles(colors), [colors]);
}
