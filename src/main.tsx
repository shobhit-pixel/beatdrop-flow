import {useCallback,useEffect,useMemo,useRef,useState,type CSSProperties,type ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {analyze,audioContext,decode,Transport,type Analysis} from './audio/engine'
import {demoAudio} from './audio/demo'
import {buildCourse} from './scene/course'
import {makeStage} from './scene/renderer'
import {Preview} from './scene/Preview'
import Timeline,{clock} from './Timeline'
import {clamp,defaults,dimensions,readDraft,saveDraft,sizes,themes,type Settings} from './project'
import './studio.css'

type Track={buffer:AudioBuffer;analysis:Analysis;name:string;file:File|null}
type Trim={start:number;end:number|null}
const fullTrack:Trim={start:0,end:null}
const icons={
  mark:<><path d="M3 17h5l4-11 3 11h6"/><circle cx="12" cy="5" r="1.2" fill="currentColor"/></>,
  upload:<><path d="M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4"/></>,
  play:<path d="m8 5 12 7-12 7z" fill="currentColor" stroke="none"/>,
  pause:<path d="M8 5v14m8-14v14" strokeWidth="3"/>,
  restart:<path d="M4 5v14m15-13L8 12l11 6z"/>,
  download:<path d="M12 4v12m-4-4 4 4 4-4M4 18v2h16v-2"/>,
  expand:<path d="M8 4H4v4m12-4h4v4m-4 12h4v-4M8 20H4v-4"/>,
  shuffle:<path d="M4 7h3l9 10h4m-3-3 3 3-3 3M4 17h3l3-3m4-4 2-3h4m-3-3 3 3-3 3"/>,
  music:<path d="M9 18V5l11-2v13M9 17c-1-2-6-1-6 1s5 3 6 0m11-3c-1-2-6-1-6 1s5 3 6 0"/>,
}
function Icon({name,size=17}:{name:keyof typeof icons;size?:number}){
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>
}
function Panel({title,children}:{title:string;children:ReactNode}){return <section className="panel"><h2>{title}</h2><div className="panel-body">{children}</div></section>}
function Slider({label,value,change,from,to}:{label:string;value:number;change:(n:number)=>void;from:string;to:string}){
  return <label className="slider"><span><b>{label}</b><output>{value}%</output></span><input type="range" min="0" max="100" value={value} onChange={e=>change(Number(e.target.value))}/><span className="slider-ends"><small>{from}</small><small>{to}</small></span></label>
}
function App(){
  const [settings,setSettings]=useState<Settings>(defaults),[trim,setTrim]=useState<Trim>(fullTrack)
  const [track,setTrack]=useState<Track|null>(null),[time,setTime]=useState(0),[playing,setPlaying]=useState(false)
  const [busy,setBusy]=useState(true),[message,setMessage]=useState('Analyzing the demo…')
  const [error,setError]=useState(''),[progress,setProgress]=useState<number|null>(null),[hot,setHot]=useState(false)
  const [restored,setRestored]=useState(false)
  const audioLoad=useRef<AbortController|null>(null),exportTask=useRef<AbortController|null>(null)
  const transport=useRef(new Transport()),input=useRef<HTMLInputElement>(null),preview=useRef<HTMLDivElement>(null)
  const [width,height]=dimensions(settings)
  const duration=track?.buffer.duration||0
  const end=clamp(trim.end??duration,0,duration),start=clamp(trim.start,0,Math.max(0,end-.25))
  const project=useMemo(()=>buildCourse(track?.analysis??null,duration,settings),[track,duration,settings.rhythm,settings.offset,settings.seed,settings.creativity])
  const update=<K extends keyof Settings>(key:K,value:Settings[K])=>setSettings(s=>({...s,[key]:value}))

  const load=useCallback(async(file:File|null,savedTrim:Trim=fullTrack)=>{
    audioLoad.current?.abort()
    const task=new AbortController();audioLoad.current=task
    transport.current.stop();setPlaying(false);setBusy(true);setError('');setMessage('Reading audio…')
    try{
      const buffer=file?await decode(file):demoAudio(audioContext())
      task.signal.throwIfAborted();setMessage('Finding the beat…')
      const result=await analyze(buffer,task.signal)
      task.signal.throwIfAborted()
      const t=clamp(savedTrim.start,0,Math.max(0,buffer.duration-.25))
      setTrack({buffer,analysis:result,name:file?.name||'Clockwork After Hours',file});setTrim(savedTrim)
      setTime(t);transport.current.stop(t);setMessage('')
    }catch(e){
      if(!task.signal.aborted){setError(e instanceof Error?e.message:'Could not load audio.');setMessage('')}
    }finally{if(!task.signal.aborted)setBusy(false)}
  },[])
  useEffect(()=>{
    let cancelled=false
    async function boot(){
      const draft=await readDraft().catch(()=>undefined)
      if(cancelled)return
      if(draft)setSettings({...defaults,...draft.settings})
      await load(draft?.file??null,draft?{start:draft.start,end:draft.end}:fullTrack)
      if(!cancelled)setRestored(true)
    }
    void boot()
    return ()=>{cancelled=true;audioLoad.current?.abort();transport.current.stop()}
  },[load])
  useEffect(()=>{
    if(!restored||!track||busy)return
    const id=setTimeout(()=>{
      void saveDraft({settings,name:track.name,file:track.file,start:trim.start,end:trim.end})
        .catch(()=>setMessage('Local project storage is unavailable for this session.'))
    },650)
    return ()=>clearTimeout(id)
  },[settings,track,trim,restored,busy])
  useEffect(()=>{
    if(!playing)return
    const id=window.setInterval(()=>setTime(clamp(transport.current.time,start,end)),82)
    return ()=>clearInterval(id)
  },[playing,start,end])
  const readPlayTime=useCallback(()=>transport.current.time,[])
  function pause(){
    const paused=clamp(transport.current.time,0,duration)
    transport.current.stop(paused);setPlaying(false);setTime(paused)
  }
  function seek(t:number){
    if(!track||busy||progress!==null)return
    const at=clamp(t,0,duration)
    transport.current.stop(at);setPlaying(false);setTime(at)
  }
  async function toggle(){
    if(!track||busy||progress!==null)return
    if(transport.current.playing){pause();return}
    const at=time<start||time>=end-.035?start:time
    try{
      if(await transport.current.play(track.buffer,at,end,()=>{setPlaying(false);setTime(end)})){
        setTime(at);setPlaying(true)
      }
    }catch{setError('Audio playback is unavailable in this browser.')}
  }
  function changeTrim(edge:'start'|'end',value:number){
    if(!Number.isFinite(value))return
    setTrim(edge==='start'?{...trim,start:clamp(value,0,end-.25)}:{...trim,end:clamp(value,start+.25,duration)})
  }
  async function beginExport(){
    if(!track||busy||progress!==null)return
    pause();setMessage('');setError('');setProgress(0)
    const task=new AbortController();exportTask.current=task
    try{
      const {exportVideo}=await import('./export/video')
      const {blob,ext}=await exportVideo({settings,course:project,source:track.buffer,start,end,signal:task.signal,onProgress:setProgress})
      const url=URL.createObjectURL(blob),link=document.createElement('a')
      link.href=url;link.download='Beatdrop-'+settings.theme+'-'+width+'x'+height+'.'+ext
      link.click();setTimeout(()=>URL.revokeObjectURL(url),60_000)
      setMessage('Export complete · '+ext.toUpperCase()+' · '+width+' × '+height)
    }catch(e){
      if(task.signal.aborted)setMessage('Export cancelled.')
      else setError(e instanceof Error?e.message:'Could not export this video.')
    }finally{exportTask.current=null;setProgress(null)}
  }
  useEffect(()=>{
    const shortcuts=(event:KeyboardEvent)=>{
      const tag=(event.target as HTMLElement).tagName
      if(['INPUT','SELECT','BUTTON','TEXTAREA'].includes(tag)||event.ctrlKey||event.metaKey||event.altKey)return
      if(event.code==='Space'){event.preventDefault();void toggle()}
      if(event.code==='ArrowLeft'||event.code==='ArrowRight'){event.preventDefault();seek((playing?readPlayTime():time)+(event.code==='ArrowRight'?1:-1))}
    }
    document.addEventListener('keydown',shortcuts)
    return ()=>document.removeEventListener('keydown',shortcuts)
  })
  const locked=busy||progress!==null
  return <>
    <header className="topbar"><div className="brand"><span className="brand-icon"><Icon name="mark" size={22}/></span>Beatdrop<span>Flow</span></div><div className="top-actions"><span className="local"><i/> Local workspace</span><button className="button primary" onClick={beginExport} disabled={locked||!project.pads.length}><Icon name="download"/> Export video</button></div></header>
    <main>
      <div className="intro"><div><h1>Music in motion.</h1><p>Turn your track into a continuous, beat-synced 3D film.</p></div><span className="quicktime">SPACE <span>Play / Pause</span></span></div>
      <div className="workspace">
        <aside className="left" aria-label="Audio controls">
          <Panel title="Soundtrack">
            <div className={'drop'+(hot?' hot':'')} onDragOver={e=>{e.preventDefault();if(progress===null)setHot(true)}} onDragLeave={()=>setHot(false)} onDrop={e=>{e.preventDefault();setHot(false);if(progress===null&&e.dataTransfer.files[0])void load(e.dataTransfer.files[0])}}>
              <Icon name="upload" size={25}/><strong>Drop an audio file</strong><small>MP3, WAV, M4A, OGG, FLAC</small>
              <button className="button" disabled={progress!==null} onClick={()=>input.current?.click()}>Choose audio</button>
              <input ref={input} type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.opus" hidden onChange={e=>{const file=e.target.files?.[0];if(file)void load(file);e.target.value=''}}/>
            </div>
            <div className="current-track"><Icon name="music"/><div><strong title={track?.name}>{track?.name||'Analyzing audio'}</strong><small>{duration?clock(duration)+' · '+(track?.file?'Local file':'Built-in demo'):'Please wait'}</small></div></div>
            <button className="button subtle full" onClick={()=>void load(null)} disabled={progress!==null}>Load demo</button>
          </Panel>
          <Panel title="Beat mapping">
            <div className="stats"><div><strong>{track?.analysis.bpm??'—'}</strong><span>Estimated BPM</span></div><div><strong>{project.pads.length||'—'}</strong><span>Landings</span></div></div>
            <label className="field">Landing rhythm<select aria-label="Landing rhythm" value={settings.rhythm} onChange={e=>update('rhythm',e.target.value as Settings['rhythm'])}><option value="beat">Every beat</option><option value="half">Every 2 beats</option><option value="onset">Strong hits</option></select></label>
            <label className="field">Timing offset <span className="number-wrap"><input type="number" aria-label="Timing offset" min="-250" max="250" step="5" value={settings.offset} onChange={e=>update('offset',clamp(Number(e.target.value),-250,250))}/> ms</span></label>
            {track&&!track.analysis.steady&&<small className="muted">Strong hits work well with changing tempos.</small>}
          </Panel>
        </aside>
        <div className="center">
          <section className="panel preview-panel" ref={preview}><div className="bar"><h2>Preview</h2><span className="resolution">{width} × {height}</span><button className="icon-button" title="Fullscreen" aria-label="Fullscreen" onClick={()=>void (document.fullscreenElement?document.exitFullscreen():preview.current?.requestFullscreen())?.catch(()=>setError('Fullscreen is unavailable.'))}><Icon name="expand"/></button></div>
            <Preview course={project} settings={settings} time={time} playing={playing} readPlayTime={readPlayTime}/>
            <div className="transport"><button className="button primary icon-button" aria-label={playing?'Pause':'Play'} title={playing?'Pause':'Play'} disabled={!track||locked} onClick={()=>void toggle()}><Icon name={playing?'pause':'play'}/></button><button className="icon-button" aria-label="Restart at trim start" title="Restart at trim start" disabled={!track||locked} onClick={()=>seek(start)}><Icon name="restart"/></button><code>{clock(time)} <span>/ {clock(duration)}</span></code><span className="transport-label">Continuous camera</span></div>
          </section>
          <section className="panel"><div className="bar"><h2>Beat timeline</h2><span className="muted"><i className="beat-key"/> Landings</span></div>
            <Timeline analysis={track?.analysis??null} course={project} time={time} start={start} end={end} seek={seek} disabled={locked}/>
            <div className="trim"><label>In <input aria-label="Trim in seconds" type="number" min={0} max={Math.max(0,end-.25)} step=".1" value={Number(start.toFixed(2))} disabled={locked} onChange={e=>changeTrim('start',e.target.valueAsNumber)}/></label><label>Out <input aria-label="Trim out seconds" type="number" min={start+.25} max={duration} step=".1" value={Number(end.toFixed(2))} disabled={locked} onChange={e=>changeTrim('end',e.target.valueAsNumber)}/></label><button className="text-button" disabled={locked} onClick={()=>setTrim(fullTrack)}>Reset trim</button><span>{clock(end-start)} selected</span></div>
          </section>
          {(message||error||progress!==null)&&<div className={'feedback'+(error?' error':'')} role="status">{progress!==null?<><strong>Rendering {progress}%</strong><progress max="100" value={progress}/><button className="button" onClick={()=>exportTask.current?.abort()}>Cancel</button></>:error||message}</div>}
        </div>
        <aside className="right" aria-label="Scene and export settings">
          <Panel title="Scene">
            <div className="themes">{Object.entries(themes).map(([key,theme])=><button key={key} className="theme" aria-pressed={key===settings.theme} onClick={()=>update('theme',key as Settings['theme'])}><span style={{'--base':theme.mist,'--metal':theme.metal,'--ball':theme.ball} as CSSProperties}/>{theme.label}</button>)}</div>
            <Slider label="Creativity" value={settings.creativity} from="Orderly" to="Wild" change={n=>update('creativity',n)}/>
            <Slider label="Camera pace" value={settings.pace} from="Calm" to="Energetic" change={n=>update('pace',n)}/>
            <Slider label="Polish" value={settings.polish} from="Lightweight" to="Detailed" change={n=>update('polish',n)}/>
            <button className="button subtle full" onClick={()=>update('seed',crypto.getRandomValues(new Uint32Array(1))[0])}><Icon name="shuffle"/> Shuffle course</button>
          </Panel>
          <Panel title="Output">
            <label className="field">Canvas size<select aria-label="Canvas size" value={settings.size} onChange={e=>update('size',e.target.value as Settings['size'])}>{Object.entries(sizes).map(([key,[name,w,h]])=><option key={key} value={key}>{name}{key==='custom'?'':` · ${w} × ${h}`}</option>)}</select></label>
            {settings.size==='custom'&&<div className="two-cols"><label className="field">Width<input aria-label="Width" type="number" min="256" max="3840" step="2" value={settings.width} onChange={e=>update('width',Number(e.target.value))}/></label><label className="field">Height<input aria-label="Height" type="number" min="256" max="3840" step="2" value={settings.height} onChange={e=>update('height',Number(e.target.value))}/></label></div>}
            <div className="two-cols"><label className="field">Frame rate<select aria-label="Frame rate" value={settings.fps} onChange={e=>update('fps',Number(e.target.value) as Settings['fps'])}><option value="24">24 fps</option><option value="30">30 fps</option><option value="60">60 fps</option></select></label><label className="field">File format<select aria-label="File format" value={settings.format} onChange={e=>update('format',e.target.value as Settings['format'])}><option value="auto">Auto</option><option value="mp4">MP4</option><option value="webm">WebM</option></select></label></div>
          </Panel>
        </aside>
      </div>
    </main>
  </>
}
async function renderPage(){
  document.body.classList.add('render-mode')
  const query=new URLSearchParams(location.search)
  const preset=query.get('size') as Settings['size']|null
  let settings={...defaults,size:preset&&Object.hasOwn(sizes,preset)?preset:defaults.size}
  const stage=makeStage(true)
  document.getElementById('root')!.append(stage.canvas)
  let source=demoAudio(audioContext()),analysis=await analyze(source,new AbortController().signal)
  let course=buildCourse(analysis,source.duration,settings)
  const resize=()=>{const [w,h]=dimensions(settings);stage.resize(w,h)}
  function draw(t:number){
    if(!Number.isFinite(t))throw new TypeError('A finite time is required.')
    stage.draw(course,settings,clamp(t,0,source.duration))
    return stage.canvas
  }
  resize();draw(0)
  Object.assign(window,{beatdrop:{
    info:()=>({width:stage.canvas.width,height:stage.canvas.height,duration:source.duration,webgl:stage.webgl,hero:course.pads[course.hero]?.t??null,beats:course.pads.map(b=>b.t)}),
    setSettings:(s:Partial<Settings>)=>{settings={...settings,...s};course=buildCourse(analysis,source.duration,settings);resize()},
    async loadAudio(bytes:ArrayBuffer){
      const next=await audioContext().decodeAudioData(bytes.slice(0))
      const result=await analyze(next,new AbortController().signal)
      source=next;analysis=result;course=buildCourse(analysis,source.duration,settings)
      draw(0)
    },
    renderFrame:(frame:number,fps=settings.fps)=>draw(frame/fps),
    renderAt:draw
  }})
}
if(new URLSearchParams(location.search).has('render'))void renderPage()
else createRoot(document.getElementById('root')!).render(<App/>)
