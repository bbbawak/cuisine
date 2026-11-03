import React,{useCallback,useEffect,useRef,useState} from 'react';
import {Animated,Easing,Pressable,StyleSheet,Text,useWindowDimensions,View} from 'react-native';
import {useLocalSearchParams,useRouter} from 'expo-router';
import {Page,Field,Status,useLoad} from '@/features/menu/ui';
import {Button} from '@/kit/Button';
import {Icon,IconName} from '@/kit/Icon';
import {Rise} from '@/kit/Motion';
import {useReduceMotion} from '@/kit/useReduceMotion';
import {studioYou} from '@/lib/studio';
import {canUseAccount} from '@/lib/accountAccess';
import {kitchen} from '@/lib/kitchen';
import {requestJson} from '@/lib/http';
import {getApiUrl} from '@/utils/api';
import {LibraryRecipe} from '@/lib/library';
import {useTheme} from '@/theme/ThemeProvider';

const FEATURES:{icon:IconName;title:string;body:string}[]=[
 {icon:'clock',title:'Timed steps',body:'Every step says how long it takes, with the heat and the sign it is done. The total adds up from the steps.'},
 {icon:'leaf',title:'Alternatives',body:'Each ingredient gets a sensible swap with its amount and what it changes.'},
 {icon:'heart',title:'Your allergies first',body:'Swaps that clash with your allergies or diet are removed before you see them.'},
];

// What the assistant works through. The list moves on a timer while the request runs; it shows the
// order of the work, not measured progress.
const STAGES=['Identifying the dish and where it is cooked','Measuring every ingredient','Timing each step, including waiting','Checking alternatives against your allergies','Reviewing the draft for gaps'];

export default function AIRecipeScreen(){
 const params=useLocalSearchParams<{q?:string;countries?:string;aliases?:string}>();
 const context={countries:String(params.countries||'').split('|').filter(Boolean),aliases:String(params.aliases||'').split('|').filter(Boolean)};
 const router=useRouter();const {colors}=useTheme();const {width}=useWindowDimensions();
 const [query,setQuery]=useState(String(params.q||''));const [busy,setBusy]=useState(false),[message,setMessage]=useState('');const started=useRef(false);
 const load=useCallback(async()=>{const you=await studioYou();return {you,signedIn:await canUseAccount(you)};},[]);const {data,loading,error,reload}=useLoad(load);
 const sameDish=query.trim()===String(params.q||'').trim();
 async function create(){if(busy||!data?.signedIn)return;setBusy(true);setMessage('');try{const life=await kitchen.life();const result=await requestJson<{recipe:LibraryRecipe}>(`${getApiUrl()}/api/recipes/private-draft`,{method:'POST',body:JSON.stringify({q:query.trim(),life,...(sameDish?{context}:{})})},'Could not create the recipe draft.',65000);if(!result.recipe?.id||result.recipe.privacy!=='private'||!result.recipe.aiAssisted)throw new Error('The assistant did not return a private, labeled draft.');router.replace(`/cookbook/edit/${result.recipe.id}`);}catch(error){setMessage((error as {status?:number}).status===404?'The running API needs its search update activated before AI drafts can be created. You can write a recipe below.':error instanceof Error?error.message:'Could not create the draft.');}finally{setBusy(false);}}
 useEffect(()=>{if(!data?.signedIn||started.current||String(params.q||'').trim().length<3)return;started.current=true;void create();},[data?.signedIn,params.q]);
 const signIn=()=>router.push({pathname:'/sign-in',params:{returnTo:`/cookbook/ai-recipe?${new URLSearchParams({q:query.trim(),...(sameDish&&params.countries?{countries:String(params.countries)}:{}),...(sameDish&&params.aliases?{aliases:String(params.aliases)}:{})})}`}});
 const valid=query.trim().length>=3&&query.length<=120;
 const wide=width>=720;
 const features=<Rise index={1}><View style={[styles.features,wide?styles.featuresWide:null]}>{FEATURES.map(item=><Feature key={item.title} compact={!wide} {...item}/>)}</View></Rise>;
 return <Page title="AI recipe draft" bare>
  <Status loading={loading} error={error?'Could not check your account.':''} onRetry={reload}>
   <Rise><View style={[styles.hero,{backgroundColor:colors.wash}]}>
    <View style={[styles.badge,{backgroundColor:'rgba(255,255,255,0.14)'}]}><Icon name="sparkle" size={14} color={colors.washInk}/><Text style={[styles.badgeText,{color:colors.washInk}]}>AI recipe draft · private</Text></View>
    <Text accessibilityRole="header" numberOfLines={3} style={[styles.heroTitle,{color:colors.washInk}]}>{query.trim()||'Draft any dish'}</Text>
    <Text style={[styles.heroBody,{color:colors.washMuted}]}>{context.countries.length&&sameDish?`Written the way it is cooked in ${context.countries.join(', ')}. `:''}A starting point to review, not a tested recipe.</Text>
   </View></Rise>
   {busy?<Drafting dish={query.trim()}/>:<>
    {wide?features:null}
    <Rise index={2}><View style={[styles.panel,{backgroundColor:colors.surface,borderColor:colors.line}]}>
     <Field label="Dish to draft" value={query} onChangeText={setQuery} placeholder="Butternut squash soup"/>
     <Button label={data?.signedIn?'Draft this recipe':'Sign in to draft this recipe'} disabled={!valid} onPress={()=>data?.signedIn?create():signIn()}/>
     {message?<View accessibilityLiveRegion="polite" style={[styles.notice,{backgroundColor:colors.errorSoft}]}><Text style={{color:colors.error,lineHeight:22,fontFamily:'Figtree_500Medium'}}>{message}</Text></View>:null}
     <Button label="Write this recipe myself" variant="secondary" onPress={()=>router.push({pathname:'/cookbook/create',params:{title:query.trim()}})}/>
     <Text style={[styles.fine,{color:colors.textMuted}]}>Usually ready in about 30 seconds. Drafts stay private, are labeled AI-assisted, and never join public search on their own. Check every detail before cooking.</Text>
    </View></Rise>
    {wide?null:features}
   </>}
  </Status>
 </Page>;
}

