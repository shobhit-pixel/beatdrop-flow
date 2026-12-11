import {useEffect,useRef} from 'react'
import type {Analysis} from './audio/engine'
import type {Course} from './scene/course'
import {clamp} from './project'

export function clock(t:number){
  const cs=Math.floor(Math.max(0,t)*100+.0001)
  return Math.floor(cs/6000)+':'+String(Math.floor(cs/100)%60).padStart(2,'0')+'.'+String(cs%100).padStart(2,'0')
}
export default function Timeline({analysis,course,time,start,end,seek,disabled}:{
  analysis:Analysis|null;course:Course;time:number;start:number;end:number;seek:(n:number)=>void;disabled:boolean
}){
  const canvas=useRef<HTMLCanvasElement>(null),latest=useRef({analysis,course,start,end})
  latest.current={analysis,course,start,end}
  const span=course.duration||1
  useEffect(()=>{
    const node=canvas.current!
    function draw(){
      const width=node.clientWidth,height=node.clientHeight,dpr=Math.min(devicePixelRatio,2)
      if(!width||!height)return
      node.width=width*dpr;node.height=height*dpr
      const ctx=node.getContext('2d')!,{analysis:a,course:c,start:l,end:r}=latest.current
      const duration=c.duration||1
      ctx.scale(dpr,dpr)
      ctx.fillStyle='#171c1a';ctx.fillRect(0,0,width,height)
      ctx.strokeStyle='#303a34';ctx.beginPath();ctx.moveTo(0,height/2);ctx.lineTo(width,height/2);ctx.stroke()
      const bars=Math.min(720,Math.floor(width/3.4))
      ctx.fillStyle='#668575'
      for(let i=0;a&&i<bars;i++){
        let amp=0
        for(let j=Math.floor(i*720/bars);j<Math.floor((i+1)*720/bars);j++)amp=Math.max(amp,a.wave[j])
        const h=Math.max(2,amp*(height-18))
        ctx.fillRect(i*width/bars,(height-h)/2,1.4,h)
      }
      ctx.fillStyle='#d5f988'
      for(const beat of c.pads){
        ctx.globalAlpha=beat.t>=l&&beat.t<r?.88:.33
        ctx.fillRect(beat.t/duration*width,4,1.4,8)
      }
      ctx.globalAlpha=1
      ctx.fillStyle='#101211a8'
      ctx.fillRect(0,0,l/duration*width,height)
      ctx.fillRect(r/duration*width,0,width,height)
    }
    const observer=new ResizeObserver(draw);observer.observe(node);draw()
    return ()=>observer.disconnect()
  },[analysis,course,start,end])
  return <div className="timeline-strip">
    <div className="ruler" aria-hidden="true">{[0,.25,.5,.75,1].map(t=><span key={t}>{clock(t*course.duration).split('.')[0]}</span>)}</div>
    <div className="waveform"
      onPointerDown={e=>{if(!disabled){e.currentTarget.setPointerCapture(e.pointerId);const box=e.currentTarget.getBoundingClientRect();seek(clamp((e.clientX-box.left)/box.width,0,1)*span)}}}
      onPointerMove={e=>{if(!disabled&&e.currentTarget.hasPointerCapture(e.pointerId)){const box=e.currentTarget.getBoundingClientRect();seek(clamp((e.clientX-box.left)/box.width,0,1)*span)}}}>
      <canvas ref={canvas} aria-hidden="true"/>
      <i className="playhead" style={{left:100*clamp(time/span,0,1)+'%'}}/>
    </div>
    <input className="visually-hidden" aria-label="Playback position" type="range" min={0} max={span} step={.01} value={time} onChange={e=>seek(Number(e.target.value))} disabled={disabled}/>
  </div>
}
