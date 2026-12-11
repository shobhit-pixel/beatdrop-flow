import {clamp,mix,random,smooth,type Settings} from '../project'
import type {Analysis,Beat} from '../audio/engine'
export type Pad=Beat&{x:number;y:number;z:number;kind:number;angle:number}
export type Course={pads:Pad[];duration:number;hero:number;meanStrength:number}
export type Pose={x:number;y:number;z:number;index:number;progress:number}
export const BALL=.43

export function buildCourse(analysis:Analysis|null,duration:number,s:Settings):Course{
  const detected=analysis?.beats.length?analysis.beats:analysis?.onset||[]
  let beats=s.rhythm==='onset'?analysis?.onset||[]:detected
  if(s.rhythm==='half') beats=beats.filter((_,i)=>i%2===0)
  const rng=random(s.seed),wild=s.creativity/100
  const phase=rng()*Math.PI*2,phase2=rng()*Math.PI*2
  let y=0,z=0
  const pads=beats.map(b=>({...b,t:b.t+s.offset/1000})).filter(b=>b.t>=0&&b.t<duration).map((b,i,all)=>{
    if(i){
      const dt=b.t-all[i-1].t
      y-=clamp(1.95*dt*dt,.11,1.28)*(1+.13*wild*Math.sin(i*.47))
      z-=3.25+wild*(.32+.31*Math.sin(i*.61))
    }
    const x=(1.30+2.10*wild)*Math.sin(i*.55+phase)+.70*wild*Math.sin(i*1.17+phase2)
    const kind=wild<.20?0:i%12===7?3:(Math.floor(rng()*4)+(i%3===0?1:0))%3
    return {...b,x,y,z,kind,angle:(rng()-.5)*.85}
  })
  const hero=pads.reduce((best,p,i)=>p.t>duration*.58&&p.t<duration*.90&&(best<0||p.s>pads[best].s)?i:best,-1)
  return {pads,duration,hero,meanStrength:pads.reduce((sum,p)=>sum+p.s,0)/Math.max(pads.length,1)}
}
export function nextPad(pads:Pad[],t:number){
  let lo=0,hi=pads.length
  while(lo<hi){
    const mid=(lo+hi)>>1
    if(pads[mid].t<=t)lo=mid+1;else hi=mid
  }
  return lo
}
export function pose(course:Course,t:number):Pose{
  const {pads}=course, i=nextPad(pads,t),a=pads[i-1],b=pads[i]
  if(!a&&!b)return {x:0,y:1,z:0,index:0,progress:0}
  if(!a){
    const u=clamp(t/(b.t||1),0,1),fall=clamp(7*b.t*b.t,.24,2.6)
    return {x:b.x-.55*(1-u)**2,y:b.y+BALL+fall*(1-u*u),z:b.z+2.1*(1-u),index:0,progress:0}
  }
  if(!b)return {x:a.x,y:a.y+BALL+spring(t-a.t),z:a.z,index:i-1,progress:i-1}
  const dt=b.t-a.t,u=clamp((t-a.t)/dt,0,1)
  const height=clamp(4.8*dt*dt,Math.abs(a.y-b.y)/3+.42,3.35)
  return {x:mix(a.x,b.x,u),y:mix(a.y,b.y,u)+BALL+4*height*u*(1-u),z:mix(a.z,b.z,u),index:i-1,progress:i-1+u}
}
export function spring(age:number){
  return age<0||age>1?0:-.19*Math.exp(-6.5*age)*Math.sin(19*age)
}
export function cameraPose(course:Course,t:number,aspect:number,s:Settings){
  const ball=pose(course,t), pace=s.pace/100
  const lead=pose(course,t+.10+.19*pace)
  const lag=pose(course,t-.24)
  const y=(lead.y+lag.y)*.5
  const finale=smooth((t-course.duration*.87)/(course.duration*.13||1))
  const entry=1-smooth(t/Math.min(3,course.duration*.2||1))
  const hero=course.pads[course.hero]
  const focus=hero?Math.exp(-(((t-hero.t)/2.2)**2)):0
  const motion=Math.sin((.115+.20*pace)*t-.65)
  const narrow=clamp((1-aspect)*1.8,0,1)
  return {
    x:mix(lag.x,lead.x,.55)*.62+motion*(1.9+1.6*pace)*(1-.44*narrow),
    y:y+3.55+entry*3.2+finale*4.3-focus*.95,
    z:mix(lag.z,lead.z,.54)+8.6+entry*2.0+finale*2.5+narrow*1.5-focus*1.05,
    tx:mix(ball.x,lead.x,.25),ty:mix(ball.y,y,.32)-.19,
    tz:ball.z-(1.4-narrow*.75),roll:motion*.045*(1-.55*narrow),
    fov:mix(39,55,narrow)
  }
}
