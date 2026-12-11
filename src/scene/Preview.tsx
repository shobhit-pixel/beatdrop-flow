import {useEffect,useRef,useState} from 'react'
import {dimensions,type Settings} from '../project'
import type {Course} from './course'
import {makeStage} from './renderer'
export function Preview({course,settings,time,playing,readPlayTime}:{course:Course;settings:Settings;time:number;playing:boolean;readPlayTime:()=>number}){
  const host=useRef<HTMLDivElement>(null), latest=useRef({course,settings,time,readPlayTime})
  const stage=useRef<ReturnType<typeof makeStage>|null>(null)
  const [mode,setMode]=useState<'webgl'|'compat'|'error'>('webgl')
  latest.current={course,settings,time,readPlayTime}
  useEffect(()=>{
    if(!host.current)return
    const node=host.current
    let view:ReturnType<typeof makeStage>
    try{view=makeStage()}catch{setMode('error');return}
    stage.current=view;node.prepend(view.canvas)
    if(!view.webgl)setMode('compat')
    const lost=(e:Event)=>{e.preventDefault();setMode('error')}
    view.canvas.addEventListener('webglcontextlost',lost)
    const ro=new ResizeObserver(([rect])=>{
      const {width,height}=rect.contentRect
      if(!width||!height)return
      view.resize(Math.round(width),Math.round(height),Math.min(1.4,devicePixelRatio))
      view.draw(latest.current.course,latest.current.settings,latest.current.time)
    })
    ro.observe(node)
    return ()=>{ro.disconnect();view.canvas.removeEventListener('webglcontextlost',lost);view.canvas.remove();view.dispose();stage.current=null}
  },[])
  useEffect(()=>{
    if(!playing)return
    let frame=0
    const animate=()=>{
      const state=latest.current
      stage.current?.draw(state.course,state.settings,state.readPlayTime())
      frame=requestAnimationFrame(animate)
    }
    frame=requestAnimationFrame(animate)
    return ()=>cancelAnimationFrame(frame)
  },[playing])
  useEffect(()=>{if(!playing)stage.current?.draw(course,settings,time)},[course,settings,playing,time])
  const [width,height]=dimensions(settings)
  return <div className="stage-well">
    <div ref={host} className="stage" style={{'--frame-ratio':width/height} as React.CSSProperties} data-ratio={width/height<1?'tall':'wide'}>
      {mode==='compat'&&<span className="compat">Compatibility preview</span>}
      {mode==='error'&&<div className="stage-error">3D preview unavailable. Check graphics acceleration and reload.</div>}
    </div>
  </div>
}
