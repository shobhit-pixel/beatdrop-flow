export function analyzeAudio(samples, rate) {
  const size=1024, hop=220, count=Math.floor(samples.length/hop), dt=hop/rate;
  const real=new Float32Array(size), imag=new Float32Array(size), window=new Float32Array(size);
  const reverse=new Uint16Array(size), prev=new Float32Array(size/2), cos=new Float32Array(size/2), sin=new Float32Array(size/2);
  const flux=new Float32Array(count), level=new Float32Array(count);
  for(let i=0;i<size;i++){
    window[i]=.5-.5*Math.cos(2*Math.PI*i/(size-1));
    reverse[i]=(reverse[i>>1]>>1)|((i&1)*(size>>1));
    if(i<size/2){cos[i]=Math.cos(-2*Math.PI*i/size);sin[i]=Math.sin(-2*Math.PI*i/size);}
  }
  for(let frame=0;frame<count;frame++){
    const center=frame*hop;
    let energy=0;
    for(let i=0;i<size;i++){
      const value=samples[center+i-size/2]||0;
      real[reverse[i]]=value*window[i]; imag[reverse[i]]=0; energy+=value*value;
    }
    level[frame]=Math.sqrt(energy/size);
    for(let width=2;width<=size;width*=2){
      const half=width/2, step=size/width;
      for(let start=0;start<size;start+=width){
        for(let k=0;k<half;k++){
          const a=start+k,b=a+half,j=k*step;
          const re=real[b]*cos[j]-imag[b]*sin[j], im=real[b]*sin[j]+imag[b]*cos[j];
          real[b]=real[a]-re; imag[b]=imag[a]-im; real[a]+=re; imag[a]+=im;
        }
      }
    }
    for(let k=2;k<340;k++){
      const magnitude=Math.log1p(4*Math.hypot(real[k],imag[k]));
      flux[frame]+=Math.max(0,magnitude-prev[k])*(k<13?2.8:k<70?1:.32);
      prev[k]=magnitude;
    }
  }
  const duration=samples.length/rate, envelope=new Float32Array(count), prefix=new Float64Array(count+1);
  for(let i=0;i<count;i++)prefix[i+1]=prefix[i]+flux[i];
  for(let i=0;i<count;i++){
    const a=Math.max(0,i-14),b=Math.min(count,i+15),mean=(prefix[b]-prefix[a])/(b-a);
    envelope[i]=Math.max(0,flux[i]-mean*1.15)/Math.sqrt(mean+1);
  }
  let maxLevel=0; for(const value of level)maxLevel=Math.max(maxLevel,value);
  const sorted=Float32Array.from(envelope).sort(), threshold=Math.max(.65,(sorted[Math.floor(count*.88)]||0)*.29);
  const peaks=[];
  for(let i=0;i<count;i++){
    if(envelope[i]<threshold || envelope[i]<(envelope[i-1]||0) || envelope[i]<=(envelope[i+1]||0))continue;
    const peak={t:Math.max(0,i*dt+.007),i,s:envelope[i]};
    const last=peaks.at(-1);
    if(last&&i-last.i<8){if(peak.s>last.s)peaks[peaks.length-1]=peak;}else peaks.push(peak);
  }
  const wave=Array.from({length:720},(_,i)=>{
    let value=0;const from=Math.floor(i*count/720),to=Math.max(from+1,Math.floor((i+1)*count/720));
    for(let k=from;k<to;k++)value=Math.max(value,level[k]||0);
    return value/(maxLevel||1);
  });
  const onset=[];
  for(const peak of peaks){
    if(peak.s<threshold*1.25)continue;
    if(onset.length&&peak.t-onset.at(-1).t<.19){if(peak.s>onset.at(-1).s)onset[onset.length-1]=peak;}else onset.push(peak);
  }
  if(peaks.length<4)return {beats:[],onset,wave,bpm:null,steady:false};
  const pulse=new Float32Array(count);
  for(const p of peaks)pulse[p.i]=Math.min(6,Math.sqrt(p.s));
  let power=0;for(const value of pulse)power+=value*value;
  const correlation=new Float32Array(205);
  for(let lag=20;lag<correlation.length;lag++){
    let sum=0;
    for(const p of peaks)if(p.i>=lag)sum+=pulse[p.i]*pulse[p.i-lag];
    correlation[lag]=sum/power;
  }
  const around=i=>Math.max(correlation[i-1]||0,correlation[i]||0,correlation[i+1]||0);
  let lag=50,best=-1;
  for(let i=28;i<=100;i++){
    const bpm=60/(i*dt);
    const score=(correlation[i]+.55*around(i*2)+.15*around(Math.round(i/2)))*(1-.13*Math.abs(Math.log2(bpm/115)));
    if(score>best){best=score;lag=i;}
  }
  // Accent groups can produce stronger harmonics than the underlying beat.
  const cluster=i=>(correlation[i-1]||0)+(correlation[i]||0)+(correlation[i+1]||0);
  const harmonic=lag;
  for(const divisor of [2,3]){
    const shorter=Math.round(harmonic/divisor);
    if(shorter<28||cluster(shorter)<.58*cluster(harmonic))continue;
    lag=[shorter-1,shorter,shorter+1].reduce((a,b)=>correlation[b]>correlation[a]?b:a,shorter);
    break;
  }
  if(best<.065)return {beats:onset,onset,wave,bpm:null,steady:false};
  const period=lag*dt;
  let intervalSum=0,intervalWeight=0;
  for(let i=1;i<peaks.length;i++){
    for(let j=i-1;j>=0;j--){
      const delta=peaks[i].t-peaks[j].t;
      if(delta>period+dt*2.25)break;
      if(Math.abs(delta-period)>dt*2.25)continue;
      const weight=Math.min(peaks[i].s,peaks[j].s);
      intervalWeight+=weight;intervalSum+=delta*weight;
    }
  }
  const nominal=intervalWeight?intervalSum/intervalWeight:period;
  const tolerance=Math.min(.14,nominal*.28);
  const score=new Float32Array(peaks.length), parent=new Int32Array(peaks.length).fill(-1);
  let end=0;
  const strengths=peaks.map(peak=>peak.s).sort((a,b)=>a-b);
  const typical=strengths[Math.floor(strengths.length*.65)];
  for(let i=0;i<peaks.length;i++){
    const reward=Math.min(4,2.2*Math.sqrt(peaks[i].s/typical));
    score[i]=reward;
    for(let j=i-1;j>=0;j--){
      const delta=peaks[i].t-peaks[j].t;
      if(delta>nominal*4+tolerance)break;
      const steps=Math.round(delta/nominal);
      if(steps<1||steps>4||Math.abs(delta-steps*nominal)>tolerance*Math.sqrt(steps))continue;
      const error=(delta-steps*nominal)/(tolerance*Math.sqrt(steps));
      const total=score[j]+reward+1.6-2.8*error**2-.75*(steps-1);
      if(total>score[i]){score[i]=total;parent[i]=j;}
    }
    if(score[i]>score[end])end=i;
  }
  const aligned=[];
  for(let i=end;i>=0;i=parent[i])aligned.push(peaks[i]);
  aligned.reverse();
  const first=peaks[0].t,last=peaks.at(-1).t;
  if(aligned.length<4||aligned.at(-1).t-aligned[0].t<Math.min(last-first,duration)*.65)
    return {beats:onset,onset,wave,bpm:null,steady:false};
  const beats=[aligned[0]];
  for(let i=1;i<aligned.length;i++){
    const a=aligned[i-1],b=aligned[i],steps=Math.max(1,Math.round((b.t-a.t)/nominal));
    for(let step=1;step<steps;step++)beats.push({t:a.t+(b.t-a.t)*step/steps,s:0});
    beats.push(b);
  }
  return {beats,onset,wave,bpm:Math.round(60/nominal),steady:true};
}
