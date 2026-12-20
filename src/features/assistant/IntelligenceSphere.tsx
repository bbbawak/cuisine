import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useReduceMotion } from '@/kit/useReduceMotion';

const palette: Record<string, [string,string,string]> = {
  listening:['#D8F5BA','#65CFBC','#173A38'],
  thinking:['#F9E4A6','#B98F5A','#31332B'],
  speaking:['#E6FFE9','#88D7A6','#215451'],
  paused:['#B8C4CE','#607481','#263339'],
};
export function IntelligenceSphere({phase='idle',size=120}:{phase?:string;size?:number}) {
  const reduce=useReduceMotion();
  const motion=useRef(new Animated.Value(0)).current;
  const active=['listening','thinking','speaking'].includes(phase);
  const colors=palette[phase]||palette.paused;
  useEffect(()=>{
    motion.setValue(0);
    if(reduce||!active)return;
    const duration=phase==='speaking'?650:phase==='thinking'?1000:1700;
    const animation=Animated.loop(Animated.sequence([
      Animated.timing(motion,{toValue:1,duration,easing:Easing.inOut(Easing.sin),useNativeDriver:true}),
      Animated.timing(motion,{toValue:0,duration,easing:Easing.inOut(Easing.sin),useNativeDriver:true})
    ]));
    animation.start();
    return ()=>animation.stop();
  },[phase,active,reduce,motion]);
  return <View accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none" style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}>
    <Animated.View style={{position:'absolute',width:size*0.94,height:size*0.94,borderRadius:size/2,borderWidth:1,borderColor:colors[1],opacity:motion.interpolate({inputRange:[0,1],outputRange:[0.25,0.65]}),transform:[{scale:motion.interpolate({inputRange:[0,1],outputRange:[0.94,1.06]})}]}}/>
    <View style={{position:'absolute',width:size*0.79,height:size*0.79,borderRadius:size/2,borderWidth:1,borderColor:colors[1],opacity:0.50}}/>
    <Animated.View style={{width:size*0.68,height:size*0.68,borderRadius:size/2,overflow:'hidden',transform:[{scale:motion.interpolate({inputRange:[0,1],outputRange:[1,1.07]})}]}}>
      <LinearGradient colors={colors} start={{x:0.25,y:0.05}} end={{x:0.86,y:0.95}} style={{flex:1,borderRadius:size/2,padding:size*0.10}}>
        <View style={{width:size*0.28,height:size*0.19,borderRadius:size/2,backgroundColor:'#FFFFFF',opacity:0.43,transform:[{rotate:'-23deg'}]}}/>
      </LinearGradient>
    </Animated.View>
  </View>;
}
