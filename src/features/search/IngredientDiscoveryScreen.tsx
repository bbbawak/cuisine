import { ingredientInput } from '../../../shared/ingredient-input';
import { searchSuggestions } from '../../../shared/search-suggestions';
import React,{useCallback,useState,useRef} from 'react';
import {Text,TextInput,View,Pressable} from 'react-native';
import {useRouter,useLocalSearchParams} from 'expo-router';
import {Page,Status,Choice,RecipeCard,useLoad} from '@/features/menu/ui';
import {Button} from '@/kit/Button';
import {ResultPager} from '@/kit/ResultPager';
import {useTheme} from '@/theme/ThemeProvider';
import {requestJson} from '@/lib/http';
import {getApiUrl} from '@/utils/api';
import {Recipe} from '@/lib/chefApi';
import {PantryItem,kitchen} from '@/lib/kitchen';
import {foodKey,journeyGroup,PantryReview} from '../../../shared/pantry-match';
import {namedCountry} from '../../../shared/cuisine';
import {DiscoveryModes} from './DiscoveryModes';

import {usePantryInventory} from './usePantryInventory';
import {addPantryGroceries} from '@/lib/pantryGroceries';
type Matches={matches:{recipe:Recipe;readiness:PantryReview}[];hasMore:boolean;limited:boolean;excluded?:number;requestKey?:string};

function pantryPayload(inventory:PantryItem[]){
  return inventory.map((row)=>({
    id:row.id,
    name:String(row.name||'').trim(),
    amount:String(row.amount??''),
    unit:String(row.unit??''),
    location:row.location||'pantry',
  })).filter((row)=>row.name);
}

