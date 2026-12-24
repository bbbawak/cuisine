import React from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Sheet } from '@/kit/Sheet';
import { useTheme } from '@/theme/ThemeProvider';
import { feedCall } from '@/lib/feed';

type Contact={id:string;name:string;username?:string};
type Message={id:string;fromId:string;fromName:string;toId:string;toName:string;body:string;at:number};
type Inbox={personId:string;contacts:Contact[];messages:Message[]};
const uuid=()=>globalThis.crypto?.randomUUID?.()||'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.floor(Math.random()*16);return(c==='x'?r:(r&3)|8).toString(16);});

export function CommunityMessages({personId,onClose}:{personId:string;onClose:()=>void}) {
 const {colors:c}=useTheme();
 const [inbox,setInbox]=React.useState<Inbox|null>(null);
 const [peer,setPeer]=React.useState('');
 const [draft,setDraft]=React.useState('');
 const [error,setError]=React.useState('');
 const [busy,setBusy]=React.useState(false);
 const [sending,setSending]=React.useState(false);
 const active=React.useRef(true), generation=React.useRef(0), sendLock=React.useRef(false);
 const retry=React.useRef<{peer:string;body:string;requestId:string}|null>(null);
 const reload=React.useCallback(async()=>{
  const current=++generation.current;
  setBusy(true);setError('');
  try{const response=await feedCall<Inbox>('/community/messages');
   if(active.current&&current===generation.current&&response.personId===personId)setInbox(response);
  }catch(e){if(active.current&&current===generation.current)setError(e instanceof Error?e.message:'Could not refresh your inbox.');}
  finally{if(active.current&&current===generation.current)setBusy(false);}
 },[personId]);
 React.useEffect(()=>{active.current=true;void reload();return()=>{active.current=false;generation.current++;};},[reload]);
 const contacts=new Map<string,Contact>((inbox?.contacts||[]).map(x=>[x.id,x]));
 for(const m of inbox?.messages||[]){const other=m.fromId===personId?{id:m.toId,name:m.toName}:{id:m.fromId,name:m.fromName};if(other.id!==personId&&!contacts.has(other.id))contacts.set(other.id,other);}
 const selected=contacts.get(peer), allowed=Boolean(inbox?.contacts.some(x=>x.id===peer));
 const history=(inbox?.messages||[]).filter(x=>(x.fromId===peer&&x.toId===personId)||(x.toId===peer&&x.fromId===personId)).slice().reverse();
 const send=async()=>{
  const body=draft.trim();if(!allowed||!body||sendLock.current)return;
  const id=retry.current?.peer===peer&&retry.current.body===body?retry.current.requestId:uuid();
  retry.current={peer,body,requestId:id};sendLock.current=true;setSending(true);setError('');
  try{const response=await feedCall<{personId:string;message:Message}>('/community/messages',{method:'POST',body:JSON.stringify({personId,toId:peer,body,requestId:id})});
   if(active.current&&response.personId===personId){setDraft('');retry.current=null;setInbox(prev=>prev?{...prev,messages:[response.message,...prev.messages.filter(m=>m.id!==response.message.id)]}:prev);await reload();}
  }catch(e){if(active.current)setError(e instanceof Error?e.message:'Message not sent. Try again.');}
  finally{sendLock.current=false;if(active.current)setSending(false);}
 };
 const label={color:c.text,fontFamily:'Figtree_600SemiBold',fontSize:15};
 const muted={color:c.textMuted,fontFamily:'Figtree_500Medium',fontSize:13};
 return <Sheet visible onClose={onClose} title={selected?selected.name:'Messages'} scrollKey={peer?history.length:undefined}>
   <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:8}}>
    {peer?<Pressable accessibilityRole="button" onPress={()=>{setPeer('');setDraft('');retry.current=null;}} disabled={sending} style={{padding:8}}><Text style={{...label,color:c.accent}}>‹ Conversations</Text></Pressable>:<Text style={muted}>Private conversations</Text>}
    <Pressable accessibilityRole="button" disabled={busy||sending} onPress={()=>void reload()} style={{padding:8}}><Text style={{...label,color:c.accent}}>{busy?'Refreshing…':'Refresh'}</Text></Pressable>
   </View>
   {error?<Text accessibilityRole="alert" style={{color:c.error,padding:8}}>{error}</Text>:null}
   {!peer?<>{[...contacts.values()].map(contact=><Pressable key={contact.id} accessibilityRole="button" onPress={()=>setPeer(contact.id)} style={{backgroundColor:c.surfaceSoft,borderRadius:18,padding:16,marginBottom:8}}>
     <Text style={label}>{contact.name}</Text><Text style={muted}>{contact.username?'@'+contact.username:'Conversation'}</Text>
    </Pressable>)}{!contacts.size&&!busy?<Text style={{...muted,padding:14}}>Follow a cook who follows you back to start a private conversation.</Text>:null}</>:
    <>{history.map(m=><View key={m.id} style={{alignSelf:m.fromId===personId?'flex-end':'flex-start',maxWidth:'84%',backgroundColor:m.fromId===personId?c.accentFill:c.surfaceSoft,padding:12,borderRadius:18,marginBottom:8}}>
     <Text style={{color:m.fromId===personId?c.onAccent:c.text,fontSize:15,lineHeight:22}}>{m.body}</Text><Text style={{color:m.fromId===personId?c.onAccent:c.textMuted,fontSize:11,marginTop:4}}>{new Date(m.at).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}</Text></View>)}
     {!history.length?<Text style={{...muted,padding:14}}>Start the conversation with a friendly note.</Text>:null}
     {!allowed?<Text style={muted}>You can read this history. Both cooks must follow each other to send a new message.</Text>:null}
     {allowed?<View style={{marginTop:12,gap:8}}><TextInput accessibilityLabel="Write a private message" multiline maxLength={280} editable={!sending} value={draft} onChangeText={setDraft} placeholder="Write a message…" placeholderTextColor={c.textMuted} style={{color:c.text,backgroundColor:c.surfaceSoft,borderRadius:14,padding:12,minHeight:64,borderColor:c.line,borderWidth:1}}/><Pressable accessibilityRole="button" accessibilityLabel="Send message" disabled={!draft.trim()||sending} onPress={()=>void send()} style={{backgroundColor:c.accentFill,borderRadius:14,padding:14,alignItems:'center',opacity:!draft.trim()||sending ? 0.5 : 1}}><Text style={{...label,color:c.onAccent}}>{sending?'Sending…':'Send message'}</Text></Pressable></View>:null}
    </>}
 </Sheet>;
}
