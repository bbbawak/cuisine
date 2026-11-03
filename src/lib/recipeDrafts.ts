import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LibraryRecipe } from '@/lib/library';
export type RecipeDraft = { key:string; ownerId:string; updatedAt:string; recipe:Partial<LibraryRecipe>; editingId?:string; sourceId?:string };
const KEY='cuisine.recipeDrafts.v1';
export async function recipeDrafts(ownerId:string):Promise<RecipeDraft[]>{const raw=await AsyncStorage.getItem(KEY);let rows:RecipeDraft[]=[];try{rows=JSON.parse(raw||'[]');}catch{}return Array.isArray(rows)?rows.filter(row=>row.ownerId===ownerId):[];}
let writes=Promise.resolve();
export function saveRecipeDraft(draft:RecipeDraft){const next=writes.catch(()=>{}).then(async()=>{const raw=await AsyncStorage.getItem(KEY);let all:RecipeDraft[]=[];try{all=JSON.parse(raw||'[]');}catch{}if(!Array.isArray(all))all=[];await AsyncStorage.setItem(KEY,JSON.stringify([draft,...all.filter(row=>row.key!==draft.key||row.ownerId!==draft.ownerId)]));});writes=next;return next;}
export function removeRecipeDraft(key:string,ownerId:string){const next=writes.catch(()=>{}).then(async()=>{const raw=await AsyncStorage.getItem(KEY);const all:RecipeDraft[]=JSON.parse(raw||'[]');await AsyncStorage.setItem(KEY,JSON.stringify(all.filter(row=>row.key!==key||row.ownerId!==ownerId)));});writes=next;return next;}
