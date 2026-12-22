import {feedCall} from '@/lib/feed';
import {getApiUrl} from '@/utils/api';
import {getSessionToken} from '@/lib/session';
import {Platform} from 'react-native';
import {createDurableReelClient} from '../../shared/durable-reel-client';

export type ReelMetadata={text:string;recipeId?:string;recipeRevision?:string;meal?:string;cuisine?:string;minutes?:number};
export type DurableReel={id:string;authorId:string;authorName:string;username:string;text:string;recipeId:string;recipeRevision:string;recipeTitle:string;meal:string;cuisine:string;minutes:number;createdAt:string;playbackPath:string};
export const durableReels=createDurableReelClient({api:(path:string,init?:RequestInit)=>feedCall<any>(path,init)});
export type ReelPreview={uri:string;headers?:Record<string,string>;localObject?:boolean};
export async function privateReelPreview(id:string):Promise<ReelPreview>{
 if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id))throw Error('Invalid reel.');
 const uri=getApiUrl()+'/api/reels/uploads/'+id+'/preview',token=await getSessionToken(uri);
 if(!token)throw Error('Sign in to preview your reel.');
 const headers={Authorization:'Bearer '+token};
 if(Platform.OS!=='web')return {uri,headers};
 const response=await fetch(uri,{headers,redirect:'error',credentials:'omit'});
 if(!response.ok)throw Error('Your private preview is not available yet.');
 const blob=await response.blob();
 if(blob.type!=='video/mp4'||blob.size<16||blob.size>6291456)throw Error('The private preview could not be verified.');
 return {uri:URL.createObjectURL(blob),localObject:true};
}
export function releaseReelPreview(preview:ReelPreview|null){if(preview?.localObject&&Platform.OS==='web')URL.revokeObjectURL(preview.uri);}
