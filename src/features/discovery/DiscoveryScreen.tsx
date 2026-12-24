import { durableReels } from '@/lib/durableReels';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useWindowDimensions } from '@/kit/appWindow';
import { formatMinutes } from '@/lib/time';
import { amountLabel } from '../../../shared/quantity-display';
import { ActivityIndicator, FlatList, ScrollView, TextInput, Platform, Pressable, StyleSheet, Text, View, ViewToken } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { ResizeMode, Video } from 'expo-av';
import { discoverBrowseLabel, isPublicCookingReel } from '../../../shared/discover-places';
import { Rise } from '@/kit/Motion';
import { Photo } from '@/kit/Photo';
import { Icon, IconName } from '@/kit/Icon';
import { Sheet, SheetRow } from '@/kit/Sheet';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { blockedReason, type Life } from '@/lib/safety';
import { DishPhoto } from '@/features/menu/ui';
import { canDisplayRecipePhoto } from '../../../shared/dish-photo-fit';
import { writtenHomeMeals, writtenRecipeFor } from '@/lib/catalog';
import { chefApi } from '@/lib/chefApi';
import { Button } from '@/kit/Button';
import { useTheme } from '@/theme/ThemeProvider';
import { Recipe } from '@/lib/chefApi';
import { feedCall, Post, viewerQuery } from '@/lib/feed';
import { kitchen } from '@/lib/kitchen';
import { discoverClipPath, shareLink, videoSource } from '@/lib/media';
import { canUseAccount } from '@/lib/accountAccess';
import { studioApi, studioYou } from '@/lib/studio';
import { cardTime } from '@/lib/time';
import { mealExperience } from '../../../shared/recipe-quality';
import { cookHref } from '../../../shared/cook-flow';

import { DiscoveryItem as Item, DiscoveryMode, DISCOVERY_MODES, discoveryFeed, discoveryEvent, discoveryPreferences, setDiscoveryInterests, resetDiscovery } from '@/lib/discovery';
import { onChloeModeOpenChange } from '@/features/assistant/openAssistant';
import { useDiscoveryTracking } from './useDiscoveryTracking';
const white = '#FFF4E1';
const palette = ['#3E2C40', '#45343A', '#3E3430', '#33303F', '#44383C'];

function Action({ icon, label, selected, onPress }: {icon: IconName; label: string; selected?: boolean; onPress: () => void}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected}} onPress={onPress} style={s.action}><View style={[s.actionIcon, selected && {backgroundColor:'#234736'}]}><Icon name={icon} size={23} color={white} /></View><Text style={s.actionText}>{label}</Text></Pressable>;
}

// Follow a cook from wherever you meet them. Private cooks approve requests first, so the pill says
// Requested until they do. Signed-out visitors are sent to sign in and come back here.
function FollowPill({name,username,initial,large,onFollow}:{name:string;username:string;initial:string;large?:boolean;onFollow?:()=>void}){
  const router=useRouter();const [state,setState]=useState(initial);const [busy,setBusy]=useState(false);const [note,setNote]=useState('');
  useEffect(()=>setState(initial),[initial,username]);
  const on=state==='accepted'||state==='pending';
  async function toggle(){if(busy)return;setBusy(true);setNote('');try{const you=await studioYou();if(!you?.username||!await canUseAccount(you)){setNote('Following is unavailable in guest mode.');return;}const result=await studioApi.follow(you,name,!on,username);setState(result.status==='none'?'':result.status);if(result.status==='accepted'&&!on)onFollow?.();}catch(err){setNote(err instanceof Error?err.message:'Could not update that follow.');}finally{setBusy(false);}}
  return <View style={{gap:4}}><Pressable accessibilityRole="button" accessibilityState={{selected:on,busy}} accessibilityLabel={on?(state==='pending'?`Follow request sent to ${name}. Cancel request`:`Following ${name}. Unfollow`):`Follow ${name}`} onPress={toggle} style={({pressed})=>[s.follow,large&&s.followLarge,{backgroundColor:on?'rgba(255,255,255,.14)':white,borderColor:on?'rgba(255,255,255,.4)':white,opacity:pressed||busy?.8:1}]}><Text style={[s.followText,large&&{fontSize:15},{color:on?white:'#25382C'}]}>{state==='pending'?'Requested':on?'Following':'Follow'}</Text></Pressable>{note?<Text accessibilityLiveRegion="polite" style={{color:white,fontSize:12,maxWidth:180}}>{note}</Text>:null}</View>;
}