function Feature({icon,title,body,compact}:{icon:IconName;title:string;body:string;compact?:boolean}){
 const {colors,scheme}=useTheme();const reduce=useReduceMotion();const [hot,setHot]=useState(false);
 const lift=useRef(new Animated.Value(0)).current;
 useEffect(()=>{if(reduce){lift.setValue(0);return;}Animated.timing(lift,{toValue:hot?1:0,duration:180,easing:Easing.out(Easing.cubic),useNativeDriver:false}).start();},[hot,reduce,lift]);
 return <Pressable accessible={false} onHoverIn={()=>setHot(true)} onHoverOut={()=>setHot(false)} style={{flex:1}}>
  <Animated.View style={[styles.feature,compact?styles.featureCompact:null,{backgroundColor:colors.surface,borderColor:hot?colors.accent:colors.line,shadowOpacity:scheme==='dark'?0:lift.interpolate({inputRange:[0,1],outputRange:[0.04,0.12]}),transform:[{translateY:lift.interpolate({inputRange:[0,1],outputRange:[0,-3]})}]}]}>
   <View style={[styles.featureIcon,{backgroundColor:hot?colors.accentFill:colors.accentSoft}]}><Icon name={icon} size={18} color={hot?colors.onAccent:colors.accent}/></View>
   <View style={{flex:compact?1:undefined,gap:4}}><Text style={[styles.featureTitle,{color:colors.text}]}>{title}</Text>
   <Text style={[styles.featureBody,{color:colors.textMuted}]}>{body}</Text></View>
  </Animated.View>
 </Pressable>;
}

