import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon } from '@/kit/Icon';
import { useReduceMotion } from '@/kit/useReduceMotion';

export function IntelligenceSphere({ phase, size = 80 }: { phase:string; size?:number }) {
  const reduce = useReduceMotion();
  const pulse = useRef(new Animated.Value(0)).current;
  const active = ['listening', 'thinking', 'speaking', 'connecting'].includes(phase);
  useEffect(() => {
    pulse.setValue(0);
    if (reduce) return;
    const duration = phase === 'speaking' ? 650 : phase === 'thinking' ? 950 : active ? 1300 : 2800;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue:1, duration, easing:Easing.inOut(Easing.sin), useNativeDriver:true }),
      Animated.timing(pulse, { toValue:0, duration, easing:Easing.inOut(Easing.sin), useNativeDriver:true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [phase, reduce, active, pulse]);
  const scale = pulse.interpolate({ inputRange:[0,1], outputRange:[0.94,active?1.10:1.02] });
  const halo = pulse.interpolate({ inputRange:[0,1], outputRange:[.18,active ? .55 : .30] });
  const turn = pulse.interpolate({ inputRange:[0,1], outputRange:['-22deg','22deg'] });
  const palette: [string,string,string,string] = phase === 'thinking'
    ? ['#F2E4B2','#B8A68D','#4F7468','#122E27']
    : ['#ECF9E6','#BDE6C8','#508D76','#102D25'];
  return <View accessible={false} style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}>
    <Animated.View style={[StyleSheet.absoluteFillObject,{borderRadius:size/2,borderWidth:1,borderColor:'#D8F5BA',opacity:reduce ? .2 : halo,transform:[{scale:reduce?1:scale}]}]}/>
    <View style={{width:size*.89,height:size*.89,borderRadius:size,backgroundColor:'rgba(149,205,171,0.10)',alignItems:'center',justifyContent:'center'}}>
      <Animated.View style={{width:size*.77,height:size*.77,borderRadius:size,overflow:'hidden',transform:[{scale:reduce?1:scale}]}}>
        <LinearGradient colors={palette} start={{x:.12,y:.04}} end={{x:.95,y:1}} style={{flex:1,alignItems:'center',justifyContent:'center'}}>
          <Animated.View style={{position:'absolute',width:size*.82,height:size*.50,borderRadius:size,borderWidth:1,borderColor:'rgba(238,255,234,0.48)',transform:[{rotate:reduce?'0deg':turn}]}}/>
          <Animated.View style={{position:'absolute',width:size*.49,height:size*.82,borderRadius:size,borderWidth:1,borderColor:'rgba(235,255,239,0.30)',transform:[{rotate:reduce?'0deg':turn}]}}/>
          <View style={{position:'absolute',width:size*.54,height:size*.54,borderRadius:size,borderWidth:1,borderColor:'rgba(241,255,239,0.22)'}}/>
          <View style={{position:'absolute',width:size*.37,height:size*.26,borderRadius:size,backgroundColor:'rgba(245,255,239,0.21)',top:size*.06,left:size*.08}}/>
          <Icon name={phase==='thinking'?'sparkle':phase==='speaking'?'sound':'mic'} color="#13382B" size={size*.26} strokeWidth={1.6}/>
        </LinearGradient>
      </Animated.View>
    </View>
  </View>;
}
