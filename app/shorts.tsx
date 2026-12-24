import { durableReels } from '@/lib/durableReels';
import { useIsFocused } from '@react-navigation/native';
import { useWindowDimensions } from '@/kit/appWindow';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { canUseAccount } from '@/lib/accountAccess';
import { ResizeMode, Video } from 'expo-av';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/kit/Button';
import { Icon, IconName } from '@/kit/Icon';
import { Sheet } from '@/kit/Sheet';
import { chefApi, Recipe } from '@/lib/chefApi';
import { feedCall, Post, threadComments, viewerQuery } from '@/lib/feed';
import { kitchen, PantryItem } from '@/lib/kitchen';
import { addPantryGroceries } from '@/lib/pantryGroceries';
import { pantryReadiness } from '../shared/pantry-match';
import { cookHref } from '../shared/cook-flow';
import { shareLink, videoSource } from '@/lib/media';
import { addDays, addToPlan, startOf, todayIn, Week } from '@/lib/plan';
import { studioApi, studioYou, StudioYou } from '@/lib/studio';
import { formatMinutes } from '@/lib/time';
import { DishPhoto } from '@/features/menu/ui';

import { DiscoveryItem, DiscoveryMode, discoveryFeed, discoveryEvent } from '@/lib/discovery';
import { useDiscoveryTracking } from '@/features/discovery/useDiscoveryTracking';

const INK = '#FFFFFF';
const DIM = 'rgba(255,255,255,0.78)';

function RailButton({ icon, label, active, onPress }: { icon: IconName; label: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: active }} onPress={onPress} style={styles.rail} hitSlop={6}>
      <View style={[styles.railIcon, active ? { backgroundColor: 'rgba(200,117,82,0.9)' } : null]}>
        <Icon name={icon} size={24} color={INK} strokeWidth={active ? 2.4 : 2} />
      </View>
      <Text style={styles.railLabel}>{label}</Text>
    </Pressable>
  );
}

