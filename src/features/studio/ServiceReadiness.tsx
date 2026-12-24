import React,{useCallback} from 'react';
import {Text,View} from 'react-native';
import {feedCall} from '@/lib/feed';
import {useLoad} from '@/features/menu/ui';
import {useTheme} from '@/theme/ThemeProvider';
export function ServiceReadiness(){const {colors}=useTheme();const load=useCallback(()=>feedCall<{live:{status:string;provider?:string};database:{hosted:boolean}}>('/services/status'),[]);const {data,error}=useLoad(load);return <View style={{padding:14,borderRadius:14,backgroundColor:colors.surfaceSoft,gap:5}}><Text style={{color:data?.live?.status==='ready'?colors.success:colors.textMuted,fontFamily:'Figtree_600SemiBold'}}>{error?'Live service check unavailable':!data?'Checking live video…':!data.live?'Live service status unavailable':data.live.status==='ready'?'Live video ready · '+(data.live.provider||'LiveKit'):data.live.status==='not_configured'?'Live video needs a service connection':'Live video service is temporarily unreachable'}</Text><Text style={{color:colors.textMuted,lineHeight:20}}>Your camera and microphone start off. You choose when to broadcast.</Text></View>;}
