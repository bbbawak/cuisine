import { readinessOf } from '../../../shared/readiness-status';
import { ingredientInput } from '../../../shared/ingredient-input';
import { searchSuggestions } from '../../../shared/search-suggestions';
import React,{useCallback,useState} from 'react';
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
import {foodKey,PantryReview} from '../../../shared/pantry-match';
import {DiscoveryModes} from './DiscoveryModes';

import {usePantryInventory} from './usePantryInventory';
import {addPantryGroceries} from '@/lib/pantryGroceries';
type Matches={matches:{recipe:Recipe;readiness:PantryReview}[];hasMore:boolean;limited:boolean;excluded?:number;requestKey?:string};
export function IngredientDiscoveryScreen(){
 const{colors}=useTheme();const router=useRouter();const params=useLocalSearchParams<{ingredients?:string;pantry?:string;pantryContext?:string}>();const saved=usePantryInventory();
 const[rows,setRows]=useState<PantryItem[]>(params.pantry==='1'?[]:String(params.ingredients||'').split(',').filter(Boolean).map((name,index)=>({id:`picked-${index}`,name,amount:'',unit:''}))),[useSaved,setUseSaved]=useState(params.pantry==='1'),[skipped,setSkipped]=useState<string[]>([]),[name,setName]=useState(''),[amount,setAmount]=useState(''),[unit,setUnit]=useState(''),[assume,setAssume]=useState(false),[notice,setNotice]=useState(''),[busy,setBusy]=useState(''),[details,setDetails]=useState(false);
 React.useEffect(()=>{if(saved.data&&!params.pantryContext)setAssume(saved.data.preferences.assumeStaples);},[saved.data?.preferences.assumeStaples]);
 React.useEffect(()=>{if(params.pantryContext)kitchen.ingredientSearch(params.pantryContext).then(context=>{if(context){setRows(context.inventory);setAssume(context.assumeStaples);setUseSaved(false);}});},[params.pantryContext]);
 const override=new Set(rows.map(row=>foodKey(row.name)));const pantryFoods=(useSaved?saved.data?.stock||[]:[]).filter(row=>!skipped.includes(foodKey(row.name)));const inventory=[...pantryFoods.filter(row=>!override.has(foodKey(row.name))),...rows];
 const key=JSON.stringify({inventory,assume,life:saved.data?.life});const[position,setPosition]=useState({key:'',index:0});const index=position.key===key?position.index:0;
 const load=useCallback(async()=>{const page=inventory.length?await requestJson<Matches>(`${getApiUrl()}/api/catalog/pantry`,{method:'POST',body:JSON.stringify({inventory,life:saved.data?.life,assumeStaples:assume,offset:index*12})}):{matches:[],hasMore:false,limited:false};return {...page,requestKey:`${key}:${index}`};},[key,index,saved.data?.life]);
 const result=useLoad(load);const active=inventory.length>0;
 const current=result.data?.requestKey===`${key}:${index}`&&active?result.data:null;
 const checked=(label:string)=>rows.some(row=>foodKey(row.name)===foodKey(label));
 function toggleIngredient(label:string){try{if(checked(label))setRows(old=>old.filter(row=>foodKey(row.name)!==foodKey(label)));else setRows(old=>ingredientInput(label,old,{amount:details?amount:'',unit:details?unit:''}));setNotice('');}catch(error){setNotice(error instanceof Error?error.message:'Could not use that ingredient.');}}
 function search(){if(inventory.length){setNotice('');result.reload();return;}setNotice('Check an ingredient below, or check a pantry food, matches update automatically.');}
 const ingredientChoices=name.trim().length>=1?searchSuggestions(name,[],8).filter(item=>item.kind==='ingredient'):[];
 const typedChoice=name.trim().length>=2&&!ingredientChoices.some(item=>foodKey(item.label)===foodKey(name))?name.trim():'';

 const ink={color:colors.text,fontFamily:'Figtree_600SemiBold',fontSize:15};const body={color:colors.textMuted,fontFamily:'Figtree_400Regular',fontSize:14,lineHeight:22};
 const input={minHeight:48,paddingHorizontal:14,borderWidth:1,borderColor:colors.line,borderRadius:12,color:colors.text,backgroundColor:colors.surface,fontFamily:'Figtree_400Regular'};
 return <Page title="Cook with what you have" subtitle="Pick the ingredients you have. Matching meals update as you choose.">
  <DiscoveryModes ingredients />
  <View style={{gap:12,padding:20,borderRadius:20,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.line}}>
   <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}><Choice label={useSaved?'Saved pantry selected':'Use saved pantry'} selected={useSaved} onPress={()=>setUseSaved(!useSaved)} /><Pressable accessibilityRole="button" onPress={()=>router.push('/profile/pantry')} style={{minHeight:44,justifyContent:'center'}}><Text style={{...ink,color:colors.accent}}>Manage pantry →</Text></Pressable></View>
   {useSaved&&saved.loading?<Text style={body}>Loading saved ingredients…</Text>:null}
   {useSaved&&saved.error?<Text style={body}>Saved pantry could not load. You can still enter ingredients below.</Text>:null}
   {useSaved&&saved.data&&!saved.data.stock.length&&!rows.length?<Text style={body}>Your pantry is empty. Type an ingredient below, or add food in Manage pantry, matches update automatically.</Text>:null}
   {useSaved&&saved.data?.stock.length?<View style={{gap:8}}><Text style={ink}>Pantry foods in this search</Text>{saved.data.stock.map(item=>{const on=!skipped.includes(foodKey(item.name));return <Pressable key={item.id} accessibilityRole="checkbox" aria-checked={on} accessibilityState={{checked:on}} onPress={()=>setSkipped(old=>on? [...old,foodKey(item.name)] : old.filter(key=>key!==foodKey(item.name)))} style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:10}}><Text style={{color:on?colors.accent:colors.textMuted,fontFamily:'Figtree_700Bold',width:18}}>{on?'✓':'○'}</Text><Text style={ink}>{item.name}</Text></Pressable>;})}</View>:null}
   <Text style={body}>Recipe matches update as you select ingredients.</Text>
   <Text style={ink}>What ingredients do you have?</Text>
   <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}><TextInput accessibilityLabel="Ingredient name" placeholder="Type an ingredient, then check it" placeholderTextColor={colors.textMuted} value={name} onChangeText={setName} maxLength={80} returnKeyType="search" onSubmitEditing={search} style={{...input,flexGrow:2,flexBasis:200}}/>{details?<TextInput accessibilityLabel="Ingredient amount" placeholder="Amount" placeholderTextColor={colors.textMuted} value={amount} onChangeText={setAmount} maxLength={40} style={{...input,flexGrow:1,flexBasis:90}}/>:null}{details?<TextInput accessibilityLabel="Ingredient unit" value={unit} onChangeText={setUnit} placeholder="g, ml, cup, piece" placeholderTextColor={colors.textMuted} maxLength={40} style={{...input,flexGrow:1,flexBasis:120}}/>:null}</View>
   <Text style={body}>Check an ingredient to include it. Uncheck it to leave it out.</Text>
   {rows.map(row=><View key={row.id} style={{flexDirection:'row',alignItems:'center',gap:8,flexWrap:'wrap'}}><Pressable accessibilityRole="checkbox" aria-checked={true} accessibilityState={{checked:true}} onPress={()=>toggleIngredient(row.name)} style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:10,flexGrow:1}}><Text style={{color:colors.accent,fontFamily:'Figtree_700Bold',width:18}}>✓</Text><Text style={ink}>{row.name}</Text></Pressable>{details?<><TextInput accessibilityLabel={`Amount of ${row.name}`} placeholder="Amount" placeholderTextColor={colors.textMuted} keyboardType="decimal-pad" value={String(row.amount||'')} onChangeText={(value)=>setRows(old=>old.map(item=>item.id===row.id?{...item,amount:value.replace(/[^0-9.\/ ]/g,'')}:item))} maxLength={12} style={{...input,width:90}}/><TextInput accessibilityLabel={`Unit for ${row.name}`} placeholder="unit" placeholderTextColor={colors.textMuted} value={String(row.unit||'')} onChangeText={(value)=>setRows(old=>old.map(item=>item.id===row.id?{...item,unit:value}:item))} maxLength={16} style={{...input,width:100}}/></>:null}</View>)}
   {ingredientChoices.filter(item=>!checked(item.label)).map(item=><Pressable key={item.id} accessibilityRole="checkbox" aria-checked={false} accessibilityState={{checked:false}} onPress={()=>toggleIngredient(item.label)} style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:10}}><Text style={{color:colors.textMuted,fontFamily:'Figtree_700Bold',width:18}}>○</Text><Text style={ink}>{item.label}</Text></Pressable>)}
   {typedChoice?<Pressable accessibilityRole="checkbox" aria-checked={false} accessibilityState={{checked:false}} onPress={()=>toggleIngredient(typedChoice)} style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:10}}><Text style={{color:colors.textMuted,fontFamily:'Figtree_700Bold',width:18}}>○</Text><Text style={ink}>{typedChoice}</Text></Pressable>:null}

   <Pressable accessibilityRole="button" accessibilityState={{expanded:details}} onPress={()=>setDetails(!details)} style={{minHeight:44,justifyContent:'center'}}><Text style={{...ink,color:colors.accent}}>{details?'Hide quantity options':'Check quantities (optional)'}</Text></Pressable>
   {!inventory.length&&!name.trim()?<Pressable accessibilityRole="button" onPress={()=>router.push('/profile/pantry')} style={{minHeight:44,justifyContent:'center'}}><Text style={{...ink,color:colors.accent}}>Add items to my pantry →</Text></Pressable>:null}
   {details?<Text style={body}>Amounts are optional for finding recipes. Add quantities to check what is ready to cook. Use g, kg, ml, l, cup, tbsp, tsp, piece, or clove. Package units such as cans need size review. Entered amounts replace saved amounts for the same ingredient. They do not change your saved pantry.</Text>:null}
   <Pressable accessibilityRole="checkbox" aria-checked={assume} accessibilityState={{checked:assume}} onPress={()=>{setAssume(!assume);void kitchen.saveDiscoveryPrefs({assumeStaples:!assume});}} style={{minHeight:44,justifyContent:'center'}}><Text style={ink}>{assume?'✓ ':'○ '}Assume salt, water & basic cooking oil</Text></Pressable>
  </View>
  <Text style={body}>Matches use the published ingredient lists. Missing ingredients and unknown quantities are shown before you cook.</Text>
  {notice?<Text accessibilityLiveRegion="polite" style={body}>{notice}</Text>:null}
  <Status loading={active&&(result.loading||(!result.error&&result.data?.requestKey!==`${key}:${index}`))} error={result.error?'Could not match ingredients. Try again.':''} onRetry={result.reload}>
   {!active?<Text style={body}>Check a pantry food or an ingredient, matches update automatically. You can also use Explore recipes to search by dish name.</Text>:null}
   {active&&result.data?.excluded?<Text style={body}>Your dietary settings excluded {result.data.excluded} recipes. Ingredient checks are not allergy certification.</Text>:null}
   {active&&result.data?.limited?<Text style={body}>Many recipes match. Use precise ingredient names and quantities for a better comparison, or explore the wider recipe catalog.</Text>:null}
   {active&&!result.data?.matches.length?<View style={{gap:8}}><Text style={ink}>No matches for these ingredients yet</Text><Text style={body}>No matching published recipe was found from these ingredients.</Text><Pressable accessibilityRole="button" onPress={()=>router.push('/home/search?mode=all')} style={{minHeight:44,justifyContent:'center'}}><Text style={{...ink,color:colors.accent}}>Browse all published recipes →</Text></Pressable></View>:null}
   {(['ready','check','missing'] as const).map(group=>{const matches=current?.matches.filter(item=>readinessOf(item.readiness).state===group)||[];return matches.length?<View key={group} style={{gap:14}}><Text accessibilityRole="header" style={{color:colors.text,fontFamily:'Figtree_700Bold',fontSize:24}}>{group==='ready'?'Ready to cook':group==='check'?'Check amounts':'Missing ingredients'}</Text>{matches.map(({recipe,readiness})=><View key={recipe.id} style={{gap:10,paddingBottom:16,borderBottomWidth:1,borderColor:colors.line}}><RecipeCard recipe={recipe} href={`/home/recipe/${recipe.id}`} onOpen={async()=>{try{const context=await kitchen.saveIngredientSearch(inventory,assume);router.push(`/home/recipe/${recipe.id}?pantryContext=${context}`);}catch{setNotice('Could not preserve your ingredient selection. Please try again.');}}} note={`${readiness.label} · ${recipe.servings} ${recipe.servings===1?'serving':'servings'}`}/>{[...readiness.missing,...readiness.unknown].map(line=><Text key={`${line.name}:${line.unit}`} style={body}>{line.text}</Text>)}{readiness.assumed.length?<Text style={body}>Assumed by your preference: {readiness.assumed.join(', ')}.</Text>:null}{readiness.missing.length?<Pressable accessibilityRole="button" disabled={busy!==''} onPress={async()=>{setBusy(recipe.id);try{setNotice(await addPantryGroceries(recipe.id,readiness));}catch{setNotice('Could not update your list. Please try again.');}finally{setBusy('');}}} style={{minHeight:44,justifyContent:'center'}}><Text style={{...ink,color:colors.accent}}>{busy===recipe.id?'Adding…':'Add missing amounts to grocery list →'}</Text></Pressable>:null}</View>)}</View>:null;})}
   {active?<ResultPager label="ingredient matches" page={{index,pages:result.data?.hasMore?index+2:index+1,previous:()=>setPosition({key,index:Math.max(0,index-1)}),next:()=>setPosition({key,index:index+1})}}/>:null}
  </Status>
 </Page>;
}
