import React,{useState} from 'react';
import {Platform,Pressable,Text,View} from 'react-native';
// Preview server enables this diagnostic explicitly. No axe script is loaded in production.
export function PreviewAccessibility(){
 const [result,setResult]=useState(''),[busy,setBusy]=useState(false);
 if(Platform.OS!=='web'||!document.querySelector('meta[name="chefbuddy-qa"][content="1"]'))return null;
 async function audit(){setBusy(true);try{
 const target=window as any;
 if(!target.axe)await new Promise<void>((resolve,reject)=>{const script=document.createElement('script');script.src='/__qa/axe.min.js';script.onload=()=>resolve();script.onerror=()=>reject(new Error('axe could not load'));document.head.appendChild(script);});
 const report=await target.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});
 setResult(JSON.stringify({url:location.pathname,width:innerWidth,violations:report.violations.map((v:any)=>({id:v.id,impact:v.impact,nodes:v.nodes.map((n:any)=>({target:n.target,summary:n.failureSummary}))}))}));
 }catch(error){setResult(String(error));}finally{setBusy(false);}}
 return <View style={{position:'absolute',right:8,top:8,zIndex:99999,maxWidth:400,maxHeight:250,backgroundColor:'#fff',padding:8,borderWidth:1}}>
 <Pressable accessibilityRole="button" accessibilityLabel="Run preview accessibility audit" disabled={busy} onPress={audit} style={{minHeight:44,justifyContent:'center'}}><Text style={{color:'#111'}}>{busy?'Auditing…':'Run accessibility audit'}</Text></Pressable>
 {result?<Text accessibilityLabel="Accessibility audit results" style={{color:'#111',fontSize:11}}>{result}</Text>:null}
 </View>;
}
