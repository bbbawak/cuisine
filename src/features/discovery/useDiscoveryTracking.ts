import { useEffect, useRef } from 'react';
import { AVPlaybackStatus } from 'expo-av';
import { DiscoveryItem, discoveryEvent } from '@/lib/discovery';
export function useDiscoveryTracking(item:DiscoveryItem|undefined,enabled:boolean,video=false){
  const measurement=useRef({seconds:0,duration:180,position:0,played:false});const active=useRef(enabled);active.current=enabled;
  useEffect(()=>{measurement.current={seconds:0,duration:180,position:0,played:false};if(!item)return;
    const start=Date.now();return()=>{const m=measurement.current;const seconds=video?m.seconds:(enabled?(Date.now()-start)/1000:0);if(seconds>=2)void discoveryEvent(item,'view',Math.min(seconds,180),video?m.duration:20).catch(()=>{});else if(video&&m.played)void discoveryEvent(item,'skip',seconds,m.duration).catch(()=>{});};
  },[item?.id,enabled,video]);
  return (status:AVPlaybackStatus)=>{if(!status.isLoaded)return;const m=measurement.current;const delta=(status.positionMillis-m.position)/1000;if(active.current&&status.isPlaying){m.played=true;if(delta>0&&delta<3)m.seconds+=delta;}m.position=status.positionMillis;m.duration=(status.durationMillis||180000)/1000;};
}
