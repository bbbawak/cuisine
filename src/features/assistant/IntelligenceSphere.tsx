import React,{useEffect,useRef} from 'react';
import {Animated,Easing,StyleSheet,View} from 'react-native';
import {LinearGradient} from 'expo-linear-gradient';
import {Icon} from '@/kit/Icon';
import {useReduceMotion} from '@/kit/useReduceMotion';

export function IntelligenceSphere({phase,size=80}:{phase:string;size?:number}){
  const reduce=useReduceMotion(); const pulse=useRef(new Animated.Value(0)).current;
  const active=['listening','thinking','speaking'].includes(phase);
  useEffect(()=>{
    pulse.setValue(0);
    if(reduce||!active)return;
    const duration=phase==='speaking'?650:phase==='thinking'?950:1400;
    const loop=Animated.loop(Animated.sequence([
      Animated.timing(pulse,{toValue:1,duration,easing:Easing.inOut(Easing.sin),useNativeDriver:true}),
      Animated.timing(pulse,{toValue:0,duration,easing:Easing.inOut(Easing.sin),useNativeDriver:true})
    ]));loop.start();return()=>loop.stop();
  },[phase,reduce,active,pulse]);
  const scale=pulse.interpolate({inputRange:[0,1],outputRange:[0.93,1.1]});
  return <View accessible={false} style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}>
    <Animated.View style={[StyleSheet.absoluteFillObject,{borderRadius:size/2,borderWidth:1,borderColor:'#D8F5BA',opacity:active?pulse.interpolate({inputRange:[0,1],outputRange:[0.15,0.55]}):0.15,transform:[{scale}]}]}/>
    <Animated.View style={{width:size*.76,height:size*.76,borderRadius:size,overflow:'hidden',transform:[{scale:active&&!reduce?scale:1}]}}>
      <LinearGradient colors={phase==='thinking'?['#C8A77B','#526A68','#172224']:['#F4F2EC','#A4C3A8','#385C53','#101415']} start={{x:0.1,y:0}} end={{x:0.9,y:1}} style={{flex:1,alignItems:'center',justifyContent:'center'}}>
        <View style={{position:'absolute',width:size*.49,height:size*.49,borderRadius:size,backgroundColor:'rgba(244,242,236,0.10)',top:2,left:4}}/>
        <Icon name={phase==='thinking'?'sparkle':'mic'} color="#102224" size={size*.29} strokeWidth={1.5}/>
      </LinearGradient>
    </Animated.View>
  </View>;
}