function Drafting({dish}:{dish:string}){
 const {colors}=useTheme();const reduce=useReduceMotion();
 const [seconds,setSeconds]=useState(0);
 const sweep=useRef(new Animated.Value(0)).current;const glow=useRef(new Animated.Value(0)).current;
 useEffect(()=>{const timer=setInterval(()=>setSeconds(value=>value+1),1000);return()=>clearInterval(timer);},[]);
 useEffect(()=>{if(reduce)return undefined;const loops=[Animated.loop(Animated.timing(sweep,{toValue:1,duration:1400,easing:Easing.inOut(Easing.cubic),useNativeDriver:false})),Animated.loop(Animated.sequence([Animated.timing(glow,{toValue:1,duration:900,useNativeDriver:false}),Animated.timing(glow,{toValue:0,duration:900,useNativeDriver:false})]))];loops.forEach(loop=>loop.start());return()=>loops.forEach(loop=>loop.stop());},[reduce,sweep,glow]);
 const stage=Math.min(STAGES.length-1,Math.floor(seconds/6));
 return <Rise><View accessibilityLiveRegion="polite" accessibilityLabel={`Drafting ${dish}. ${STAGES[stage]}.`} style={[styles.panel,{backgroundColor:colors.surface,borderColor:colors.line}]}>
  <View style={{flexDirection:'row',alignItems:'center',gap:12}}>
   <Animated.View style={[styles.orb,{backgroundColor:colors.accentSoft,transform:[{scale:glow.interpolate({inputRange:[0,1],outputRange:[1,1.08]})}]}]}><Icon name="sparkle" size={22} color={colors.accent}/></Animated.View>
   <View style={{flex:1}}><Text style={[styles.featureTitle,{color:colors.text,fontSize:18}]}>Drafting {dish}</Text><Text style={[styles.featureBody,{color:colors.textMuted}]}>{seconds}s · usually about 30 seconds</Text></View>
  </View>
  <View style={[styles.track,{backgroundColor:colors.surfaceSoft}]}>{reduce?<View style={[styles.bar,{backgroundColor:colors.accent,left:0,width:'100%',opacity:0.35}]}/>:<Animated.View style={[styles.bar,{backgroundColor:colors.accent,left:sweep.interpolate({inputRange:[0,1],outputRange:['-35%','100%']})}]}/>}</View>
  <View style={{gap:10}}>{STAGES.map((label,index)=>{const done=index<stage,now=index===stage;return <View key={label} style={{flexDirection:'row',alignItems:'center',gap:10,opacity:done||now?1:0.45}}>
   <View style={[styles.dot,{backgroundColor:done?colors.accentFill:now?colors.accentSoft:'transparent',borderColor:done||now?colors.accent:colors.line}]}>{done?<Text style={{color:colors.onAccent,fontSize:11,fontFamily:'Figtree_700Bold'}}>✓</Text>:null}</View>
   <Text style={{flex:1,color:now?colors.text:colors.textMuted,fontFamily:now?'Figtree_600SemiBold':'Figtree_500Medium',fontSize:14}}>{label}</Text>
  </View>;})}</View>
  <Text style={[styles.fine,{color:colors.textMuted}]}>You can leave this screen open. The draft opens for review as soon as it is ready.</Text>
 </View></Rise>;
}

const styles=StyleSheet.create({
 hero:{borderRadius:28,padding:26,gap:12,overflow:'hidden'},
 badge:{alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:6,borderRadius:999,paddingHorizontal:12,paddingVertical:6},
 badgeText:{fontFamily:'Figtree_600SemiBold',fontSize:12,letterSpacing:0.3},
 heroTitle:{fontFamily:'Fraunces_600SemiBold',fontSize:34,lineHeight:40,letterSpacing:-0.6},
 heroBody:{fontFamily:'Figtree_400Regular',fontSize:15,lineHeight:22},
 features:{gap:10},
 featuresWide:{flexDirection:'row'},
 feature:{flex:1,borderRadius:20,borderWidth:1,padding:16,gap:8,shadowColor:'#2A1630',shadowRadius:16,shadowOffset:{width:0,height:8}},
 featureCompact:{flexDirection:'row',alignItems:'flex-start',gap:12,padding:14},
 featureIcon:{width:38,height:38,borderRadius:12,alignItems:'center',justifyContent:'center'},
 featureTitle:{fontFamily:'Figtree_700Bold',fontSize:16,lineHeight:21},
 featureBody:{fontFamily:'Figtree_400Regular',fontSize:14,lineHeight:20},
 panel:{borderRadius:24,borderWidth:1,padding:20,gap:16},
 notice:{borderRadius:14,padding:14},
 fine:{fontFamily:'Figtree_400Regular',fontSize:13,lineHeight:19},
 orb:{width:48,height:48,borderRadius:24,alignItems:'center',justifyContent:'center'},
 track:{height:6,borderRadius:3,overflow:'hidden'},
 bar:{position:'absolute',top:0,bottom:0,width:'35%',borderRadius:3},
 dot:{width:20,height:20,borderRadius:10,borderWidth:1.5,alignItems:'center',justifyContent:'center'},
});