// Full-screen vertical videos from the community. Only the video on screen plays; opening a recipe
// preview pauses it in place, and closing the preview resumes from the same moment.
export default function ShortsScreen() {
  const router = useRouter();
  const focused=useIsFocused();
  const reduced=useReduceMotion();
  const [hidden,setHidden]=useState(false);
  const [signedIn,setSignedIn]=useState(false);
  const [manualPlay,setManualPlay]=useState(false);
  const locks=useRef(new Set<string>());
  useEffect(()=>{if(Platform.OS!=='web')return;const changed=()=>setHidden(document.hidden);document.addEventListener('visibilitychange',changed);return()=>document.removeEventListener('visibilitychange',changed);},[]);
  const insets = useSafeAreaInsets();
  const { start } = useLocalSearchParams<{ start?: string }>();
  const { width, height } = useWindowDimensions();
  const [you, setYou] = useState<StudioYou | null>(null);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [error, setError] = useState('');
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const [savedPosts, setSavedPosts] = useState<string[]>([]);
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [mode,setMode]=useState<DiscoveryMode>('foryou');const seed=useRef(String(Date.now()));const generation=useRef(0);
  const [recommendations,setRecommendations]=useState<Record<string,DiscoveryItem>>({});
  const [moreOpen,setMoreOpen]=useState(false);const [pantryStock,setPantryStock]=useState<PantryItem[]>([]);const [assumeStaples,setAssumeStaples]=useState(false);
  const [commenting, setCommenting] = useState(false);
  const [draft, setDraft] = useState('');const [replyTarget,setReplyTarget]=useState<{id:string;name:string}|null>(null);
  const [note, setNote] = useState('');
  const scroller = useRef<ScrollView>(null);
  const placed = useRef(false);
  const nextCursor=useRef('');const paging=useRef(false);const blockedNames=useRef<string[]>([]);
  const [loadingMore,setLoadingMore]=useState(false);
  const players = useRef<Record<string, Video | null>>({});
  const holding = Boolean(recipe) || commenting || moreOpen;
  const tracked=posts?.[index];const trackedItem=tracked?(recommendations[tracked.id]||{id:`post:${tracked.id}`,kind:'reel',post:tracked,reason:'A cooking video shared with you'}):undefined;
  const trackStatus=useDiscoveryTracking(trackedItem,focused&&!hidden&&!holding&&!paused&&(!reduced||manualPlay),true);

  // Playback is driven through the player itself so pausing for a recipe preview holds the exact
  // frame, and closing the preview resumes from there.
  useEffect(() => {
    (posts || []).forEach((post, place) => {
      const player = players.current[post.id];
      if (!player) return;
      const play = place === index && !paused && !holding && focused && !hidden && (!reduced||manualPlay);
      (play ? player.playAsync() : player.pauseAsync()).catch(() => undefined);
    });
  }, [posts, index, paused, holding, focused, hidden, reduced, manualPlay]);

  const load = useCallback(async () => {
    const request=++generation.current;setPosts(null);placed.current=false;
    try {
      const me = await studioYou();
      setYou(me);
      setSignedIn(await canUseAccount(me));
      const result=await discoveryFeed(mode,seed.current,'','reels');if(request!==generation.current)return;
      setRecommendations(Object.fromEntries(result.items.filter(i=>i.post).map(i=>[i.post!.id,i])));
      const body={posts:result.items.flatMap(i=>i.post?[i.post]:[]),nextCursor:result.nextCursor};
      nextCursor.current=body.nextCursor||'';
      if(start&&!body.posts.some(post=>post.id===start)){const linked=await feedCall<{post:Post}>(`/feed/${encodeURIComponent(start)}?${viewerQuery(me)}`).catch(()=>feedCall<{post:Post}>(`/reels/${encodeURIComponent(start)}`).catch(()=>null));if(linked?.post.video)body.posts.unshift(linked.post);}
      const blocked = await kitchen.blocked();blockedNames.current=blocked;
      setPosts(body.posts.filter((post) => !blocked.some((name) => name.toLowerCase() === post.authorName.toLowerCase())));
      setSavedPosts(await kitchen.savedPosts());
      setError('');
    } catch {
      setError('Videos could not load. Check the connection and try again.');
    }
  }, [start,mode]);

  useEffect(() => {
    load();
  }, [load]);

  // Open at the video someone tapped in the feed.
  useEffect(() => {
    if (!posts || placed.current) return;
    placed.current = true;
    const at = Math.max(0, posts.findIndex((post) => post.id === start));
    setIndex(at);
    if (at) setTimeout(() => scroller.current?.scrollTo({ y: at * height, animated: false }), 0);
  }, [posts, start, height]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (!focused || holding || (event.target as HTMLElement)?.closest('input,textarea,button,[contenteditable="true"]') || !posts?.length) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const next = Math.min(posts.length - 1, Math.max(0, index + (event.key === 'ArrowDown' ? 1 : -1)));
        scroller.current?.scrollTo({ y: next * height, animated: true });
        setIndex(next);
      }
      if (event.key === ' ') {event.preventDefault();if(reduced&&!manualPlay){setManualPlay(true);setPaused(false);}else setPaused(value=>!value);}
      if (event.key === 'm') setMuted((value) => !value);
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace('/challenges/feed');
  }

  function onScrollEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const next = Math.max(0,Math.min((posts?.length||1)-1,Math.round(event.nativeEvent.contentOffset.y / height)));
    if(next>=(posts?.length||0)-3)loadMore();
    if (next !== index) {
      setIndex(next);
      setPaused(false);setManualPlay(false);
    }
  }

  async function loadMore(){
    if(!nextCursor.current||paging.current)return;paging.current=true;setLoadingMore(true);
    try{const request=generation.current;const result=await discoveryFeed(mode,seed.current,nextCursor.current,'reels');if(request!==generation.current)return;setRecommendations(previous=>({...previous,...Object.fromEntries(result.items.filter(i=>i.post).map(i=>[i.post!.id,i]))}));nextCursor.current=result.nextCursor||'';const visible=result.items.flatMap(i=>i.post?[i.post]:[]).filter(post=>!blockedNames.current.some(name=>name.toLowerCase()===post.authorName.toLowerCase()));setPosts(previous=>[...(previous||[]),...visible.filter(post=>!previous?.some(item=>item.id===post.id))]);}
    catch{setNote('More reels could not load. Scroll again to retry.');}finally{paging.current=false;setLoadingMore(false);}
  }

  function needAccount(action: string) {
    if (you?.username&&signedIn) return false;
    setNote(action + ' is unavailable in guest mode.');
    return true;
  }

  async function perform(key:string,task:()=>Promise<void>){if(locks.current.has(key))return;locks.current.add(key);try{await task();}catch{setNote('Could not complete that action. Please try again.');}finally{locks.current.delete(key);}}

  function replace(post: Post) {
    setPosts((list) => (list || []).map((item) => (item.id === post.id ? { ...item, ...post, video:item.video&&post.video&&item.video.url.split('?')[0]===post.video.url.split('?')[0]?item.video:post.video } : item)));
  }

  async function like(post: Post) {
    if (needAccount('like videos')) return;
    try {
      const body = await feedCall<{ post: Post }>(`/feed/${post.id}/like`, { method: 'POST', body: JSON.stringify({ personId: you?.id }) });
      replace(body.post);if(body.post.liked)void discoveryEvent({id:`post:${post.id}`,kind:'reel',post,reason:''},'like').catch(()=>{});
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'That like did not go through.');
    }
  }

  async function comment(post: Post) {
    if (needAccount('comment')) return;
    if (!draft.trim()) return;
    try {
      const body = await feedCall<{ post: Post }>(`/feed/${post.id}/comments`, { method: 'POST', body: JSON.stringify({ personId: you?.id, text: draft,parentId:replyTarget?.id }) });
      replace(body.post);
      setDraft('');setReplyTarget(null);
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'The comment could not be sent.');
    }
  }

  async function follow(post: Post) {
    if (needAccount('follow cooks') || !you) return;
    try {
      const on = !(post.youFollow || post.youPending);
      const body = await studioApi.follow(you, post.authorName, on, post.username);
      setPosts((list) => (list || []).map((item) => (item.username === post.username ? { ...item, youFollow: body.status === 'accepted', youPending: body.status === 'pending' } : item)));
      if(on)void discoveryEvent({id:`post:${post.id}`,kind:'reel',post,reason:''},'follow').catch(()=>{});
      setNote(body.status === 'pending' ? `Request sent to ${post.authorName}.` : on ? `You follow ${post.authorName}.` : `You unfollowed ${post.authorName}.`);
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Could not update that follow.');
    }
  }

  async function save(post: Post) {
    const next = savedPosts.includes(post.id) ? savedPosts.filter((id) => id !== post.id) : [...savedPosts, post.id];
    if(next.includes(post.id)&&post.recipeId){const linked=(await chefApi.recipe(post.recipeId)).recipe;const ids=await kitchen.saved();await kitchen.saveSaved([...new Set([...ids,linked.id])]);}
    await kitchen.saveSavedPosts(next);
    if(next.includes(post.id))void discoveryEvent(recommendations[post.id]||{id:`post:${post.id}`,kind:'reel',post,reason:''},'save').catch(()=>{});
    setSavedPosts(next);
    setNote(next.includes(post.id) ? (post.recipeId?'Video and linked recipe saved in Recipes.':'Video saved in Recipes → Saved posts & reels.') : 'Video removed. Your saved recipes are preserved.');
  }

  async function share(post: Post) {
    void discoveryEvent(recommendations[post.id]||{id:`post:${post.id}`,kind:'reel',post,reason:''},'share').catch(()=>{});
    const message = await shareLink(post.recipeTitle ? `${post.recipeTitle} by ${post.authorName}` : `A cooking video by ${post.authorName}`, `/shorts?start=${post.id}`);
    if (message) setNote(message);
  }

  async function openRecipe(post: Post) {
    if (!post.recipeId) return;
    setPaused(true);
    try {
      const [record,stock,prefs]=await Promise.all([chefApi.recipe(post.recipeId),kitchen.pantry(),kitchen.discoveryPrefs()]);setRecipe(record.recipe);setPantryStock(stock);setAssumeStaples(Boolean(prefs.assumeStaples));void discoveryEvent(recommendations[post.id]||{id:`post:${post.id}`,kind:'reel',post,reason:''},'recipe_open').catch(()=>{});
    } catch {
      setNote('That recipe could not be opened.');
      setPaused(false);
    }
  }

  async function plan(item: Recipe) {
    const week = ((await kitchen.mealPlan()) as Week) || {};
    const days = week.days || [];
    // The first day from today without a dinner, or tomorrow when the dish needs a long soak.
    const first = days.length ? todayIn(startOf(week)) + ((item.waitMinutes || 0) >= 240 ? 1 : 0) : (item.waitMinutes || 0) >= 240 ? 1 : 0;
    const open = [0, 1, 2, 3, 4, 5, 6].find((day) => day >= first && !days.some((row) => row.day === day + 1 && (row.meal || 'dinner') === 'dinner'));
    if (open === undefined) {
      setNote('Every dinner this week is planned. Open Plan to swap one.');
      return;
    }
    const next = await addToPlan(item, open, 'dinner');
    const date = addDays(startOf(next), open);
    setNote(`${item.title} is dinner on ${date.toLocaleDateString(undefined, { weekday: 'long' })}. Groceries were updated.`);
  }

  useEffect(()=>{setDraft('');setReplyTarget(null);},[index]);
  useEffect(()=>{if(!note)return;const timer=setTimeout(()=>setNote(''),4500);return()=>clearTimeout(timer);},[note]);
  const current = posts?.[index];
  const pantryReview = recipe ? pantryReadiness(recipe, pantryStock, { servings: recipe.servings, assumeStaples }) : null;

  return (
    <View style={styles.screen}>
      {!posts ? (
        <View style={styles.center}>
          <Text style={styles.centerText}>{error || 'Loading videos…'}</Text>
          {error ? <View style={{ width: 200, marginTop: 12 }}><Button label="Try again" onPress={load} /></View> : null}
        </View>
      ) : !posts.length ? (
        <View style={styles.center}>
          <Icon name="camera" size={40} color={INK} />
          <Text style={[styles.centerTitle]}>No cooking videos yet</Text>
          <Text style={styles.centerText}>Share a cooking clip, or swipe through recipes in Discover.</Text>
          <View style={{ width: 240, marginTop: 16, gap: 10 }}>
            <Button label="Post a video" onPress={() => router.replace('/challenges/feed?compose=video')} />
            <Button label="Discover recipes" variant="secondary" onPress={()=>router.replace('/home')} />
          </View>
        </View>
      ) : (
        <ScrollView
          ref={scroller}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          onMomentumScrollEnd={onScrollEnd}
          onScrollEndDrag={Platform.OS === 'web' ? onScrollEnd : undefined}
          scrollEventThrottle={16}
          onScroll={Platform.OS === 'web' ? onScrollEnd : undefined}
          style={{ flex: 1 }}
        >
          {posts.map((post, place) => {
            const active = place === index;
            const near = Math.abs(place - index) <= 1;
            const followLabel = post.youFollow ? 'Following' : post.youPending ? 'Requested' : 'Follow';
            return (
              <View key={post.id} style={{ width, height, backgroundColor: '#111113', alignItems:'center' }}><View style={{width:'100%',maxWidth:560,height:'100%',overflow:'hidden',backgroundColor:'#000'}}>
                <Pressable accessibilityRole="button" accessibilityLabel={paused && active ? 'Play video' : 'Pause video'} onPress={() => {if(reduced&&!manualPlay){setManualPlay(true);setPaused(false);}else setPaused(value=>!value);}} style={StyleSheet.absoluteFill}>
                  {near && post.video ? (
                    <Video
                      ref={(player) => { players.current[post.id] = player; }}
                      source={{ uri: videoSource(post.video.url) }}
                      style={StyleSheet.absoluteFill}
                      videoStyle={{ width: '100%', height: '100%' }}
                      resizeMode={ResizeMode.COVER}
                      shouldPlay={active && !paused && !holding && focused && !hidden && (!reduced||manualPlay)}
                      onPlaybackStatusUpdate={active?trackStatus:undefined}
                      isMuted={muted}
                      isLooping
                      onError={()=>{if(active){setPaused(true);setNote('This clip could not play. Refresh the viewer or open its post.');}}}
                    />
                  ) : null}
                  {active && (paused || (reduced&&!manualPlay)) ? (
                    <View style={styles.playMark}><Text style={{ color: INK, fontSize: 34 }}>▶</Text></View>
                  ) : null}
                </Pressable>

                <View style={[styles.bottom, { paddingBottom: insets.bottom + 24 }]} pointerEvents="box-none">
                  <View style={styles.who}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`${post.authorName} profile`} onPress={() => post.username && router.push(`/studio/chef/${post.username}`)} style={styles.avatar}>
                      <Text style={{ color: INK, fontFamily: 'Figtree_700Bold' }}>{post.authorName.charAt(0).toUpperCase()}</Text>
                    </Pressable>
                    <Text style={styles.name}>@{post.username}</Text>
                    {you?.id !== post.authorId ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={`${followLabel} ${post.authorName}`} onPress={() => perform('follow:'+post.id,()=>follow(post))} style={[styles.follow, post.youFollow ? { backgroundColor: 'transparent' } : null]}>
                        <Text style={{ color: INK, fontFamily: 'Figtree_700Bold', fontSize: 13 }}>{followLabel}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  {post.sourcePost?<Pressable accessibilityRole="button" onPress={()=>router.push(post.sourcePost?.video?`/shorts?start=${post.sourcePost.id}`:`/challenges/feed?post=${post.sourcePost?.id}`)}><Text style={styles.caption}>Inspired by {post.sourcePost.authorName} · Original</Text></Pressable>:null}
                  {post.text ? <Text style={styles.caption} numberOfLines={4}>{post.text}</Text> : null}
                  {post.recipeId ? (
                    <Pressable accessibilityRole="button" accessibilityLabel={`Cook ${post.recipeTitle}`} onPress={() => openRecipe(post)} style={styles.cook}>
                      <Icon name="hat" size={18} color="#594478" />
                      <Text style={{ color: '#594478', fontFamily: 'Figtree_700Bold' }}>Cook this · {post.recipeTitle}</Text>
                    </Pressable>
                  ) : null}
                </View>

                <View style={[styles.rails, { bottom: insets.bottom + 120 }]}>
                  {!post.durable?<RailButton icon="heart" label={post.liked?`Unlike · ${post.likes}`:`Like · ${post.likes}`} active={post.liked} onPress={() => perform('like:'+post.id,()=>like(post))} />:null}
                  {!post.durable?<RailButton icon="chat" label={`Comments · ${post.comments.length}`} onPress={() => setCommenting(true)} />:null}
                  <RailButton icon="bookmark" label={savedPosts.includes(post.id) ? 'Saved' : 'Save'} active={savedPosts.includes(post.id)} onPress={() => perform('save:'+post.id,()=>save(post))} />
                  <RailButton icon="more" label="More" onPress={()=>setMoreOpen(true)}/>
                  <RailButton icon="share" label="Share" onPress={() => perform('share:'+post.id,()=>share(post))} />
                </View>
              </View></View>
            );
          })}
        </ScrollView>
      )}

      <View style={[styles.top, { paddingTop: insets.top + 12 }]} pointerEvents="box-none">
        <Pressable accessibilityRole="button" accessibilityLabel="Close videos" onPress={close} style={styles.topBtn}><Text style={{ color: INK, fontSize: 18, fontFamily: 'Figtree_700Bold' }}>✕</Text></Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Icon name="leaf" color="#D3C4FF" size={18} /><Text style={styles.topTitle}>cuisine.</Text></View>
        {posts?.length ? (
          <Pressable accessibilityRole="button" accessibilityLabel={muted ? 'Turn sound on' : 'Mute'} onPress={() => setMuted(!muted)} style={styles.topBtn}>
            <Icon name={muted?'muted':'sound'} color={INK} size={21}/>
          </Pressable>
        ) : <View style={{ width: 44 }} />}
      </View>

      <View style={{position:'absolute',top:insets.top+64,left:0,right:0,alignItems:'center'}}><View style={{flexDirection:'row',gap:8}}>{([{id:'foryou',label:'For you'},{id:'following',label:'Following'},{id:'world',label:'World'}] as const).map(tab=><Pressable key={tab.id} accessibilityRole="tab" {...(Platform.OS==='web'?{'aria-selected':mode===tab.id}:{})} style={{padding:10,borderRadius:20,backgroundColor:mode===tab.id?'#EEE7FF':'rgba(0,0,0,.55)'}} onPress={()=>{setIndex(0);seed.current=String(Date.now());if(mode===tab.id)load();else setMode(tab.id);scroller.current?.scrollTo({y:0,animated:false});}}><Text style={{color:mode===tab.id?'#21182F':INK,fontFamily:'Figtree_600SemiBold'}}>{tab.label}</Text></Pressable>)}</View></View>
      {loadingMore?<View pointerEvents="none" style={{position:'absolute',bottom:12,alignSelf:'center'}}><Text style={{color:INK}}>Loading more reels…</Text></View>:null}
      {note ? (
        <View accessibilityLiveRegion="polite" pointerEvents="none" style={[styles.toast, { top: insets.top + 120 }]}>
          <Text style={{ color: '#2A1E2C', fontFamily: 'Figtree_600SemiBold', textAlign: 'center' }}>{note}</Text>
        </View>
      ) : null}

      <Sheet placement={width>=1200?'side':'bottom'} visible={Boolean(recipe)} onClose={() => { setRecipe(null); setPaused(false); }} title={recipe?.title || ''}>
        {recipe ? (
          <View style={{ gap: 14 }}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <DishPhoto small recipe={recipe} style={{ width: 72, height: 72, borderRadius: 16 }} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: '#68716A', fontFamily: 'Figtree_600SemiBold' }}>{[recipe.cuisine, formatMinutes(recipe.minutes), recipe.servings ? `Serves ${recipe.servings}` : ''].filter(Boolean).join(' · ')}</Text>
                <Text style={{ color: '#2A1E2C', fontFamily: 'Figtree_400Regular', lineHeight: 20 }} numberOfLines={3}>{recipe.description}</Text>
              </View>
            </View>
            {recipe.waitNote && (recipe.waitMinutes || 0) >= 120 ? <Text style={{ color: '#A85A3A', fontFamily: 'Figtree_600SemiBold' }}>Plan ahead: {recipe.waitNote}</Text> : null}
            <Text style={{ color: '#2A1E2C', fontFamily: 'Figtree_500Medium' }}>{recipe.ingredients.length} ingredients · {recipe.steps.length} steps</Text>
            <Button label="Open the recipe" onPress={() => { const id = recipe.id; setRecipe(null); router.push(`/home/recipe/${id}`); }} />
            <Text style={{color:'#56525D',lineHeight:22}}>{pantryReview ? `${pantryReview.label}. ${pantryReview.missing.map((line) => line.text).join(' ') || pantryReview.unknown.map((line) => line.text).join(' ')}` : 'Checking your pantry.'}{pantryReview?.assumed.length ? ` Assumed at home: ${pantryReview.assumed.join(', ')}.` : ''}</Text>
            {recipe.ingredients.slice(0,8).map((ingredient,i)=><Text key={i} style={{color:'#312C39'}}>{[ingredient.amount,ingredient.unit,ingredient.name].filter(Boolean).join(' ')}</Text>)}
            {recipe.ingredients.length>8?<Text>Open the recipe for every ingredient.</Text>:null}
            <Button label={pantryReview?.missing.length ? 'Add missing to grocery list' : 'Grocery list'} variant="secondary" onPress={() => { if (!pantryReview) return; void addPantryGroceries(recipe.id, pantryReview).then(setNote).catch(() => setNote('Could not update the grocery list.')); }}/>
            <Button label="Make my version" variant="secondary" onPress={()=>{setRecipe(null);router.push(`/cookbook/create?source=${encodeURIComponent(recipe.id)}`);}}/>
            <Button label="Cook Together" variant="secondary" onPress={()=>{setRecipe(null);router.push(`/studio/host?recipe=${encodeURIComponent(recipe.id)}`);}}/>
            <Button label="Share my recreation" variant="secondary" onPress={()=>{setRecipe(null);router.push(`/challenges/feed?compose=video&recipe=${encodeURIComponent(recipe.id)}${current?'&replyTo='+encodeURIComponent(current.id):''}`);}}/>
            <Button label="Add to my week" variant="secondary" onPress={() => plan(recipe)} />
            <Button label="Start cooking" variant="secondary" onPress={() => { const id = recipe.id; const servings = recipe.servings; setRecipe(null); router.push(cookHref(id, undefined, servings)); }} />
          </View>
        ) : null}
      </Sheet>

      <Sheet visible={moreOpen&&Boolean(current)} onClose={()=>setMoreOpen(false)} title="Your recommendations"><Text style={{color:'#56525D',lineHeight:22}}>{trackedItem?.reason||'A cooking video shared with you'}. Ranking considers cooking interests, watch completion, saves, freshness, and varied kitchens. A skip is a weak signal.</Text><Button label="Show more like this" onPress={()=>perform('more',async()=>{if(trackedItem)await discoveryEvent(trackedItem,'more');setMoreOpen(false);setNote('Your next refresh will include more related inspiration.');})}/><Button label="Not interested" variant="secondary" onPress={()=>perform('hide',async()=>{if(!trackedItem)return;await discoveryEvent(trackedItem,'hide');setPosts(previous=>(previous||[]).filter(p=>p.id!==current?.id));setIndex(0);scroller.current?.scrollTo({y:0,animated:false});setMoreOpen(false);})}/>{!current?.durable?<Button label="Reply with a video" variant="secondary" onPress={()=>{if(!current)return;setMoreOpen(false);router.push(`/challenges/feed?compose=video&replyTo=${encodeURIComponent(current.id)}${current.recipeId?'&recipe='+encodeURIComponent(current.recipeId):''}`);}}/>:null}<Button label="Report this video" variant="secondary" onPress={()=>perform('report',async()=>{if(!current||needAccount('report'))return;if(current.durable)await durableReels.report(current.id);else await feedCall(`/feed/${current.id}/report`,{method:'POST',body:JSON.stringify({personId:you?.id})});setPosts(previous=>(previous||[]).filter(p=>p.id!==current.id));setIndex(0);scroller.current?.scrollTo({y:0,animated:false});setMoreOpen(false);setNote('Reported and hidden from your feed.');})}/><Button label="Preferences & reset recommendations" variant="secondary" onPress={()=>{setMoreOpen(false);router.push('/home?preferences=1');}}/></Sheet>
      <Sheet visible={commenting && Boolean(current)} onClose={() => setCommenting(false)} title={`${current?.comments.length || 0} comments`}>
        {current ? (
          <View style={{ gap: 12 }}>
            {current.comments.length ? threadComments(current.comments).map((item) => (
              <View key={item.id} style={{marginLeft:item.parentId?16:0,gap:4}}><Text style={{ color: '#2A1E2C', lineHeight: 21 }}><Text style={{ fontFamily: 'Figtree_700Bold' }}>{item.authorName} </Text>{item.text}</Text><Pressable accessibilityRole="button" accessibilityLabel={`Reply to ${item.authorName}`} onPress={()=>setReplyTarget({id:item.parentId||item.id,name:item.authorName})}><Text style={{color:'#594478',fontFamily:'Figtree_600SemiBold'}}>Reply</Text></Pressable></View>
            )) : <Text style={{ color: '#68716A' }}>No comments yet. Say what you think of the dish.</Text>}
            {replyTarget?<Pressable accessibilityRole="button" accessibilityLabel="Cancel reply" onPress={()=>setReplyTarget(null)}><Text>Replying to {replyTarget.name} · Cancel</Text></Pressable>:null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput accessibilityLabel="Add a comment" value={draft} onChangeText={setDraft} placeholder="Add a comment" placeholderTextColor="#68716A" onSubmitEditing={() => perform('comment:'+current.id,()=>comment(current))} style={styles.input} />
              <Pressable accessibilityRole="button" accessibilityLabel="Send comment" onPress={() => perform('comment:'+current.id,()=>comment(current))} style={styles.send}><Text style={{ color: INK, fontFamily: 'Figtree_700Bold' }}>Send</Text></Pressable>
            </View>
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 8 },
  centerTitle: { color: INK, fontFamily: 'Figtree_700Bold', fontSize: 24, marginTop: 8 },
  centerText: { color: DIM, fontFamily: 'Figtree_500Medium', fontSize: 15, textAlign: 'center', lineHeight: 22 },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  topBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  topTitle: { color: INK, fontFamily: 'Figtree_700Bold', fontSize: 18 },
  playMark: { position: 'absolute', top: '45%', alignSelf: 'center', width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  bottom: { position: 'absolute', left: 16, right: 88, bottom: 0, gap: 10 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(36,74,59,0.9)', borderWidth: 2, borderColor: INK, alignItems: 'center', justifyContent: 'center' },
  name: { color: INK, fontFamily: 'Figtree_700Bold', fontSize: 15 },
  follow: { borderWidth: 1, borderColor: INK, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5, backgroundColor: 'rgba(255,255,255,0.12)' },
  caption: { color: INK, fontFamily: 'Figtree_500Medium', fontSize: 15, lineHeight: 21, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 },
  cook: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FAF8F3', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10 },
  rails: { position: 'absolute', right: 10, gap: 18, alignItems: 'center' },
  rail: { alignItems: 'center', gap: 4, minWidth: 56 },
  railIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  railLabel: { color: INK, fontFamily: 'Figtree_700Bold', fontSize: 12 },
  toast: { position: 'absolute', alignSelf: 'center', backgroundColor: '#FAF8F3', borderRadius: 14, paddingHorizontal: 16, paddingVertical: 10, maxWidth: 360 },
  input: { flex: 1, height: 44, borderRadius: 14, paddingHorizontal: 14, backgroundColor: '#EDF2EA', color: '#2A1E2C', fontFamily: 'Figtree_500Medium' },
  send: { height: 44, paddingHorizontal: 16, borderRadius: 14, backgroundColor: '#594478', alignItems: 'center', justifyContent: 'center' },
});
