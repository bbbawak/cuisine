import React,{useEffect,useRef,useState} from 'react';
import {Pressable,Text,TextInput,View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {ResizeMode,Video} from 'expo-av';
import {useTheme} from '@/theme/ThemeProvider';
import {Button} from '@/kit/Button';
import {RecipeLookup} from '@/features/search/RecipeLookup';
import {chefApi} from '@/lib/chefApi';
import {chooseVideo} from '@/lib/media';
import {durableReels,privateReelPreview,releaseReelPreview,ReelPreview} from '@/lib/durableReels';

type Linked={id:string;title:string;revision?:string};
type Draft={caption:string;recipe:Linked|null;meal:string;cuisine:string;minutes:string;clipId:string;rights:boolean;publicConsent:boolean;publication?:{id:string;status:string}|null};
const empty:Draft={caption:'',recipe:null,meal:'',cuisine:'',minutes:'',clipId:'',rights:false,publicConsent:false,publication:null};

export function DurableReelComposer({personId,initialRecipe,onSubmitted}:{personId:string;initialRecipe?:string;onSubmitted?:()=>void}){
 const {colors}=useTheme();
 const [draft,setDraft]=useState<Draft>(empty);
 const [loaded,setLoaded]=useState(false);
 const [query,setQuery]=useState('');
 const [linking,setLinking]=useState(false);
 const [preview,setPreview]=useState<ReelPreview|null>(null);
 const previewRef=useRef<ReelPreview|null>(null),alive=useRef(true),lock=useRef(false);
 const [busy,setBusy]=useState(false),[note,setNote]=useState(''),[step,setStep]=useState('');
 const key='cuisine.durable.reel.draft:'+personId;
 const set=(patch:Partial<Draft>)=>setDraft(prev=>({...prev,...patch}));
 const replace=(next:ReelPreview|null)=>{releaseReelPreview(previewRef.current);previewRef.current=next;setPreview(next);};
 useEffect(()=>{
  alive.current=true;let active=true;setLoaded(false);replace(null);
  AsyncStorage.getItem(key).then(async raw=>{
   if(!active)return;
   const parsed=raw?JSON.parse(raw):null;
   if(parsed&&typeof parsed.caption==='string'&&typeof parsed.clipId==='string'){
    setDraft({...empty,...parsed});return;
   }
   if(initialRecipe){
    try{const {recipe}=await chefApi.recipe(initialRecipe);if(active)setDraft({...empty,recipe:{id:recipe.id,title:recipe.title,revision:recipe.revision}});}
    catch{if(active)setNote('That recipe is unavailable for sharing.');}
   }else setDraft(empty);
  }).catch(()=>{if(active)setNote('Your draft could not be restored.');}).finally(()=>{if(active)setLoaded(true);});
  return()=>{active=false;alive.current=false;releaseReelPreview(previewRef.current);previewRef.current=null;};
 },[key,initialRecipe]);
 useEffect(()=>{if(loaded)void AsyncStorage.setItem(key,JSON.stringify(draft)).catch(()=>{});},[draft,key,loaded]);
 const run=async(action:()=>Promise<void>)=>{
  if(lock.current)return;lock.current=true;setBusy(true);setNote('');
  try{await action();}catch(e){if(alive.current)setNote(e instanceof Error?e.message:'Try again in a moment.');}
  finally{lock.current=false;if(alive.current){setBusy(false);setStep('');}}
 };
 const review=async(id:string)=>{
  await durableReels.waitReady(id,{onProgress:msg=>{if(alive.current)setStep(msg);}});
  const next=await privateReelPreview(id);
  if(!alive.current){releaseReelPreview(next);return;}
  replace(next);setNote('Your private processed preview is ready.');
 };
 const choose=(record:boolean)=>run(async()=>{
  const file=await chooseVideo(record);
  if(!file)return;
  if('error' in file)throw Error(file.error);
  if(!alive.current)return;
  replace(null);set({clipId:'',rights:false,publicConsent:false,publication:null});
  const id=await durableReels.upload(file,{onProgress:msg=>{if(alive.current)setStep(msg);},onReserved:async clipId=>{
   const next={...draft,clipId,rights:false,publicConsent:false,publication:null};await AsyncStorage.setItem(key,JSON.stringify(next));if(alive.current)setDraft(next);
  }});
  if(alive.current)await review(id);
 });
 const resume=()=>run(async()=>{
  if(!draft.clipId)return;
  const status=await durableReels.status(draft.clipId);
  if(['reserved','expired','canceled','failed'].includes(status))throw Error('Select your video again to restart this private upload.');
  await review(draft.clipId);
 });
 const publish=()=>run(async()=>{
   if(!preview||!draft.clipId||!draft.rights||!draft.publicConsent)throw Error('Preview the video, confirm your rights and choose public sharing first.');
   if(!draft.recipe&&(!draft.meal||!draft.cuisine.trim()||!(Number(draft.minutes)>0)))throw Error('Choose the meal, cuisine and cooking time.');
   const meta={text:draft.caption,recipeId:draft.recipe?.id||'',recipeRevision:draft.recipe?.revision||'',meal:draft.meal,cuisine:draft.cuisine.trim(),minutes:Number(draft.minutes)||0};
   const publication=await durableReels.publish(draft.clipId,meta,draft.rights,draft.publicConsent);
   const next={...draft,publication};await AsyncStorage.setItem(key,JSON.stringify(next));if(alive.current){setDraft(next);setNote(publication.status==='pending'?'Submitted for moderation. It is not public yet.':'Your submission status was saved.');onSubmitted?.();}
 });
 const withdraw=()=>run(async()=>{
  if(!draft.publication)return;
  await durableReels.withdraw(draft.publication.id);const next={...draft,publication:{...draft.publication,status:'withdrawn'}};
  await AsyncStorage.setItem(key,JSON.stringify(next));if(alive.current){setDraft(next);setNote('Sharing withdrawn.');onSubmitted?.();}
 });
 const input={borderRadius:14,padding:13,color:colors.text,backgroundColor:colors.surface,minHeight:48};
 const label={color:colors.text,fontSize:15,fontFamily:'Inter_600SemiBold'} as const;
 const secondary={color:colors.textMuted,lineHeight:21};
 if(!loaded)return <Text style={secondary}>Restoring your private reel draft…</Text>;
 return <View style={{backgroundColor:colors.surface,borderRadius:24,padding:18,gap:14}}>
  <Text accessibilityRole="header" style={{fontFamily:'Inter_700Bold',fontSize:25,color:colors.text}}>Create a cooking reel</Text>
  <Text style={secondary}>Record or choose an MP4, MOV, or WebM clip up to 6 MB. It stays private while Chloe prepares it and until you submit it for public review.</Text>
  {draft.publication?<View style={{gap:10,padding:15,borderRadius:16,backgroundColor:colors.surfaceSoft}}>
    <Text style={label}>{draft.publication.status==='withdrawn'?'Sharing withdrawn':draft.publication.status==='pending'?'Awaiting moderation':draft.publication.status==='approved'?'Approved':'Not approved'}</Text>
    <Text style={secondary}>Only approved, still-consented videos are visible to other people.</Text>
    {draft.publication.status!=='withdrawn'?<Button label="Check review status" variant="secondary" disabled={busy} onPress={()=>run(async()=>{if(!draft.publication)return;const publication=await durableReels.publicationStatus(draft.publication.id);set({publication});})}/>:null}
    {draft.publication.status!=='withdrawn'?<Button label="Withdraw sharing" variant="secondary" disabled={busy} onPress={withdraw}/>:null}
    <Button label="Start another reel" disabled={busy} variant="secondary" onPress={()=>{replace(null);setDraft(empty);setNote('');}}/>
  </View>:<>
   <View style={{flexDirection:'row',gap:10,flexWrap:'wrap'}}>
     <Button label="Record video" disabled={busy} onPress={()=>choose(true)}/>
     <Button label="Choose video" disabled={busy} variant="secondary" onPress={()=>choose(false)}/>
   </View>
   {draft.clipId&&!preview?<Button label="Resume private video" disabled={busy} variant="secondary" onPress={resume}/>:null}
   {preview?<Video source={{uri:preview.uri,headers:preview.headers}} useNativeControls resizeMode={ResizeMode.CONTAIN} style={{height:260,width:'100%',backgroundColor:'#000',borderRadius:16}}/>:null}
   {step?<Text accessibilityLiveRegion="polite" style={secondary}>{step}</Text>:null}
   <Text style={label}>Caption</Text>
   <TextInput style={input} value={draft.caption} onChangeText={caption=>set({caption})} placeholder="Tell us what you cooked" placeholderTextColor={colors.textMuted} editable={!busy} maxLength={500} multiline/>
   {draft.recipe?<View style={{gap:5}}><Text style={label}>Linked recipe: {draft.recipe.title}</Text><Button variant="secondary" label="Change linked recipe" disabled={busy} onPress={()=>{set({recipe:null});setLinking(true);}}/></View>:
    <>{linking?<><TextInput style={input} value={query} onChangeText={setQuery} placeholder="Search published recipes" placeholderTextColor={colors.textMuted}/><RecipeLookup query={query} onQuery={setQuery} onPick={item=>run(async()=>{const {recipe}=await chefApi.recipe(item.id);if(!alive.current)return;set({recipe:{id:recipe.id,title:recipe.title,revision:recipe.revision}});setLinking(false);})} actionLabel="Link recipe" label="Published recipes" offerCreate={false}/></>:<Button label="Link a recipe (optional)" variant="secondary" onPress={()=>setLinking(true)} disabled={busy}/>}</>}
   {draft.recipe?<Text style={secondary}>Chloe will use the linked recipe's verified meal, cuisine and cooking time.</Text>:<>
    <Text style={label}>Meal</Text><View style={{flexDirection:'row',gap:8,flexWrap:'wrap'}}>{['breakfast','lunch','dinner'].map(meal=><Pressable accessibilityRole="radio" accessibilityState={{selected:draft.meal===meal}} aria-checked={draft.meal===meal} disabled={busy} key={meal} onPress={()=>set({meal})} style={{minHeight:44,padding:12,borderRadius:14,backgroundColor:draft.meal===meal?colors.accentFill:colors.surfaceSoft}}><Text style={{color:draft.meal===meal?colors.onAccent:colors.text,textTransform:'capitalize'}}>{meal}</Text></Pressable>)}</View>
    <TextInput style={input} value={draft.cuisine} onChangeText={cuisine=>set({cuisine})} placeholder="Cuisine, e.g. Ghanaian" placeholderTextColor={colors.textMuted} maxLength={100} editable={!busy}/>
    <TextInput style={input} value={draft.minutes} onChangeText={minutes=>set({minutes})} placeholder="Total cooking time (minutes)" placeholderTextColor={colors.textMuted} keyboardType="numeric" editable={!busy}/>
   </>}
   <Pressable accessibilityRole="checkbox" accessibilityState={{checked:draft.rights}} aria-checked={draft.rights} disabled={busy} onPress={()=>set({rights:!draft.rights})} style={{minHeight:48,padding:13,borderWidth:1,borderColor:colors.line,borderRadius:14}}>
    <Text style={label}>{draft.rights?'✓':'○'} I have permission to share this clip and its audio.</Text>
   </Pressable>
   <Pressable accessibilityRole="checkbox" accessibilityState={{checked:draft.publicConsent}} aria-checked={draft.publicConsent} disabled={busy} onPress={()=>set({publicConsent:!draft.publicConsent})} style={{minHeight:48,padding:13,borderWidth:1,borderColor:colors.line,borderRadius:14}}>
    <Text style={label}>{draft.publicConsent?'✓':'○'} Share to Discover and Community after approval.</Text>
   </Pressable>
   <Text style={secondary}>Reels are public after review. Keep this draft private by leaving sharing off, or use a regular post for private and followers-only updates.</Text>
   <Button label={busy?'Working…':'Submit public reel for review'} disabled={busy||!preview||!draft.rights||!draft.publicConsent} onPress={publish}/>
  </>}
  {note?<Text accessibilityLiveRegion="polite" style={secondary}>{note}</Text>:null}
 </View>;
}
