import { feedCall } from './feed';
import { getSessionToken } from '@/lib/session';
import * as ImagePicker from 'expo-image-picker';
import { Platform, Share } from 'react-native';
import { getApiUrl } from '@/utils/api';

export type VideoOptions={start?:number;end?:number;muted?:boolean;look?:'natural'|'warm'|'contrast'};
export type PreparedVideo={url:string;previewUrl?:string;originalUrl?:string};
export const VIDEO_LIMIT = 60 * 1024 * 1024;

// A playable address for a video path the server returned (videos are stored on the API server).
export function videoSource(url: string) {
  return /^https?:/.test(url) ? url : `${getApiUrl()}${url}`;
}

async function chooseVideo(): Promise<Blob | { error: string } | null> {
  if (Platform.OS === 'web') {
    const file = await new Promise<File | null>((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'video/mp4,video/quicktime,video/webm';
      input.style.display='none';document.body.appendChild(input);
      const finish=(file:File|null)=>{input.remove();resolve(file);};
      input.onchange = () => finish(input.files?.[0] || null);
      input.addEventListener('cancel',()=>finish(null),{once:true});
      input.click();
    });
    if (!file) return null;
    if (file.size > VIDEO_LIMIT) return { error: 'That video is over 60 MB. Trim it and try again.' };
    return file;
  }
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return { error: 'Allow photo and video access in Settings to add a video.' };
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Videos, quality: 0.8, videoMaxDuration: 180 });
  if (result.canceled || !result.assets?.[0]) return null;
  const blob = await (await fetch(result.assets[0].uri)).blob();
  if (blob.size > VIDEO_LIMIT) return { error: 'That video is over 60 MB. Trim it and try again.' };
  return blob;
}

// Picks a video and uploads it. The server checks the file itself and answers with its path.
export async function uploadVideo(personId: string, onProgress?:(status:string)=>void,options:VideoOptions={}): Promise<PreparedVideo | { error: string } | null> {
  const chosen = await chooseVideo();
  if (!chosen || 'error' in chosen) return chosen;
  try {
    onProgress?.('Uploading your video…');
    const uploadUrl = `${getApiUrl()}/api/media/videos?personId=${encodeURIComponent(personId)}`;
    const sessionToken = await getSessionToken(uploadUrl);
    const response = await fetch(uploadUrl, {
      method: 'POST',
      headers: { ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}), 'Content-Type': chosen.type || 'application/octet-stream' },
      body: chosen,
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) return { error: body.error || 'The video could not be uploaded.' };
    return await processUploadedVideo(String(body.url),options,onProgress);
  } catch {
    return { error: 'The video could not be uploaded. Check the connection and try again.' };
  }
}

// Uses the system share sheet where there is one, and copies the link otherwise.
export async function shareLink(title: string, path: string): Promise<string> {
  const url = Platform.OS === 'web' && typeof window !== 'undefined' ? `${window.location.origin}${path}` : `chefbuddy://${path.replace(/^\//, '')}`;
  try {
    if (Platform.OS !== 'web') {
      await Share.share({ message: `${title} ${url}`, url, title });
      return '';
    }
    const nav = navigator as Navigator & { share?: (data: { title: string; url: string }) => Promise<void> };
    if (nav.share) {
      try {
        await nav.share({ title, url });
        return '';
      } catch (error) {
        const name = error && typeof error === 'object' && 'name' in error ? String((error as { name?: string }).name) : '';
        if (name === 'AbortError') return '';
      }
    }
    await nav.clipboard.writeText(url);
    return 'Link copied.';
  } catch {
    return '';
  }
}

export async function processUploadedVideo(url:string,options:VideoOptions={},onProgress?:(status:string)=>void):Promise<PreparedVideo|{error:string}>{try{
    const created=await feedCall<{job:{id:string}}>('/media/jobs',{method:'POST',body:JSON.stringify({url,options})});
    for(let attempt=0;attempt<150;attempt++){const {job}=await feedCall<{job:{status:string;url?:string;previewUrl?:string;error?:string}}>(`/media/jobs/${created.job.id}`);if(job.status==='ready'&&job.url)return {url:job.url,previewUrl:job.previewUrl,originalUrl:url};if(job.status==='failed')return {error:job.error||'Video processing failed.'};onProgress?.(job.status==='queued'?'Your video is queued…':'Preparing video for playback…');await new Promise(resolve=>setTimeout(resolve,1000));}
    return {error:'Processing is taking longer than expected. Please try again later.'};
}catch(error){return {error:error instanceof Error?error.message:'Video processing failed.'};}}