export function IngredientDiscoveryScreen(){
 const{colors}=useTheme();const router=useRouter();const params=useLocalSearchParams<{ingredients?:string;pantry?:string;pantryContext?:string;servings?:string;maxMinutes?:string}>();const saved=usePantryInventory();
 const restoreVersion=useRef(0);
 const pantryFlag=Array.isArray(params.pantry)?params.pantry[0]:params.pantry;
 const fromPantry=pantryFlag==='1';
 const servingsParam=Number(Array.isArray(params.servings)?params.servings[0]:params.servings);
 const minutesParam=Number(Array.isArray(params.maxMinutes)?params.maxMinutes[0]:params.maxMinutes);
 const startingServings=Number.isInteger(servingsParam)&&servingsParam>=1&&servingsParam<=24?servingsParam:4;
 const maxMinutes=Number.isInteger(minutesParam)&&minutesParam>=1&&minutesParam<=240?minutesParam:0;
 const[rows,replaceRows]=useState<PantryItem[]>(fromPantry?[]:String(params.ingredients||'').split(',').filter(Boolean).map((name,index)=>({id:`picked-${index}`,name,amount:'',unit:''}))),[useSaved,replaceUseSaved]=useState(fromPantry),[skipped,replaceSkipped]=useState<string[]>([]),[name,setName]=useState(''),[amount,setAmount]=useState(''),[unit,setUnit]=useState(''),[assume,replaceAssume]=useState(false),[notice,setNotice]=useState(''),[busy,setBusy]=useState(''),[details,setDetails]=useState(false),[editor,setEditor]=useState(!fromPantry),[servings,setServings]=useState(startingServings),[cuisineOn,setCuisineOn]=useState(''),[tastes,setTastes]=useState<{cuisines:string[];explore?:string[]}>({cuisines:[],explore:[]});
 React.useEffect(()=>{kitchen.tastes().then((savedTastes)=>setTastes({cuisines:savedTastes.cuisines||[],explore:savedTastes.explore||[]})).catch(()=>undefined);},[]);
 // Coming back to “From your pantry” must switch into saved-pantry matching even if this screen stayed mounted.
 React.useEffect(()=>{if(fromPantry){replaceUseSaved(true);setEditor(false);}},[fromPantry]);
 const setRows:React.Dispatch<React.SetStateAction<PantryItem[]>>=value=>{restoreVersion.current++;replaceRows(value);};
 const setUseSaved:React.Dispatch<React.SetStateAction<boolean>>=value=>{restoreVersion.current++;replaceUseSaved(value);};
 const setSkipped:React.Dispatch<React.SetStateAction<string[]>>=value=>{restoreVersion.current++;replaceSkipped(value);};
 const setAssume:React.Dispatch<React.SetStateAction<boolean>>=value=>{restoreVersion.current++;replaceAssume(value);};
 React.useEffect(()=>{if(saved.data&&!params.pantryContext&&restoreVersion.current===0)replaceAssume(saved.data.preferences.assumeStaples);},[saved.data?.preferences.assumeStaples]);
 React.useEffect(()=>{
  if(!params.pantryContext)return;
  let active=true;
  const version=restoreVersion.current;
  kitchen.ingredientSearch(params.pantryContext).then(context=>{
   if(active&&context&&version===restoreVersion.current){replaceRows(context.inventory);replaceAssume(context.assumeStaples);replaceUseSaved(false);}
  }).catch(()=>{if(active)setNotice('Your previous ingredient selection could not be restored.');});
  return()=>{active=false;};
 },[params.pantryContext]);
 const override=new Set(rows.map(row=>foodKey(row.name)));const pantryFoods=(useSaved?saved.data?.stock||[]:[]).filter(row=>!skipped.includes(foodKey(row.name)));const inventory=pantryPayload([...pantryFoods.filter(row=>!override.has(foodKey(row.name))),...rows]);
 const key=JSON.stringify({inventory,assume,life:saved.data?.life,maxMinutes});const[position,setPosition]=useState({key:'',index:0});const index=position.key===key?position.index:0;
 const load=useCallback(async()=>{const page=inventory.length?await requestJson<Matches>(`${getApiUrl()}/api/catalog/pantry`,{method:'POST',body:JSON.stringify({inventory,life:saved.data?.life,assumeStaples:assume,servings,maxMinutes:maxMinutes||undefined,offset:index*12})}):{matches:[],hasMore:false,limited:false};return {...page,requestKey:`${key}:${servings}:${index}`};},[key,index,saved.data?.life,servings,maxMinutes]);
 const result=useLoad(load);const active=inventory.length>0;
 const requestKey=`${key}:${servings}:${index}`;
 const current=result.data?.requestKey===requestKey&&active?result.data:null;
 const checked=(label:string)=>rows.some(row=>foodKey(row.name)===foodKey(label));
 function toggleIngredient(label:string){try{if(checked(label))setRows(old=>old.filter(row=>foodKey(row.name)!==foodKey(label)));else setRows(old=>ingredientInput(label,old,{amount:details?amount:'',unit:details?unit:''}));setNotice('');}catch(error){setNotice(error instanceof Error?error.message:'Could not use that ingredient.');}}
 function search(){if(inventory.length){setNotice('');result.reload();return;}setNotice('Check an ingredient below, or check a pantry food, matches update automatically.');}
 const ingredientChoices=name.trim().length>=1?searchSuggestions(name,[],8).filter(item=>item.kind==='ingredient'):[];
 const typedChoice=name.trim().length>=2&&!ingredientChoices.some(item=>foodKey(item.label)===foodKey(name))?name.trim():'';

 const ink={color:colors.text,fontFamily:'Figtree_600SemiBold',fontSize:15};const body={color:colors.textMuted,fontFamily:'Figtree_400Regular',fontSize:14,lineHeight:22};
 const input={minHeight:48,paddingHorizontal:14,borderWidth:1,borderColor:colors.line,borderRadius:12,color:colors.text,backgroundColor:colors.surface,fontFamily:'Figtree_400Regular'};
 const inCuisine=(recipe:Recipe,label:string)=>{const place=namedCountry(label);if(place)return namedCountry(recipe.cuisine)===place||namedCountry(recipe.title)===place;return `${recipe.cuisine||''} ${recipe.title}`.toLowerCase().includes(label.toLowerCase());};
 const boost=(recipe:Recipe)=>tastes.cuisines.some(label=>inCuisine(recipe,label))?0:(tastes.explore||[]).some(label=>inCuisine(recipe,label))?1:2;
 const bucket=(readiness:PantryReview)=>journeyGroup(readiness);
 const shown=(current?.matches||[]).filter(item=>!cuisineOn||inCuisine(item.recipe,cuisineOn)).sort((a,b)=>a.readiness.missing.length-b.readiness.missing.length||a.readiness.unknown.length-b.readiness.unknown.length||boost(a.recipe)-boost(b.recipe));
 const cuisineChips=['',...tastes.cuisines,...(tastes.explore||[])].filter((label,at,list)=>list.findIndex(item=>item.toLowerCase()===label.toLowerCase())===at);
 const pantryReady=fromPantry&&(saved.data?.stock.length??0)>0;
 const pantryEmpty=fromPantry&&Boolean(saved.data)&&!(saved.data?.stock.length)&&!rows.length;
 // Pantry mode opens on matches when foods are saved. The editor stays closed until the cook asks to change foods.
 const showEditor=!fromPantry||editor;
 return <Page title={fromPantry?'Recipes from my pantry':'Match by ingredients'} subtitle={fromPantry?'Meals ranked for the foods saved in My Kitchen.':'Pick the ingredients you have. Matching meals update as you choose.'}>
  <DiscoveryModes ingredients={!fromPantry} pantry={fromPantry} />
  {(!fromPantry||!pantryEmpty)?<View style={{flexDirection:'row',flexWrap:'wrap',gap:8,alignItems:'center'}}><View style={{flexDirection:'row',alignItems:'center',minHeight:44,borderRadius:999,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.line,paddingLeft:14}}><Text style={ink}>{servings} {servings===1?'serving':'servings'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Fewer servings" onPress={()=>setServings(value=>Math.max(1,value-1))} style={{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'}}><Text style={ink}>−</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="More servings" onPress={()=>setServings(value=>Math.min(24,value+1))} style={{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',borderLeftWidth:1,borderLeftColor:colors.line}}><Text style={ink}>+</Text></Pressable></View>{maxMinutes?<View style={{minHeight:44,paddingHorizontal:14,borderRadius:999,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.line,justifyContent:'center'}}><Text style={ink}>Within {maxMinutes} min</Text></View>:null}{fromPantry&&(pantryReady||rows.length)?<Pressable accessibilityRole="button" accessibilityLabel={showEditor?'Hide pantry editor':'Adjust pantry for this search'} onPress={()=>setEditor(value=>!value)} style={{minHeight:44,justifyContent:'center',paddingHorizontal:4}}><Text style={{...ink,color:colors.accent}}>{showEditor?'Done adjusting':'Adjust pantry'}</Text></Pressable>:null}{fromPantry&&!showEditor?<Pressable accessibilityRole="button" onPress={()=>router.push('/profile/pantry')} style={{minHeight:44,justifyContent:'center'}}><Text style={{...ink,color:colors.accent}}>Manage pantry</Text></Pressable>:null}</View>:null}
  {cuisineChips.length>1?<View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{cuisineChips.map(label=><Choice key={label||'all'} label={label?label:'All cuisines'} selected={cuisineOn===label} onPress={()=>setCuisineOn(label)} />)}</View>:null}
  {fromPantry&&saved.loading?<Status loading loadingLabel="Loading your pantry…" error="" onRetry={saved.reload}><View /></Status>:null}
  {fromPantry&&!saved.loading&&pantryEmpty&&!showEditor?<View style={{gap:14,padding:22,borderRadius:20,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.line}}>
   <Text style={{color:colors.text,fontFamily:'Figtree_700Bold',fontSize:20}}>Your pantry is empty</Text>
   <Text style={body}>Add foods in My Kitchen to find recipes you can cook with them.</Text>
   <Button label="Add foods in My Kitchen" onPress={()=>router.push('/profile/pantry')} />
   <Pressable accessibilityRole="button" onPress={()=>setEditor(true)} style={{minHeight:44,justifyContent:'center'}}><Text style={{...ink,color:colors.accent}}>Or match by picking ingredients now →</Text></Pressable>
  </View>:null}
  {fromPantry&&pantryReady&&!showEditor?<View style={{gap:10}}>
   <Text style={ink}>Using {inventory.length} pantry {inventory.length===1?'food':'foods'}</Text>
   <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{inventory.slice(0,16).map((item)=><View key={item.id||item.name} style={{minHeight:36,borderRadius:999,paddingHorizontal:12,justifyContent:'center',backgroundColor:colors.accentSoft}}><Text style={{color:colors.accent,fontFamily:'Figtree_600SemiBold',fontSize:13}}>{item.name}</Text></View>)}{inventory.length>16?<Text style={body}>+{inventory.length-16} more</Text>:null}</View>
  </View>:null}
  {showEditor?<View style={{gap:12,padding:20,borderRadius:20,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.line}}>
   <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}><Choice label={useSaved?'Saved pantry selected':'Use saved pantry'} selected={useSaved} onPress={()=>setUseSaved(!useSaved)} /><Pressable accessibilityRole="button" onPress={()=>router.push('/profile/pantry')} style={{minHeight:44,justifyContent:'center'}}><Text style={{...ink,color:colors.accent}}>Organize pantry →</Text></Pressable></View>
   {useSaved&&saved.loading?<Text style={body}>Loading saved ingredients…</Text>:null}
   {useSaved&&saved.error?<Text style={body}>Saved pantry could not load. You can still enter ingredients below.</Text>:null}
   {useSaved&&saved.data&&!saved.data.stock.length&&!rows.length?<Text style={body}>Your pantry is empty. Type an ingredient below, or add food in Organize pantry.</Text>:null}
   {useSaved&&saved.data?.stock.length?<View style={{gap:8}}><Text style={ink}>Pantry foods in this search</Text>{saved.data.stock.map(item=>{const on=!skipped.includes(foodKey(item.name));return <Pressable key={item.id} accessibilityRole="checkbox" aria-checked={on} accessibilityState={{checked:on}} onPress={()=>setSkipped(old=>on? [...old,foodKey(item.name)] : old.filter(key=>key!==foodKey(item.name)))} style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:10}}><Text style={{color:on?colors.accent:colors.textMuted,fontFamily:'Figtree_700Bold',width:18}}>{on?'✓':'○'}</Text><Text style={ink}>{item.name}{item.amount||item.unit?` · ${[item.amount,item.unit].filter(Boolean).join(' ')}`:''}</Text></Pressable>;})}</View>:null}
   <Text style={ink}>Ingredients on hand</Text>
   <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}><TextInput accessibilityLabel="Ingredient name" placeholder="Add an ingredient" placeholderTextColor={colors.textMuted} value={name} onChangeText={setName} maxLength={80} returnKeyType="search" onSubmitEditing={search} style={{...input,flexGrow:2,flexBasis:200}}/>{details?<TextInput accessibilityLabel="Ingredient amount" placeholder="Amount" placeholderTextColor={colors.textMuted} value={amount} onChangeText={setAmount} maxLength={40} style={{...input,flexGrow:1,flexBasis:90}}/>:null}{details?<TextInput accessibilityLabel="Ingredient unit" value={unit} onChangeText={setUnit} placeholder="g, ml, cup, piece" placeholderTextColor={colors.textMuted} maxLength={40} style={{...input,flexGrow:1,flexBasis:120}}/>:null}</View>
   <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{rows.map(row=><Pressable key={row.id} accessibilityRole="checkbox" aria-checked={true} accessibilityState={{checked:true}} accessibilityLabel={row.name} onPress={()=>toggleIngredient(row.name)} style={{minHeight:40,flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:14,borderRadius:999,backgroundColor:colors.accentFill}}><Text style={{color:colors.onAccent,fontFamily:'Figtree_600SemiBold',fontSize:14}}>{row.name}</Text><Text style={{color:colors.onAccent,fontSize:16}}>×</Text></Pressable>)}</View>
   {details?<View style={{gap:8}}>{rows.map(row=><View key={`qty:${row.id}`} style={{flexDirection:'row',alignItems:'center',gap:8}}><Text style={{...ink,width:110}} numberOfLines={1}>{row.name}</Text><TextInput accessibilityLabel={`Amount of ${row.name}`} placeholder="Amount" placeholderTextColor={colors.textMuted} keyboardType="decimal-pad" value={String(row.amount||'')} onChangeText={(value)=>setRows(old=>old.map(item=>item.id===row.id?{...item,amount:value.replace(/[^0-9.\/ ]/g,'')}:item))} maxLength={12} style={{...input,width:90}}/><TextInput accessibilityLabel={`Unit for ${row.name}`} placeholder="unit" placeholderTextColor={colors.textMuted} value={String(row.unit||'')} onChangeText={(value)=>setRows(old=>old.map(item=>item.id===row.id?{...item,unit:value}:item))} maxLength={16} style={{...input,width:100}}/></View>)}</View>:null}
   {ingredientChoices.filter(item=>!checked(item.label)).map(item=><Pressable key={item.id} accessibilityRole="checkbox" aria-checked={false} accessibilityState={{checked:false}} onPress={()=>toggleIngredient(item.label)} style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:10}}><Text style={{color:colors.textMuted,fontFamily:'Figtree_700Bold',width:18}}>○</Text><Text style={ink}>{item.label}</Text></Pressable>)}
   {typedChoice?<Pressable accessibilityRole="checkbox" aria-checked={false} accessibilityState={{checked:false}} onPress={()=>toggleIngredient(typedChoice)} style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:10}}><Text style={{color:colors.textMuted,fontFamily:'Figtree_700Bold',width:18}}>○</Text><Text style={ink}>{typedChoice}</Text></Pressable>:null}

   <Pressable accessibilityRole="button" accessibilityState={{expanded:details}} onPress={()=>setDetails(!details)} style={{minHeight:44,justifyContent:'center'}}><Text style={{...ink,color:colors.accent}}>{details?'Hide quantity options':'Check quantities (optional)'}</Text></Pressable>
   {details?<Text style={body}>Amounts are optional for finding recipes. Add quantities to check what is ready to cook. Use g, kg, ml, l, cup, tbsp, tsp, piece, or clove. Package units such as cans need size review. Entered amounts replace saved amounts for the same ingredient. They do not change your saved pantry.</Text>:null}
   <Pressable accessibilityRole="checkbox" aria-checked={assume} accessibilityState={{checked:assume}} onPress={()=>{setAssume(!assume);void kitchen.saveDiscoveryPrefs({assumeStaples:!assume});}} style={{minHeight:44,alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:14,borderRadius:999,backgroundColor:assume?colors.accentFill:colors.background,borderWidth:1,borderColor:assume?colors.accentFill:colors.line}}><Text style={{color:assume?colors.onAccent:colors.text,fontFamily:'Figtree_600SemiBold',fontSize:14}}>{assume?'Oil, salt, and water included':'Include oil, salt, and water'}</Text></Pressable>
  </View>:null}
  {active?<Text style={body}>{maxMinutes?`${servings} servings · within ${maxMinutes} minutes.`:`${servings} servings.`}</Text>:null}
  {notice?<Text accessibilityLiveRegion="polite" style={body}>{notice}</Text>:null}
  <Status loading={active&&(result.loading||(!result.error&&result.data?.requestKey!==requestKey))} loadingLabel={fromPantry?'Matching recipes to your pantry…':'Matching recipes to these ingredients…'} error={result.error?'Could not match ingredients. Try again.':''} onRetry={result.reload}>
   {!active&&!(fromPantry&&pantryEmpty&&!showEditor)?<Text style={body}>Check a pantry food or an ingredient, matches update automatically. You can also use Explore recipes to search by dish name.</Text>:null}
   {active&&result.data?.excluded?<Text style={body}>Your dietary settings excluded {result.data.excluded} recipes. Ingredient checks are not allergy certification.</Text>:null}
   {active&&result.data?.limited?<Text style={body}>Many recipes match. Use precise ingredient names and quantities for a better comparison, or explore the wider recipe catalog.</Text>:null}
   {current&&!current.matches.length?<View style={{gap:8}}><Text style={ink}>No matches for these ingredients yet</Text><Text style={body}>No matching published recipe was found from these ingredients.</Text><Pressable accessibilityRole="button" onPress={()=>router.push('/home/search?mode=all')} style={{minHeight:44,justifyContent:'center'}}><Text style={{...ink,color:colors.accent}}>Browse all published recipes →</Text></Pressable></View>:null}
   {cuisineOn&&active&&current&&!shown.length?<View style={{gap:8}}><Text style={ink}>No {cuisineOn} recipes match this pantry</Text><Pressable accessibilityRole="button" onPress={()=>setCuisineOn('')} style={{minHeight:44,justifyContent:'center'}}><Text style={{...ink,color:colors.accent}}>Explore other cuisines</Text></Pressable></View>:null}
   {(['cook','almost','check','more'] as const).map(group=>{const matches=shown.filter(item=>bucket(item.readiness)===group);const title=group==='cook'?'Cook now':group==='almost'?'Almost ready':group==='check'?'Check quantities':'Explore more';const tone=group==='cook'?colors.success:group==='more'?colors.textMuted:colors.accent;return matches.length?<View key={group} style={{gap:16}}><Text accessibilityRole="header" style={{color:colors.text,fontFamily:'Figtree_700Bold',fontSize:22,letterSpacing:-0.3}}>{title}</Text>{matches.map(({recipe,readiness})=>{const onHand=readiness.lines.filter(line=>line.state==='available');return <View key={recipe.id} style={{gap:12}}><RecipeCard recipe={recipe} href={`/home/recipe/${recipe.id}?servings=${servings}`} onOpen={async()=>{try{const context=await kitchen.saveIngredientSearch(inventory,assume);router.push(`/home/recipe/${recipe.id}?servings=${servings}&pantryContext=${context}`);}catch{setNotice('Could not preserve your ingredient selection. Please try again.');}}} note={readiness.label}/>{onHand.length||readiness.missing.length||readiness.unknown.length||readiness.assumed.length?<View style={{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:-8}}>{onHand.map(line=><View key={`have:${line.name}`} style={{borderRadius:999,paddingHorizontal:10,paddingVertical:6,backgroundColor:colors.accentSoft}}><Text style={{color:colors.accent,fontFamily:'Figtree_600SemiBold',fontSize:12}}>On hand · {line.name}</Text></View>)}{readiness.missing.map(line=><View key={`miss:${line.name}:${line.unit}`} style={{borderRadius:999,paddingHorizontal:10,paddingVertical:6,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.line}}><Text style={{color:tone,fontFamily:'Figtree_600SemiBold',fontSize:12}}>{line.text}</Text></View>)}{readiness.unknown.map(line=><View key={`check:${line.name}:${line.unit}`} style={{borderRadius:999,paddingHorizontal:10,paddingVertical:6,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.line}}><Text style={{color:colors.text,fontFamily:'Figtree_600SemiBold',fontSize:12}}>{line.text}</Text></View>)}{readiness.assumed.map(name=><View key={`assumed:${name}`} style={{borderRadius:999,paddingHorizontal:10,paddingVertical:6,backgroundColor:colors.surfaceSoft}}><Text style={{color:colors.textMuted,fontFamily:'Figtree_600SemiBold',fontSize:12}}>Assumed · {name}</Text></View>)}</View>:null}{readiness.missing.length?<Pressable accessibilityRole="button" disabled={busy!==''} onPress={async()=>{setBusy(recipe.id);try{setNotice(await addPantryGroceries(recipe.id,readiness));}catch{setNotice('Could not update your list. Please try again.');}finally{setBusy('');}}} style={{minHeight:40,alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:14,borderRadius:999,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.line}}><Text style={ink}>{busy===recipe.id?'Adding…':'Add missing to groceries'}</Text></Pressable>:null}</View>;})}</View>:null;})}
   {active?<ResultPager label="ingredient matches" page={{index,pages:result.data?.hasMore?index+2:index+1,previous:()=>setPosition({key,index:Math.max(0,index-1)}),next:()=>setPosition({key,index:index+1})}}/>:null}
  </Status>
 </Page>;
}
