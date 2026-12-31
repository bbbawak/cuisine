import React, { useCallback } from 'react';
import { useRouter, useFocusEffect } from 'expo-router';
import { Text } from 'react-native';
import { Page, Status, GroupRow, useLoad } from '@/features/menu/ui';
import { ResultPager, useResultPage } from '@/kit/ResultPager';
import { kitchen } from '@/lib/kitchen';
import { feedCall, Post, viewerQuery } from '@/lib/feed';
import { studioYou } from '@/lib/studio';
import { useTheme } from '@/theme/ThemeProvider';
// Reviewed reels live in their own store, so a saved id that is not a post is looked up there.
export default function SavedPostsScreen(){const router=useRouter();const {colors}=useTheme();const load=useCallback(async()=>{const you=await studioYou();const ids=await kitchen.savedPosts();return (await Promise.all(ids.map(id=>feedCall<{post:Post}>(`/feed/${id}?${viewerQuery(you)}`).catch(()=>feedCall<{post:Post}>(`/reels/${encodeURIComponent(id)}`)).then(body=>body.post).catch(()=>null)))).filter((post):post is Post=>Boolean(post));},[]);const {data,error,loading,reload}=useLoad(load);useFocusEffect(useCallback(()=>{reload();},[reload]));const page=useResultPage(data||[],12);return <Page title="Saved posts & reels" subtitle="Kitchen moments worth coming back to."><Status loading={loading} error={error?'Saved posts could not load.':''} onRetry={reload}>{data?.length?<>{page.items.map(post=><GroupRow key={post.id} icon={post.video?'play':'chat'} title={post.recipeTitle||post.text||'Kitchen moment'} body={`@${post.username}`} onPress={()=>router.push(post.video?`/shorts?start=${post.id}`:`/challenges/feed?post=${post.id}`)}/>)}<ResultPager page={page} label="posts"/></>:<Text style={{color:colors.textMuted,lineHeight:23}}>Save a post or reel in Community. Only posts you can still access appear here.</Text>}</Status></Page>;}