export function DiscoveryScreen({ format = 'mixed' }: { format?: 'mixed' | 'public-reels' } = {}) {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const params=useLocalSearchParams<{preferences?:string; start?: string}>();
  const { width, height: windowHeight } = useWindowDimensions();
  const reduced = useReduceMotion();
  const focused = useIsFocused();
  const wide = width >= 1024;
  const [frame, setFrame] = useState({width:0,height:0});
  const [items, setItems] = useState<Item[]>([]);
  const [recipeSheet, setRecipeSheet] = useState<{ item: Item; recipe?: Recipe; error?: string } | null>(null);
  const recipeRequest = useRef(0);
  const closeRecipe = () => { recipeRequest.current += 1; setRecipeSheet(null); };
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<string[]>([]);const [savedClips,setSavedClips]=useState<string[]>([]);
  const [muted, setMuted] = useState(true);
  const [chloeOpen, setChloeOpen] = useState(false);
  useEffect(() => onChloeModeOpenChange(setChloeOpen), []);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [caption, setCaption] = useState('');
  const [transcript, setTranscript] = useState<string[] | null>(null);
  useEffect(() => setCaption(''), [active]);
  const [paused, setPaused] = useState(false);
  const [manualPlay,setManualPlay]=useState(false);
  useEffect(()=>setManualPlay(false),[active]);
  const [hidden, setHidden] = useState(false);
  const [help, setHelp] = useState(false);
  const [postMenu, setPostMenu] = useState(false);
  const videoPositions = useRef(new Map<string, number>());
  const players = useRef(new Map<string, Video>());
  const similar = useRef(new Map<string, Recipe | null>());
  const [foodRules, setFoodRules] = useState<Life | null | undefined>(undefined);
  useFocusEffect(useCallback(() => {
    let active = true;
    kitchen.life().then(value => { if (active) setFoodRules(value); }).catch(() => undefined);
    return () => { active = false; };
  }, []));
  const [mode,setMode]=useState<DiscoveryMode>('foryou');
  const [settings,setSettings]=useState(false);const [interests,setInterests]=useState('');const [settingsBusy,setSettingsBusy]=useState(false);
  const seed=useRef(`${Date.now()}`);
  useEffect(()=>{if(params.preferences==='1')discoveryPreferences().then(profile=>{setInterests(profile.interests.join(', '));setSettings(true);}).catch(()=>setNote('Preferences could not load.'));},[params.preferences]);
  const trackStatus=useDiscoveryTracking(items[active],focused&&!hidden&&!help&&!postMenu&&!settings&&!recipeSheet&&!chloeOpen&&!transcript&&!paused&&(!items[active]?.post?.video||!reduced||manualPlay),Boolean(items[active]?.post?.video));
  const [note, setNote] = useState('');
  const blockedNames=useRef<string[]>([]);
  const cursor = useRef(''); const more = useRef(true); const pending = useRef(false); const generation = useRef(0);
  const list = useRef<FlatList<Item>>(null);
  const locks = useRef(new Set<string>());
  const availableHeight = frame.height || Math.max(240, windowHeight - 100);
  const stageWidth = frame.width || width;
  const current = useRef({active, height:availableHeight, length:items.length, help:help||postMenu||settings||chloeOpen||Boolean(recipeSheet||transcript)}); current.current={active,height:availableHeight,length:items.length,help:help||postMenu||settings||chloeOpen||Boolean(recipeSheet||transcript)};
  const viewability = useRef(({viewableItems}: {viewableItems: ViewToken[]}) => { const index=viewableItems.find(item=>item.isViewable)?.index; if(index!=null&&index!==current.current.active){setActive(index);setPaused(false);} }).current;

  const load = useCallback(async () => {
    const request=++generation.current; pending.current=true;setLoading(true);setLoadingMore(false);setError('');more.current=true;cursor.current='';
    try {
      const [first, savedIds, blocked, clips, pinned] = await Promise.all([
        discoveryFeed(mode, seed.current, '', format).catch(error => {
          if (!params.start || mode !== 'foryou') throw error;
          return { items: [], nextCursor: null };
        }),
        kitchen.saved(), kitchen.blocked(), kitchen.savedPosts(),
        params.start && mode === 'foryou'
          ? feedCall<{ post: Post }>(`/feed/${encodeURIComponent(params.start)}`).then(result => result.post).catch(()=>feedCall<{post:Post}>(`/reels/${encodeURIComponent(params.start!)}`).then(result=>result.post).catch(()=>null))
          : Promise.resolve(null),
      ]);
      if(request!==generation.current)return;
      setSavedClips(clips);
      blockedNames.current=blocked;cursor.current=first.nextCursor||'';more.current=Boolean(first.nextCursor);
      const ranked = first.items.filter(item => format === 'public-reels' ? isPublicCookingReel(item) : (item.post?.video || item.recipe?.image));
      const publicPin = pinned?.video && pinned.audience === 'public' && !pinned.isPrivate
        && !blocked.some(name => name.toLowerCase() === pinned.authorName.toLowerCase()) ? pinned : null;
      const featured = publicPin ? ranked.find(item => item.post?.id === publicPin.id)
        || { id: `post:${publicPin.id}`, kind: 'reel', post: publicPin, reason: 'Shared clip' } : null;
      if (params.start && mode === 'foryou' && !featured) setNote('That clip is unavailable.');
      const ordered = featured ? [featured, ...ranked.filter(item => item.id !== featured.id)] : ranked;
      setItems(ordered.filter(item=>!item.post||!blocked.some(name=>name.toLowerCase()===item.post?.authorName.toLowerCase())));setSaved(savedIds);setActive(0);setPaused(false);list.current?.scrollToOffset({offset:0,animated:false});
    } catch {if(request===generation.current)setError('Discovery could not load. Please try again.');}
    finally{if(request===generation.current){pending.current=false;setLoading(false);}}
  },[mode, params.start, format]);
  useEffect(() => { void load(); return () => { generation.current += 1; }; }, [load]);
  useFocusEffect(useCallback(()=>{let live=true;kitchen.saved().then(ids=>{if(live)setSaved(ids)}).catch(()=>{});return()=>{live=false;};},[]));
  useEffect(()=>{if(Platform.OS!=='web')return; const change=()=>setHidden(document.hidden);document.addEventListener('visibilitychange',change);return()=>document.removeEventListener('visibilitychange',change);},[]);
  useEffect(()=>{if(!note)return;const timer=setTimeout(()=>setNote(''),3500);return()=>clearTimeout(timer);},[note]);
  const move=(direction:number)=>{const value=current.current;const next=Math.max(0,Math.min(value.length-1,value.active+direction));list.current?.scrollToOffset({offset:next*value.height,animated:!reduced});setActive(next);setPaused(false);};
  useEffect(()=>{if(Platform.OS!=='web'||!focused)return;const onKey=(event:KeyboardEvent)=>{const target=event.target as HTMLElement;if(current.current.help||target?.closest('input,textarea,button,[contenteditable="true"]'))return;if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();move(event.key==='ArrowDown'?1:-1);}if(event.code==='Space'){event.preventDefault();if(reduced&&!manualPlay){setManualPlay(true);setPaused(false);}else setPaused(value=>!value);}};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);},[focused,reduced,manualPlay]);
  async function loadMore(){
    if(pending.current||!more.current)return;pending.current=true;setLoadingMore(true);const request=generation.current;
    try{const result=await discoveryFeed(mode,seed.current,cursor.current,format);if(request!==generation.current)return;cursor.current=result.nextCursor||'';more.current=Boolean(result.nextCursor);
      setItems(previous=>{const known=new Set(previous.map(item=>item.id));return [...previous,...result.items.filter(item=>(format==='public-reels'?isPublicCookingReel(item):(item.post?.video||item.recipe?.image))&&!known.has(item.id)&&(!item.post||!blockedNames.current.some(name=>name.toLowerCase()===item.post?.authorName.toLowerCase())))];});setError('');}
    catch{if(request===generation.current)setError('More recipes could not load. Tap to try again.');}
    finally{if(request===generation.current){pending.current=false;setLoadingMore(false);}}
  }
  async function save(recipe:Recipe){if(locks.current.has(recipe.id))return;locks.current.add(recipe.id);try{const stored=await kitchen.saved();const next=stored.includes(recipe.id)?stored.filter(id=>id!==recipe.id):[...stored,recipe.id];await kitchen.saveSaved(next);setSaved(next);if(next.includes(recipe.id))void discoveryEvent({id:`recipe:${recipe.id}`,kind:'recipe',recipe,reason:''},'save').catch(()=>{});setNote(next.includes(recipe.id)?'Saved in Recipes.':'Recipe removed from saved.');}catch{setNote('Could not save. Please try again.');}finally{locks.current.delete(recipe.id);}}
  async function share(item:Item){try{void discoveryEvent(item,'share').catch(()=>{});const message=await shareLink(item.recipe?.title||item.post?.recipeTitle||'Cooking on Cuisine',item.post?(item.post.video?discoverClipPath(item.post.id):`/challenges/feed?post=${item.post.id}`):`/home/recipe/${item.recipe?.id}`);if(message)setNote(message);}catch{setNote('Could not share. Please try again.');}}

  async function saveClip(item:Item){const post=item.post;if(!post||locks.current.has(post.id))return;locks.current.add(post.id);try{const current=await kitchen.savedPosts();const adding=!current.includes(post.id);const next=adding?[...current,post.id]:current.filter(id=>id!==post.id);await kitchen.saveSavedPosts(next);setSavedClips(next);if(adding)void discoveryEvent(item,'save').catch(()=>{});setNote(adding?'Clip saved.':'Clip removed from saved.');}catch{setNote('Could not save this post.');}finally{locks.current.delete(post.id);}}
  async function likeClip(item:Item){if(!item.post||locks.current.has(item.id))return;locks.current.add(item.id);try{const me=await studioYou();const response=await feedCall<{post:Post}>(`/feed/${item.post.id}/like`,{method:'POST',body:JSON.stringify({personId:me.id})});setItems(previous=>previous.map(i=>i.id===item.id?{...i,post:{...response.post,video:i.post?.video}}:i));if(response.post.liked)void discoveryEvent(item,'like').catch(()=>{});}catch(error){if((error as {status?:number}).status===401)setNote('Reactions are unavailable in guest mode.');else setNote('Could not update the like.');}finally{locks.current.delete(item.id);}}

  async function openRecipe(item: Item, match?: Recipe) {
    const recipeId = item.post?.recipeId || item.recipe?.id || match?.id;
    if (!recipeId) return;
    void discoveryEvent(match ? { id: `recipe:${match.id}`, kind: 'recipe', recipe: match, reason: '' } : item, 'recipe_open').catch(() => undefined);
    const request = ++recipeRequest.current;
    setRecipeSheet({ item });
    try {
      const revision = item.post?.recipeRevision || item.recipe?.revision || match?.revision;
      const { recipe } = await chefApi.recipe(recipeId, revision || undefined);
      if (request === recipeRequest.current) setRecipeSheet({ item, recipe });
    } catch {
      if (request === recipeRequest.current) setRecipeSheet({ item, error: 'This recipe is unavailable.' });
    }
  }

  function findSimilar(item: Item) {
    if (item.post?.recipeId || item.recipe || !item.post || foodRules === undefined) return null;
    if (!similar.current.has(item.id)) {
      const title = (item.post.recipeTitle || item.post.text.trim()).replace(/[.!?]$/, '');
      similar.current.set(item.id, title.length >= 4 && title.length <= 60 ? writtenRecipeFor(title) : null);
    }
    const match = similar.current.get(item.id);
    return match && !blockedReason(match, foodRules) ? match : null;
  }

  async function showLess() {
    const item = items[active];
    if (!item) return;
    try {
      await discoveryEvent(item, 'less');
      const remaining = items.filter(candidate => candidate.id !== item.id);
      const next = Math.max(0, Math.min(active, remaining.length - 1));
      setItems(remaining);
      setActive(next);
      setHelp(false);
      setNote('Showing fewer clips like this.');
      if (!remaining.length) void load();
      else list.current?.scrollToOffset({ offset: next * availableHeight, animated: false });
    } catch { setNote('Could not update your recommendations.'); }
  }

  return <View onLayout={event=>{const {width,height}=event.nativeEvent.layout;setFrame(previous=>previous.width===width&&previous.height===height?previous:{width,height});}} style={s.screen}>
    {/* Wide screens: a plain dark olive surround instead of a blurred copy of the photo. */}
    {wide?<View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:'#121C17'}]}/>:null}
    {loading?<View style={s.center}><ActivityIndicator color={white}/><Text style={s.dim}>Finding something delicious…</Text></View>:!items.length?<ScrollView contentContainerStyle={s.emptyCanvas} showsVerticalScrollIndicator={false}>
      <View style={s.emptyPanel}>
        <View style={s.emptyMedallion}><Icon name="play" size={24} color="#DDE8D9"/></View>
        <Text style={s.emptyKicker}>COOKING REELS</Text>
        <Text accessibilityRole="header" style={s.emptyTitle}>{error?'Let’s try that again':mode==='following'?'Find cooks to follow':mode==='live'?'Cook together':'Your next meal starts here'}</Text>
        <Text style={s.dim}>{error||(mode==='following'?'Follow cooks to see their public recipes and videos here.':mode==='live'?'No live or upcoming sessions right now. You can host one in Community.':'No creator clips are available right now. Explore the recipe collection in the meantime.')}</Text>
        <Pressable accessibilityRole="button" onPress={error?load:()=>router.push(mode==='live'?'/studio/host':mode==='following'?'/challenges/feed?lane=following&people=1':'/home/discover?places=1')} style={s.primary}><Text style={s.primaryText}>{error?'Try again':mode==='live'?'Host a cooking session':mode==='following'?'Find cooks':'Browse recipes'}</Text></Pressable>
      </View>
      {!error && mode==='foryou' && foodRules !== undefined ? <View style={s.emptyCollection}>
        <Text accessibilityRole="header" style={s.collectionTitle}>From the recipe collection</Text>
        <View style={{flexDirection:'row',flexWrap:'wrap',gap:10}}>
          {(['breakfast','lunch','dinner'] as const).map(meal=>writtenHomeMeals(meal).find(recipe=>recipe.ingredients?.length && recipe.steps?.length && recipe.quality?.status !== 'blocked' && canDisplayRecipePhoto(recipe) && !blockedReason(recipe,foodRules))).filter((recipe): recipe is Recipe=>Boolean(recipe)).filter((recipe,index,all)=>all.findIndex(item=>item.id===recipe.id)===index).map(recipe=><Pressable key={recipe.id} accessibilityRole="link" accessibilityLabel={`Open recipe: ${recipe.title}`} onPress={()=>router.push(`/home/recipe/${recipe.id}` as never)} style={[s.collectionCard,{flexBasis:wide?'30%':'46%',flexGrow:1}]}>
            <DishPhoto recipe={recipe} style={{width:'100%',height:wide?210:136,borderRadius:14,overflow:'hidden'}} />
            <Text style={s.collectionName}>{recipe.title}</Text>
            <Text style={s.collectionMeta}>{[recipe.cuisine,cardTime(recipe)].filter(Boolean).join(' · ')}</Text>
          </Pressable>)}
        </View>
      </View>:null}
    </ScrollView>:<FlatList
      key={`${Math.round(stageWidth)}:${Math.round(availableHeight)}`} ref={list} data={items} keyExtractor={item=>item.id} pagingEnabled snapToInterval={availableHeight} snapToAlignment="start" decelerationRate="fast" showsVerticalScrollIndicator={false} initialNumToRender={2} maxToRenderPerBatch={3} windowSize={3} onViewableItemsChanged={viewability} viewabilityConfig={{itemVisiblePercentThreshold:65}} getItemLayout={(_,index)=>({length:availableHeight,offset:availableHeight*index,index})} initialScrollIndex={Math.min(active,items.length-1)} onEndReached={loadMore} onEndReachedThreshold={1.5}
      renderItem={({item,index})=>{if(item.chef||item.session){const person=item.chef;const session=item.session;return <View style={[s.slide,{height:availableHeight,width:stageWidth}]}><View style={[s.stage,wide&&s.stageWide, {backgroundColor:'#25382C',justifyContent:'center',padding:32,gap:20}]}><Icon name={person?'user':'camera'} color={white} size={44}/><Text style={s.tag}>{person?'MEET A COOK':session?.status==='live'?'LIVE NOW':'COOK TOGETHER'}</Text><Text style={s.title}>{person?.name||session?.title}</Text>{person?.username?<FollowPill name={person.name} username={person.username} initial={item.following?'accepted':''} large/>:null}<Text style={s.description}>{person?.bio|| (person?`Explore @${person.username}’s kitchen`:`Hosted by ${session?.hostName}${session?.startsAt?' · '+new Date(session.startsAt).toLocaleString():''}`)}</Text><Text style={s.meta}>{item.reason}</Text><Pressable accessibilityRole="button" onPress={()=>router.push(person?`/studio/chef/${person.username}`:`/studio/${session?.code}`)} style={s.primary}><Text style={s.primaryText}>{person?'Visit kitchen':session?.status==='live'?'Join cooking room':'View scheduled session'}</Text></Pressable></View></View>;}const recipe=item.recipe;const post=item.post;const title=post?.recipeTitle||recipe?.title||post?.text.split(/[.!?\n]/)[0]?.slice(0,85)||'Cooking clip';const image=post?.video?.cover||post?.photos?.[0]||recipe?.image;const match=findSimilar(item);const isActive=index===active;const near=Math.abs(index-active)<=1;return <View accessibilityLabel={`Discovery item ${index+1}: ${title}`} style={[s.slide,{height:availableHeight,width:stageWidth}]}>
        <View style={[s.stage,wide&&s.stageWide, {backgroundColor:palette[index%palette.length]}]}>
          {image?<Photo uri={image} width={stageWidth} style={StyleSheet.absoluteFill} resizeMode="cover"/>:!post?.video&&availableHeight>=540?<View style={[s.editorial,{top:Math.max(194,availableHeight*.27)}]}>{recipe?.ingredients.slice(0,availableHeight<650?2:3).map((ingredient,i)=><Text numberOfLines={1} key={`${i}:${ingredient.name}`} style={[s.ingredient,{opacity:1-i*.12}]}>{ingredient.name}</Text>)}<View style={s.editorialLine}/></View>:null}
          {post?.video&&near?<Pressable accessibilityRole="button" accessibilityLabel={paused?'Play cooking clip':'Pause cooking clip'} onPress={()=>{if(reduced&&!manualPlay){setManualPlay(true);setPaused(false);}else setPaused(value=>!value);}} style={StyleSheet.absoluteFill}><Video ref={node => { if (node) players.current.set(item.id, node); else players.current.delete(item.id); }}
          onLoad={() => {
            const position = videoPositions.current.get(item.id);
            if (position) void players.current.get(item.id)?.setPositionAsync(position).catch(() => undefined);
          }} source={{uri:videoSource(post.video.url)}} style={StyleSheet.absoluteFill} resizeMode={ResizeMode.COVER} shouldPlay={isActive&&focused&&!hidden&&!help&&!postMenu&&!settings&&!recipeSheet&&!chloeOpen&&!transcript&&!paused&&(!reduced||manualPlay)} isMuted={muted} isLooping onPlaybackStatusUpdate={isActive ? status => {
            if (status.isLoaded && (status.positionMillis > 0 || status.didJustFinish)) videoPositions.current.set(item.id, status.didJustFinish ? 0 : status.positionMillis);
            trackStatus(status);
            if (status.isLoaded && captionsOn && !post.video?.captionsBurnedIn) {
              const seconds = status.positionMillis / 1000;
              setCaption(post.video?.captions?.find(cue => seconds >= cue.start && seconds < cue.end)?.text || '');
            }
          } : undefined} onError={()=>{if(isActive){setPaused(true);setNote('This clip could not play. You can open its post.');}}}/>{(paused||(reduced&&!manualPlay))&&isActive?<View style={s.play}><Icon name="play" size={32} color={white}/></View>:null}</Pressable>:null}
          <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,.24)','transparent','rgba(0,0,0,.22)','rgba(0,0,0,.90)']} locations={[0,.3,.52,1]} style={StyleSheet.absoluteFill}/>
          {post?.video && isActive ? <View pointerEvents="box-none" style={s.slideTop}>
            {post.video.captions?.length ? <Pressable accessibilityRole="button"
              accessibilityLabel={post.video.captionsBurnedIn ? 'Read captions' : captionsOn ? 'Hide captions' : 'Show captions'}
              accessibilityState={{ selected: captionsOn && !post.video.captionsBurnedIn }}
              onPress={() => {
                if (post.video?.captionsBurnedIn) setTranscript(post.video.captions?.map(cue => cue.text) || []);
                else setCaptionsOn(value => !value);
              }} style={s.circle}><Text style={s.feedTabText}>CC</Text></Pressable> : null}
            <Pressable accessibilityRole="button" accessibilityLabel={muted ? 'Turn sound on' : 'Mute clip'}
              onPress={() => setMuted(value => !value)} style={s.circle}><Icon name={muted ? 'muted' : 'sound'} color={white} /></Pressable>
          </View> : null}
          <View style={[s.caption,availableHeight<540&&{bottom:18,gap:7}]} pointerEvents="box-none"><View style={s.byline}><View style={s.avatar}><Icon name={post?'user':'hat'} size={16} color={white}/></View><Pressable style={{flexShrink:1}} disabled={!post?.username} accessibilityRole={post?'button':undefined} accessibilityLabel={post?`Open ${post.authorName} profile`:undefined} onPress={()=>post?.username&&router.push(`/studio/chef/${post.username}`)}><Text numberOfLines={1} style={s.bylineText}>{post?`@${post.username}`:recipe?.source==='community'?(recipe.ownerName||recipe.author||'Community kitchen'):'The Cuisine kitchen'}</Text></Pressable>{post?.username?<FollowPill name={post.authorName} username={post.username} initial={item.following?'accepted':''} onFollow={() => { void discoveryEvent(item, 'follow').catch(() => undefined); }} />:null}</View>
            <Text style={[s.title,stageWidth<430&&{fontSize:32,lineHeight:36},title.length>34&&{fontSize:stageWidth<430?26:32,lineHeight:stageWidth<430?31:37,letterSpacing:-0.6}]}>{title}</Text>
            {recipe?.imageSource === 'generated' && !post?.video ? <Text style={s.meta}>AI-generated image, not a photograph of this dish.</Text> : null}
            {isActive && captionsOn && caption && !post?.video?.captionsBurnedIn ? <Text style={s.spokenCaption}>{caption}</Text> : null}
            <Text numberOfLines={2} style={s.meta}>{recipe?[mealExperience(recipe).label,recipe.cuisine,cardTime(recipe),recipe.difficulty].filter(Boolean).join('  ·  '):post?.text}</Text>
            {recipe?.description&&availableHeight>=650?<Text numberOfLines={2} style={s.description}>{recipe.description}</Text>:null}
            {post?.recipeId || recipe ? <Pressable accessibilityRole="button" accessibilityLabel={`View recipe for ${title}`} onPress={() => void openRecipe(item)} style={s.primary}>
              <Icon name="book" color="#26221B" size={17}/><Text style={s.primaryText}>View recipe</Text>
            </Pressable> : match ? <Pressable accessibilityRole="button" onPress={() => void openRecipe(item, match)} style={s.primary}>
              <Text style={s.primaryText}>Similar recipe</Text>
            </Pressable> : null}
          </View>
          <View style={s.actions}>
            {post&&!post.durable ? <Action icon="heart" label={post.liked ? 'Liked' : 'Like'} selected={post.liked} onPress={() => void likeClip(item)} /> : null}
            {post ? <Action icon="bookmark" label={savedClips.includes(post.id) ? 'Saved' : 'Save clip'} selected={savedClips.includes(post.id)} onPress={() => void saveClip(item)} /> : null}
            <Action icon="share" label="Share" onPress={() => void share(item)} />
            <Action icon="more" label="More" onPress={() => setHelp(true)} />
          </View>
        </View>
      </View>;}}/>}
    <View style={[s.top, { paddingTop: Math.max(8, insets.top), height: 58 + Math.max(8, insets.top) }]}>
      <Rise>
        <Pressable accessibilityRole="button" accessibilityLabel="Browse cuisines and recipes"
          onPress={() => router.push('/home/discover?places=1')}
          style={[s.circle, { width: 'auto', paddingHorizontal: width < 390 ? 8 : 14 }]}>
          <Text style={s.feedTabText}>{discoverBrowseLabel(width)}</Text>
        </Pressable>
      </Rise>
      <View accessibilityRole="tablist" style={s.feedTabs}>
        {DISCOVERY_MODES.filter(choice => choice.id === 'foryou' || choice.id === 'following').map(choice =>
          <Pressable key={choice.id} accessibilityRole="tab" accessibilityState={{ selected: mode === choice.id }}
            onPress={() => { if (mode !== choice.id) { seed.current = String(Date.now()); setMode(choice.id); } }}
            style={[s.feedTab, mode === choice.id && s.feedTabActive]}>
            <Text style={[s.feedTabText, mode === choice.id && s.feedTabTextActive]}>{choice.label}</Text>
          </Pressable>
        )}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Create a post" onPress={() => setPostMenu(true)} style={s.postButton}>
        <Text style={s.primaryText}>+ Post</Text>
      </Pressable>
    </View>
    <Sheet visible={postMenu} onClose={() => setPostMenu(false)} title="Create a post" tone="warm">
      <SheetRow icon="play" label="Post a Reel" onPress={() => { setPostMenu(false); router.push({ pathname: '/challenges/feed', params: { compose: 'video', intent: String(Date.now()) } }); }} />
      <SheetRow icon="camera" label="Post a Photo" onPress={() => { setPostMenu(false); router.push({ pathname: '/challenges/feed', params: { compose: 'photo', intent: String(Date.now()) } }); }} />
      <SheetRow icon="book" label="Share a Recipe" onPress={() => { setPostMenu(false); router.push({ pathname: '/challenges/feed', params: { compose: 'recipe', intent: String(Date.now()) } }); }} />
    </Sheet>
    <Sheet visible={transcript !== null} onClose={() => setTranscript(null)} title="Captions">
      {transcript?.map((line, index) => <Text key={index} style={{ color: colors.text, lineHeight: 23 }}>{line}</Text>)}
    </Sheet>
    <Sheet visible={recipeSheet !== null} onClose={closeRecipe} tone="warm" title={recipeSheet?.recipe?.title || 'Recipe'}>
      {recipeSheet?.error ? <Text style={{ color: colors.error }}>{recipeSheet.error}</Text> : recipeSheet?.recipe ? <>
        <Text style={{ color: '#58483D' }}>{[recipeSheet.recipe.author || recipeSheet.recipe.ownerName || (recipeSheet.item.post?.recipeId ? `@${recipeSheet.item.post.username}` : 'Cuisine Kitchen'), formatMinutes(recipeSheet.recipe.minutes), recipeSheet.recipe.servings ? `Serves ${recipeSheet.recipe.servings}` : ''].filter(Boolean).join(' · ')}</Text>
        <Text accessibilityRole="header" style={{ color: '#302218', fontSize: 17, fontFamily: 'Figtree_700Bold', marginTop: 10 }}>Ingredients</Text>
        {recipeSheet.recipe.ingredients.map((item, index) => <Text key={`${item.name}:${index}`} style={{ color: '#302218', lineHeight: 24 }}>{item.name} · {amountLabel(item.amount, item.unit, item.name)}</Text>)}
        <View style={{ gap: 8, marginTop: 12 }}>
          <Button label="Open recipe" onPress={() => {
            const recipe = recipeSheet.recipe;
            if (!recipe) return;
            closeRecipe();
            const servings = recipe.servings ? `?servings=${recipe.servings}` : '';
            router.push(`/home/recipe/${encodeURIComponent(recipe.id)}${servings}` as never);
          }} />
          <Button label="Start cooking" onPress={() => {
            const recipe = recipeSheet.recipe;
            if (!recipe) return;
            closeRecipe();
            router.push(cookHref(recipe.id, undefined, recipe.servings, recipe.revision) as never);
          }} />
          <Button label="Cook with Chloe" variant="secondary" onPress={() => {
            const recipe = recipeSheet.recipe;
            if (!recipe) return;
            closeRecipe();
            const href = cookHref(recipe.id, undefined, recipe.servings, recipe.revision);
            router.push(`${href}${href.includes('?') ? '&' : '?'}chloe=1` as never);
          }} />
          <Button label={saved.includes(recipeSheet.recipe.id) ? 'Remove saved recipe' : 'Save recipe'} variant="secondary"
            onPress={() => { if (recipeSheet.recipe) void save(recipeSheet.recipe); }} />
        </View>
      </> : <ActivityIndicator accessibilityLabel="Loading recipe" color={colors.accent} />}
    </Sheet>
    {wide&&items.length>0?<View style={s.navigation}><Pressable accessibilityRole="button" accessibilityLabel="Previous recipe" disabled={active===0} onPress={()=>move(-1)} style={[s.circle,{opacity:active===0?.35:1}]}><Icon name="arrowUp" color={white}/></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Next recipe" disabled={active===items.length-1&&!more.current} onPress={()=>{if(active<items.length-1)move(1);else loadMore();}} style={s.circle}><Icon name="arrowDown" color={white}/></Pressable><Text style={s.keyHint}>SCROLL TO{ '\n' }DISCOVER</Text></View>:null}
    {loadingMore?<View pointerEvents="none" style={s.loadingMore}><ActivityIndicator color={white}/></View>:null}
    {!loading&&items.length&&error?<Pressable accessibilityRole="button" onPress={loadMore} style={s.toast}><Text style={s.toastText}>{error}</Text></Pressable>:note?<View accessibilityLiveRegion="polite" pointerEvents="none" style={s.toast}><Text style={s.toastText}>{note}</Text></View>:null}
    <Sheet visible={help} onClose={() => setHelp(false)} title="About this clip" tone="warm">
      <Text style={{ color: '#58483D', lineHeight: 22 }}>{items[active]?.reason}</Text>
      {!items[active]?.recipe?.ingredients?.length ? <Text style={{ color: '#58483D' }}>Ingredients are unknown for this clip.</Text> : null}
      <SheetRow icon="cal" label="Browse occasions" onPress={() => { setHelp(false); router.push('/home/occasions'); }} />
      <SheetRow icon="explore" label="All destinations" onPress={() => { setHelp(false); router.push('/menu'); }} />
      <SheetRow icon="more" label="Show less like this" onPress={() => void showLess()} />
      {items[active]?.post?.durable?<SheetRow icon="more" label="Report this cooking reel" onPress={async()=>{const post=items[active]?.post;if(!post)return;try{await durableReels.report(post.id);setHelp(false);setItems(previous=>previous.filter(item=>item.post?.id!==post.id));setActive(0);setNote('Reported and hidden from your feed.');}catch{setNote('Sign in or try reporting again.');}}}/>:null}
      <SheetRow icon="filter" label="Discovery preferences" onPress={async () => {
        try { setInterests((await discoveryPreferences()).interests.join(', ')); setHelp(false); setSettings(true); }
        catch { setNote('Preferences could not load. Try again.'); }
      }} />
    </Sheet>
    <Sheet visible={settings} onClose={()=>setSettings(false)} title="Shape your discovery"><Text style={{color:'#546258',lineHeight:22}}>Choose any cuisines, ingredients, regions, or traditions. Leave this blank to explore broadly. Your choices add variety without limiting the catalog. We do not infer interests from your name or background.</Text><TextInput accessibilityLabel="Discovery interests" placeholder="Any cuisines or ingredients, separated by commas" value={interests} onChangeText={setInterests} multiline style={{borderWidth:1,borderColor:'#CBD4C9',padding:14,borderRadius:12,minHeight:80}}/><Pressable disabled={settingsBusy} accessibilityRole="button" style={s.primary} onPress={async()=>{setSettingsBusy(true);try{await setDiscoveryInterests(interests.split(',').map(i=>i.trim()).filter(Boolean));setSettings(false);seed.current=String(Date.now());await load();}catch{setNote('Preferences could not be saved.');}finally{setSettingsBusy(false);}}}><Text style={s.primaryText}>Save preferences & refresh</Text></Pressable><Pressable disabled={settingsBusy} accessibilityRole="button" style={s.primary} onPress={async()=>{setSettingsBusy(true);try{await resetDiscovery();setInterests('');setSettings(false);seed.current=String(Date.now());await load();setNote('Recommendation history and interests reset. Saved recipes are preserved.');}catch{setNote('Could not reset recommendations.');}finally{setSettingsBusy(false);}}}><Text style={s.primaryText}>Reset my recommendations</Text></Pressable><Pressable accessibilityRole="button" style={s.primary} onPress={()=>{setSettings(false);router.push('/home/notifications');}}><Text style={s.primaryText}>Notifications</Text></Pressable><Pressable accessibilityRole="button" style={s.primary} onPress={()=>{setSettings(false);router.push('/profile/discovery');}}><Text style={s.primaryText}>Your discovery activity</Text></Pressable><Text style={{color:'#546258',fontSize:12}}>Signed-in recommendations stay with your cooking account. Guest preferences stay with your kitchen and sync to your account when one is connected. Saves, recipe opens, and cooking actions carry more weight than a single skip.</Text></Sheet>
  </View>;
}
const s=StyleSheet.create({
  emptyCanvas: { flexGrow:1, justifyContent:'flex-start', paddingTop:86, paddingBottom:32, paddingHorizontal:14, gap:18 },
  emptyPanel: { width:'100%',maxWidth:920,alignSelf:'center',alignItems:'flex-start',paddingVertical:18,paddingHorizontal:18,gap:8,borderRadius:24,backgroundColor:'#203b2d' },
  emptyMedallion: { width:44,height:44,borderRadius:22,backgroundColor:'#314537',alignItems:'center',justifyContent:'center' },
  emptyKicker: { color:'#DDE8D9',fontFamily:'Figtree_600SemiBold',fontSize:10,letterSpacing:1.6 },
  emptyCollection: { width:'100%',maxWidth:920,alignSelf:'center',gap:14 },
  collectionTitle: { color:white,fontFamily:'Figtree_700Bold',fontSize:22,lineHeight:28 },
  collectionCard: { flex:1,minWidth:0,padding:10,borderRadius:20,backgroundColor:'#263C31',gap:8,borderWidth:1,borderColor:'#43574B' },
  collectionName: { color:white,fontFamily:'Figtree_700Bold',fontSize:18,lineHeight:23 },
  collectionMeta: { color:'#D4E0D2',fontSize:13,lineHeight:18 },
  postButton: { backgroundColor: '#FFF4E1', borderRadius: 22, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' },
  spokenCaption: { alignSelf: 'center', backgroundColor: '#171713', color: white, padding: 7, fontSize: 15, textAlign: 'center' },
  screen:{flex:1,backgroundColor:'#121C17',overflow:'hidden'},slide:{alignItems:'center',justifyContent:'center'},stage:{width:'100%',height:'100%',overflow:'hidden'},stageWide:{maxWidth:560,shadowColor:'#000',shadowOpacity:.5,shadowRadius:48,shadowOffset:{width:0,height:0}},center:{flex:1,justifyContent:'center',alignItems:'center',gap:16,padding:28},dim:{color:'#D4E0D2',fontSize:15,textAlign:'left'},emptyTitle:{color:white,fontFamily:'Fraunces_600SemiBold',fontSize:39,lineHeight:44,textAlign:'left'},
  top:{position:'absolute',top:0,left:0,right:0,height:66,paddingHorizontal:10,paddingTop:8,paddingBottom:8,flexDirection:'row',alignItems:'center',justifyContent:'space-between',backgroundColor:'rgba(13,36,31,.76)'},topName:{flexDirection:'row',alignItems:'center',gap:10},brand:{color:white,fontFamily:'Fraunces_600SemiBold',fontSize:27},liveDot:{width:6,height:6,borderRadius:3,backgroundColor:'#C6D9B9'},topActions:{flexDirection:'row',gap:8},circle:{width:42,height:42,borderRadius:24,backgroundColor:'rgba(255,255,255,.12)',justifyContent:'center',alignItems:'center'},
  feedTabs: { flexDirection: 'row', alignItems: 'center', borderRadius: 28, padding: 2, backgroundColor: 'rgba(13,36,31,.82)', borderWidth: 1, borderColor: 'rgba(145,170,150,.45)' },
  feedTab: { minHeight: 44, paddingHorizontal: 11, borderRadius: 22, justifyContent: 'center' },
  feedTabActive: { backgroundColor: '#E7ECE4' },
  feedTabText: { color: white, fontFamily: 'Figtree_600SemiBold', fontSize: 13 },
  feedTabTextActive: { color: '#121C17' },
  slideTop:{position:'absolute',top:74,left:24,right:20,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},tag:{color:white,fontFamily:'Figtree_600SemiBold',fontSize:10,letterSpacing:1.6,borderWidth:1,borderColor:'rgba(255,255,255,.3)',borderRadius:6,paddingHorizontal:10,paddingVertical:7,backgroundColor:'rgba(0,0,0,.12)'},
  editorial:{position:'absolute',top:'23%',left:28,right:28,gap:8},editorialLabel:{color:'#BDCAB8',fontFamily:'Figtree_600SemiBold',fontSize:10,letterSpacing:2.5,marginBottom:10},ingredient:{color:'#E9ECDD',fontFamily:'Fraunces_600SemiBold',fontSize:34,lineHeight:41},editorialLine:{width:44,height:1,backgroundColor:'#A6B59F',marginTop:8},editorialNote:{color:'#BCC6B6',fontFamily:'Figtree_400Regular',fontSize:13,marginTop:6},
  caption:{position:'absolute',bottom:24,left:18,right:76,gap:8},byline:{flexDirection:'row',alignItems:'center',gap:8},follow:{minHeight:30,borderRadius:15,borderWidth:1,paddingHorizontal:12,justifyContent:'center'},followLarge:{alignSelf:'flex-start',minHeight:44,borderRadius:22,paddingHorizontal:22},followText:{fontFamily:'Figtree_700Bold',fontSize:12},avatar:{width:28,height:28,borderRadius:16,borderWidth:1,borderColor:'rgba(255,255,255,.3)',alignItems:'center',justifyContent:'center'},bylineText:{color:white,fontFamily:'Figtree_600SemiBold',fontSize:12},title:{color:white,fontFamily:'Figtree_700Bold',fontSize:40,lineHeight:45,letterSpacing:-1.1},meta:{color:'#D2DBD4',fontFamily:'Figtree_500Medium',fontSize:12,lineHeight:18},description:{color:'#C5CEC8',fontFamily:'Figtree_400Regular',fontSize:13,lineHeight:19},primary:{backgroundColor:'#F5F3E9',borderRadius:12,paddingHorizontal:16,paddingVertical:15,minHeight:48,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8,marginTop:4},primaryText:{color:'#25382C',fontFamily:'Figtree_700Bold',fontSize:13},
  actions:{position:'absolute',right:10,bottom:24,gap:12},action:{alignItems:'center',gap:5,minWidth:52},actionIcon:{width:44,height:44,borderRadius:24,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(0,0,0,.65)'},actionText:{color:white,fontFamily:'Figtree_500Medium',fontSize:10},navigation:{position:'absolute',right:34,top:'42%',gap:12,alignItems:'center'},keyHint:{fontSize:9,lineHeight:15,color:'#819489',textAlign:'center',letterSpacing:1,marginTop:6},loadingMore:{position:'absolute',bottom:10,left:12},toast:{position:'absolute',top:84,alignSelf:'center',maxWidth:'90%',padding:14,borderRadius:12,backgroundColor:'#EFF2E7'},toastText:{color:'#25382C',fontFamily:'Figtree_500Medium',fontSize:13},play:{position:'absolute',top:'43%',alignSelf:'center',padding:18,borderRadius:40,backgroundColor:'rgba(0,0,0,.3)'},
});
