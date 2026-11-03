import React from 'react';
import {Text,View} from 'react-native';
import {chefApi} from '@/lib/chefApi';
import {Page,Status,useLoad} from '@/features/menu/ui';
import {useTheme} from '@/theme/ThemeProvider';
export default function PhotosScreen(){
 const {colors}=useTheme(); const load=React.useCallback(()=>chefApi.images(''),[]);const {data,error,loading,reload}=useLoad(load);
 const images=(data?.images||[]).filter(image=>image.status==='approved'&&image.url);
 return <Page title="Recipe photo credits" subtitle="Photography sources and credits supplied with recipe images.">
 <Status loading={loading} error={error?'Could not load photo credits.':''} onRetry={reload} empty={!loading&&!error&&!images.length?'No approved recipe photographs are available yet.':''}>
 {images.map(image=><View key={image.id} style={{padding:16,borderBottomWidth:1,borderColor:colors.line,gap:6}}><Text style={{color:colors.text,fontFamily:'Figtree_600SemiBold'}}>{image.dish}</Text><Text style={{color:colors.textMuted}}>{image.attribution||'Credit has not been supplied.'}</Text></View>)}
 </Status></Page>;
}
