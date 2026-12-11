function rng(seed: number){
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
export function demoAudio(audio: AudioContext){
  const demoDuration=20;
  const rate=22050, output=audio.createBuffer(1,rate*demoDuration,rate), data=output.getChannelData(0), random=rng(8102);
  const notes=[45,48,52,55,48,52,55,59,41,45,48,52,43,47,50,55];
  function voice(time:number,len:number,fn:(t:number)=>number){
    const offset=Math.round(time*rate),end=Math.min(data.length,offset+Math.ceil(len*rate));
    for(let i=offset;i<end;i++)data[i]+=fn((i-offset)/rate);
  }
  for(let beat=0;beat<40;beat++){
    const time=.42+beat*.484, accent=beat%4===0, freq=440*2**((notes[beat%notes.length]-69)/12);
    voice(time,.28,t=>Math.sin(2*Math.PI*(49*t+6*(1-Math.exp(-t*28))))*Math.exp(-t*21)*Math.min(1,t*520)*(accent?.49:.32));
    voice(time,.85,t=>(Math.sin(2*Math.PI*freq*t)+.27*Math.sin(2*Math.PI*freq*2.002*t))*Math.exp(-t*5)*Math.min(1,t*140)*.19);
    if(beat%2===1)voice(time,.18,t=>(random()*2-1)*Math.exp(-t*27)*.14);
    voice(time+.242,.11,t=>(random()*2-1)*Math.exp(-t*45)*.08);
    if(accent)voice(time,1.45,t=>Math.sin(2*Math.PI*freq/2*t)*Math.exp(-t*3)*Math.min(1,t*30)*.12);
  }
  return output;
}
