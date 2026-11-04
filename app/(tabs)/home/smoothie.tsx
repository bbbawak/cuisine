import React,{useState} from 'react';
import {Text,View} from 'react-native';
import {useRouter} from 'expo-router';
import {Button} from '@/kit/Button';
import {Choice,Page} from '@/features/menu/ui';
import {useTheme} from '@/theme/ThemeProvider';
import {smoothieGuide,SmoothieGuide} from '../../../shared/smoothie-guide';
const FRUIT=['Banana','Mango','Spinach','Peanut butter','Yogurt'];
export default function SmoothieScreen(){
 const {colors}=useTheme();const router=useRouter();
 const [picked,setPicked]=useState<string[]>(['Banana','Mango']),[guide,setGuide]=useState<SmoothieGuide|null>(null),[error,setError]=useState('');
 function toggle(name:string){setPicked(current=>current.includes(name)?current.filter(item=>item!==name):[...current,name]);setGuide(null);setError('');}
 function blend(){try{setGuide(smoothieGuide(picked));setError('');}catch(reason){setError(reason instanceof Error?reason.message:'Choose ingredients for your blend.');}}
 const text={color:colors.text,lineHeight:23};
 return <Page title="Smoothie studio" subtitle="Choose ingredients for a simple blending guide. No account or AI service is needed.">
 <View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{FRUIT.map(name=><Choice key={name} label={name} selected={picked.includes(name)} onPress={()=>toggle(name)}/>)}</View>
 <Button label="Blend" disabled={!picked.length} onPress={blend}/>
 {error?<Text accessibilityRole="alert" style={{color:colors.error,lineHeight:22}}>{error}</Text>:null}
 {guide?<View style={{gap:14,padding:20,borderRadius:20,borderWidth:1,borderColor:colors.line,backgroundColor:colors.surface}}>
 <Text accessibilityRole="header" style={{...text,fontSize:24,fontFamily:'Figtree_700Bold',lineHeight:30}}>{guide.title}</Text>
 <Text style={{color:colors.textMuted}}>About 5 minutes · 2 small servings · Blender needed</Text>
 <Text style={{color:colors.textMuted,lineHeight:22}}>Basic blending guide, not kitchen-tested. Amounts are a starting point; adjust the liquid to the texture you prefer.</Text>
 {guide.allergens.length?<Text style={{color:colors.warning,lineHeight:22}}>Contains {guide.allergens.join(' and ')}. Check packaged ingredient labels and your dietary needs.</Text>:null}
 <Text accessibilityRole="header" style={{...text,fontFamily:'Figtree_700Bold'}}>Ingredients</Text>
 {guide.ingredients.map(item=><Text key={item.name} style={text}>{item.amount} {item.unit} {item.name}{item.prep?' · '+item.prep:''}</Text>)}
 <Text accessibilityRole="header" style={{...text,fontFamily:'Figtree_700Bold'}}>Method</Text>
 {guide.steps.map((step,index)=><Text key={step} style={text}>{index+1}. {step}</Text>)}
 <Button label="Create a private AI smoothie recipe" variant="secondary" onPress={()=>router.push({pathname:'/cookbook/ai-recipe',params:{q:(picked.join(', ')+' smoothie').slice(0,120)}})}/>
 <Text style={{color:colors.textMuted,lineHeight:22}}>AI drafts require an account and stay private for review. You can edit and save your version there.</Text>
 </View>:null}
 </Page>;
}
