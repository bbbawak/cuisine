import React, {useState} from 'react';
import {Pressable, Text, View} from 'react-native';
import {Icon, type IconName} from '@/kit/Icon';
import {Sheet} from '@/kit/Sheet';
import {useTheme, type ThemeChoice} from '@/theme/ThemeProvider';

const choices: {value: ThemeChoice; label: string; detail: string; icon: IconName}[] = [
  {value:'dark', label:'Dark', detail:'Obsidian · charcoal and glass', icon:'moon'},
  {value:'light', label:'Light', detail:'Porcelain · soft, neutral paper', icon:'sun'},
  {value:'system', label:'System', detail:'Match your device automatically', icon:'gear'},
];
export function AppearanceControl({label=false}: {label?:boolean}) {
  const {choice, scheme, colors, setChoice}=useTheme();
  const [open,setOpen]=useState(false);
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="Appearance" accessibilityState={{expanded:open}} onPress={()=>setOpen(true)}
      style={{minWidth:44,minHeight:44,flexDirection:'row',alignItems:'center',justifyContent:label?'flex-start':'center',gap:9,borderRadius:14,paddingHorizontal:label?10:0,backgroundColor:label?colors.surfaceSoft:'transparent'}}>
      <Icon name={scheme==='dark'?'moon':'sun'} size={20} color={colors.accent}/>
      {label?<Text style={{fontFamily:'Figtree_600SemiBold',color:colors.text,fontSize:14,flex:1}}>Appearance</Text>:null}
      {label?<Text style={{fontFamily:'Figtree_500Medium',color:colors.textMuted,fontSize:12}}>{choices.find(item=>item.value===choice)?.label}</Text>:null}
    </Pressable>
    <Sheet visible={open} title="Appearance" onClose={()=>setOpen(false)}>
      <Text style={{fontSize:14,color:colors.textMuted,lineHeight:20,paddingHorizontal:8}}>Choose your look. Cuisine remembers it on this device.</Text>
      {choices.map(item=><Pressable key={item.value} accessibilityRole="radio" accessibilityLabel={item.label+' appearance'} accessibilityState={{selected:choice===item.value,checked:choice===item.value}} onPress={()=>setChoice(item.value)}
        style={{minHeight:68,borderRadius:16,padding:12,flexDirection:'row',alignItems:'center',gap:12,backgroundColor:choice===item.value?colors.accentSoft:colors.surface,borderWidth:1,borderColor:choice===item.value?colors.accent:colors.line}}>
        <Icon name={item.icon} color={colors.accent} size={21}/><View style={{flex:1,gap:3}}><Text style={{fontFamily:'Figtree_700Bold',color:colors.text,fontSize:16}}>{item.label}</Text><Text style={{color:colors.textMuted,fontSize:13}}>{item.detail}</Text></View>
        <View accessible={false} style={{width:18,height:18,borderRadius:9,borderWidth:1,borderColor:choice===item.value?colors.accent:colors.line,backgroundColor:choice===item.value?colors.accentFill:colors.surface}}/>
      </Pressable>)}
      <Pressable accessibilityRole="button" accessibilityLabel="Done" onPress={()=>setOpen(false)} style={{minHeight:48,borderRadius:14,backgroundColor:colors.accentFill,alignItems:'center',justifyContent:'center',marginTop:8}}><Text style={{fontFamily:'Figtree_700Bold',color:colors.onAccent,fontSize:15}}>Done</Text></Pressable>
    </Sheet>
  </>;
}
