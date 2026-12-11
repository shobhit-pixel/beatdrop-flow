export const sizes = {
  landscape: ['Landscape 16:9', 1920, 1080],
  vertical: ['Vertical 9:16', 1080, 1920],
  square: ['Square 1:1', 1080, 1080],
  portrait: ['Portrait 4:5', 1080, 1350],
  classic: ['Classic 4:3', 1440, 1080],
  cinema: ['Ultrawide 21:9', 2520, 1080],
  hd: ['HD 16:9', 1280, 720],
  fourk: ['4K 16:9', 3840, 2160],
  custom: ['Custom', 1920, 1080],
} as const

export const themes = {
  garden: {label:'Glasshouse', fog:'#102727', mist:'#29493f', structure:'#345348', base:'#264238', metal:'#c98c55', ball:'#ffb14b', hit:'#eeff98', key:'#fff0c9', fill:'#8fd8d5'},
  kiln: {label:'Copper Kiln', fog:'#2b1724', mist:'#503137', structure:'#633c36', base:'#3b252b', metal:'#d58e5c', ball:'#f48c64', hit:'#ffcc85', key:'#ffe1b7', fill:'#c394ee'},
  tide: {label:'Midnight Tide', fog:'#151c37', mist:'#203d54', structure:'#34496d', base:'#222f52', metal:'#819ee0', ball:'#f1ac5a', hit:'#a8f6ff', key:'#e5e9ff', fill:'#7bafff'},
} as const

export type Settings = {
  size: keyof typeof sizes; width: number; height: number;
  theme: keyof typeof themes; creativity: number; pace: number; polish: number;
  rhythm: 'beat'|'half'|'onset'; offset: number; seed: number;
  fps: 24|30|60; format:'auto'|'mp4'|'webm';
}
export const defaults: Settings = {size:'landscape',width:1920,height:1080,theme:'garden',creativity:74,pace:50,polish:65,rhythm:'beat',offset:0,seed:2701,fps:30,format:'auto'}
export const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n))
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t
export const smooth=(t:number)=>{ const x=clamp(t,0,1); return x*x*(3-2*x) }
export function random(seed:number) {
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
}
export function dimensions(s:Settings): [number,number] {
  if(s.size!=='custom')return [sizes[s.size][1],sizes[s.size][2]]
  const even=(n:number)=>2*Math.round(clamp(Number.isFinite(n)?n:1080,256,3840)/2)
  let w=even(s.width),h=even(s.height)
  if(w*h>3840*2160){
    const scale=Math.sqrt(3840*2160/(w*h))
    w=2*Math.floor(w*scale/2);h=2*Math.floor(h*scale/2)
  }
  return [w,h]
}
type Draft={settings:Settings;name:string;file:File|null;start:number;end:number|null}
function openDraft():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('beatdrop-flow',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('projects')
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
  })
}
export async function readDraft():Promise<Draft|undefined>{
  const db=await openDraft()
  try{
    return await new Promise((resolve,reject)=>{
      const req=db.transaction('projects').objectStore('projects').get('current')
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
    })
  }finally{db.close()}
}
export async function saveDraft(draft:Draft){
  const db=await openDraft()
  try{
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction('projects','readwrite')
      tx.objectStore('projects').put(draft,'current')
      tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)
    })
  }finally{db.close()}
}
