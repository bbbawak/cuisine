import React from 'react';
import {Text,View,useWindowDimensions} from 'react-native';
import {useTheme} from '@/theme/ThemeProvider';

/** Shared destination header; wraps actions below the title on narrow devices. */
export function DestinationHeading({title,detail,children}:{title:string;detail?:string;children?:React.ReactNode}){
  const {colors}=useTheme();const {width}=useWindowDimensions();
  const compact=width<520;
  return <View style={{flexDirection:compact?'column':'row',alignItems:compact?'stretch':'center',justifyContent:'space-between',gap:12,paddingVertical:8}}>
    <View style={{flex:compact?undefined:1,minWidth:0,gap:6}}>
      <Text accessibilityRole="header" style={{color:colors.text,fontFamily:'Fraunces_600SemiBold',fontSize:compact?32:40,lineHeight:compact?38:48,letterSpacing:-0.8}}>{title}</Text>
      {detail?<Text style={{color:colors.textMuted,fontFamily:'Figtree_400Regular',fontSize:15,lineHeight:22}}>{detail}</Text>:null}
    </View>
    {children?<View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>{children}</View>:null}
  </View>;
}
