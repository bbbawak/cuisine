import * as ImagePicker from 'expo-image-picker';
import { Image, Platform } from 'react-native';

export type Picked = { image: string; bytes: number } | { error: string } | null;

// Prepare an upload-sized copy locally. The selected original is never overwritten.
async function prepare(uri: string, maxBytes: number, dimensions?: { width: number; height: number }): Promise<Picked> {
  const size = dimensions && dimensions.width > 0 && dimensions.height > 0 ? dimensions : await new Promise<{width:number;height:number}>((resolve,reject)=>Image.getSize(uri,(width,height)=>resolve({width,height}),reject));
  const { manipulateAsync, SaveFormat } = await import('expo-image-manipulator');
  for (const [edge, quality] of [[1280,.78],[1080,.64],[960,.5],[800,.38],[640,.28]]) {
    const ratio=Math.min(1,edge/Math.max(size.width,size.height));
    const result=await manipulateAsync(uri,[{resize:{width:Math.max(1,Math.round(size.width*ratio)),height:Math.max(1,Math.round(size.height*ratio))}}],{base64:true,format:SaveFormat.JPEG,compress:quality});
    if(!result.base64)continue;
    const bytes=Math.ceil(result.base64.length*.75);
    if(bytes<=maxBytes)return {image:`data:image/jpeg;base64,${result.base64}`,bytes};
  }
  return {error:'This photo could not be prepared for upload. Try another photo or a smaller crop.'};
}

// `camera: true` asks the device for its camera for this one picture. It is only ever called from a button the cook pressed.
export async function pickPhoto(maxBytes: number, options: { camera?: boolean } = {}): Promise<Picked> {
  try {
    if (Platform.OS === 'web') {
      const file=await new Promise<File|null>(resolve=>{
        const input=document.createElement('input');input.type='file';input.accept='image/jpeg,image/png,image/webp';
        if(options.camera)input.setAttribute('capture','environment');input.style.display='none';input.setAttribute('aria-hidden','true');document.body.appendChild(input);
        let settled=false;const finish=(file:File|null)=>{if(settled)return;settled=true;input.remove();resolve(file);};
        input.onchange=()=>finish(input.files?.[0]||null);
        input.addEventListener('cancel',()=>finish(null),{once:true});input.click();
      });
      if(!file)return null;
      if(!/^image\/(jpeg|png|webp)$/.test(file.type))return {error:'Choose a JPEG, PNG, or WebP photo.'};
      if(file.size>20*1024*1024)return {error:'Choose a photo under 20 MB.'};
      const uri=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=reject;reader.readAsDataURL(file);});
      return await prepare(uri,maxBytes);
    }
    if(options.camera){
      const camera=await ImagePicker.requestCameraPermissionsAsync();
      if(!camera.granted)return {error:'Allow camera access in Settings to take a photo, or choose one from your library.'};
      const shot=await ImagePicker.launchCameraAsync({mediaTypes:ImagePicker.MediaTypeOptions.Images,quality:1,base64:false});
      if(shot.canceled||!shot.assets?.[0])return null;
      const taken=shot.assets[0];return await prepare(taken.uri,maxBytes,{width:taken.width,height:taken.height});
    }
    const permission=await ImagePicker.requestMediaLibraryPermissionsAsync();
    if(!permission.granted)return {error:'Allow photo access in Settings to add a picture.'};
    const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:ImagePicker.MediaTypeOptions.Images,quality:1,base64:false});
    if(result.canceled||!result.assets?.[0])return null;
    const asset=result.assets[0];return await prepare(asset.uri,maxBytes,{width:asset.width,height:asset.height});
  } catch { return {error:'The photo could not be opened. Try another JPEG, PNG, or WebP photo.'}; }
}
