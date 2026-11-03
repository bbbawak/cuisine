import React,{useCallback} from 'react';
import {Text,View} from 'react-native';
import {useRouter} from 'expo-router';
import {Button} from '@/kit/Button';
import {Page,Status,useLoad} from '@/features/menu/ui';
import {feedCall} from '@/lib/feed';
import {useTheme} from '@/theme/ThemeProvider';
type Activity={sampleSize:number;cookStarts:number;recipeSaves:number;recipeOpens:number;cookCompletions:number;window:string};
export default function DiscoveryActivity(){const router=useRouter();const {colors}=useTheme();const load=useCallback(()=>feedCall<Activity>('/discovery/activity'),[]);const {data,error,loading,reload}=useLoad(load);
 return <Page title="From inspiration to cooking" subtitle="Your recent discovery activity. Views alone do not tell the whole story."><Status loading={loading} error={error?'Sign in and try again to see the activity saved to your account.':''} onRetry={reload}>{data?<><View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>{[['Meaningful views',data.sampleSize],['Recipe opens',data.recipeOpens],['Saves',data.recipeSaves],['Cooking starts',data.cookStarts],['Cooking completions',data.cookCompletions]].map(([label,value])=><View key={String(label)} style={{backgroundColor:colors.surface,borderWidth:1,borderColor:colors.line,borderRadius:18,padding:20,minWidth:140,flexGrow:1,gap:6}}><Text style={{color:colors.text,fontFamily:'Fraunces_600SemiBold',fontSize:32}}>{value}</Text><Text style={{color:colors.textMuted}}>{label}</Text></View>)}</View><Text style={{color:colors.textMuted,lineHeight:22}}>{data.window}. This is a bounded activity sample, not a count of unique viewers or a platform conversion rate. Hidden-tab and paused video time are excluded from watch measurements.</Text></>:null}</Status><Button label="Shape or reset my recommendations" onPress={()=>router.push('/home?preferences=1')}/><Button label="Back to Discover" variant="secondary" onPress={()=>router.push('/home')}/></Page>;
}
