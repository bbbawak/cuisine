import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { G, Path, Ellipse } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';

// Decorative line work sits below opaque cards and never intercepts input.
// Drawn in SVG so the same quiet paper treatment works on phones and the web.
export function BotanicalBackdrop() {
  const { colors, scheme } = useTheme();
  return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill,{backgroundColor:colors.background,overflow:'hidden'}]}>
    <Svg aria-hidden={true} focusable={false} width={290} height={540} viewBox="0 0 290 540" style={{position:'absolute',right:-70,top:80,opacity:scheme==='dark'?.055:.045}}>
      <G stroke={colors.accent} strokeWidth={1.4} fill="none" strokeLinecap="round" strokeLinejoin="round" transform="rotate(22 145 270)">
        <Ellipse cx="120" cy="100" rx="32" ry="58"/><Path d="M116 158l-5 240q0 16 9 16t9-16l-5-240M120 44q-43 72 0 112M120 44q43 72 0 112M120 44v112"/>
        <Path d="M205 190v85q0 20 20 20t20-20v-85M218 190v82M232 190v82M222 295l-4 188q0 12 8 12t8-12l-4-188"/>
      </G>
    </Svg>
    <Svg aria-hidden={true} focusable={false} width={270} height={420} viewBox="0 0 270 420" style={{position:'absolute',left:-115,bottom:-70,opacity:scheme==='dark'?.05:.035}}>
      <G stroke={colors.accent} strokeWidth={1.4} fill="none" transform="rotate(-28 130 210)"><Ellipse cx="140" cy="95" rx="40" ry="63"/><Path d="M134 158l-4 208q0 14 10 14t10-14l-4-208M59 68q-30 85 10 110l-5 190q0 12 8 12t8-12l-4-190q38-35 0-110z"/></G>
    </Svg>
  </View>;
}
