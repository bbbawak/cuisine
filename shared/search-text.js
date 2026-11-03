import {normalizeSearch} from './search-suggestions.js';
export function foldText(value){return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();}
function near(a,b){if(a===b)return true;if(a.length<4||Math.abs(a.length-b.length)>1)return false;let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=0;i<a.length;i++){const next=[i+1];for(let j=0;j<b.length;j++)next.push(Math.min(next[j]+1,row[j+1]+1,row[j]+(a[i]===b[j]?0:1)));row=next;}return row[b.length]<=1;}
export function matchesText(text,query,foodAliases=false){
 const q=foldText(query);if(!q)return true;
 const match=(hay,needle)=>hay.includes(needle)||needle.split(' ').every(token=>hay.split(' ').some(word=>word.startsWith(token)||near(token,word)));
 return match(foldText(text),q)||(foodAliases&&match(foldText(normalizeSearch(text)),foldText(normalizeSearch(query))));
}
export function suggestText(values,query,foodAliases=false,limit=6){const q=foldText(query);if(!q)return [];return [...new Set(values)].filter(value=>foldText(value)!==q&&matchesText(value,query,foodAliases)).sort((a,b)=>Number(!foldText(a).startsWith(q))-Number(!foldText(b).startsWith(q))||a.localeCompare(b)).slice(0,limit);}
