import {ArrayBufferTarget as MP4Target,Muxer as MP4Muxer} from 'mp4-muxer'
import {ArrayBufferTarget as WebMTarget,Muxer as WebMMuxer} from 'webm-muxer'
import {dimensions,type Settings} from '../project'
import type {Course} from '../scene/course'
import {makeStage} from '../scene/renderer'

const yieldUI=()=>new Promise<void>(resolve=>setTimeout(resolve,0))

async function configure(s:Settings,width:number,height:number){
  if(!globalThis.VideoEncoder||!globalThis.AudioEncoder)throw new Error('Video export needs a current Chrome or Edge browser.')
  const bitrate=Math.min(30_000_000,Math.round(width*height*s.fps*(.064+s.polish*.0015)))
  const candidates=[
    {ext:'mp4' as const,codecs:['avc1.640034','avc1.420033','avc1.42002a'],audio:'mp4a.40.2'},
    {ext:'webm' as const,codecs:['vp09.00.51.08','vp8'],audio:'opus'},
  ].filter(c=>s.format==='auto'||s.format===c.ext)
  for(const {ext,codecs,audio} of candidates){
    const audioConfig:AudioEncoderConfig={codec:audio,sampleRate:48000,numberOfChannels:2,bitrate:160_000}
    if(!await AudioEncoder.isConfigSupported(audioConfig).then(r=>r.supported).catch(()=>false))continue
    for(const codec of codecs){
      const video:VideoEncoderConfig={codec,width,height,bitrate,framerate:s.fps,latencyMode:'quality',hardwareAcceleration:'no-preference'}
      if(ext==='mp4')video.avc={format:'avc'}
      if(await VideoEncoder.isConfigSupported(video).then(r=>r.supported).catch(()=>false))return {ext,video,audio:audioConfig}
    }
  }
  throw new Error('This browser cannot encode the selected format and size. Try WebM, 30 fps, or a smaller canvas.')
}

export async function exportVideo({
  settings,course,source,start,end,signal,onProgress,
}:{
  settings:Settings;course:Course;source:AudioBuffer;start:number;end:number;
  signal:AbortSignal;onProgress:(percent:number)=>void
}){
  const [width,height]=dimensions(settings)
  const config=await configure(settings,width,height)
  const duration=end-start
  if(duration*(config.video.bitrate??5_000_000)/8>650_000_000)throw new Error('This export could exceed browser memory. Trim the range or lower the resolution or FPS.')
  signal.throwIfAborted()
  const target=config.ext==='mp4'?new MP4Target():new WebMTarget()
  const muxer=config.ext==='mp4'
    ?new MP4Muxer({target:target as MP4Target,video:{codec:'avc',width,height},audio:{codec:'aac',numberOfChannels:2,sampleRate:48000},fastStart:'in-memory',firstTimestampBehavior:'offset'})
    :new WebMMuxer({target:target as WebMTarget,video:{codec:config.video.codec==='vp8'?'V_VP8':'V_VP9',width,height,frameRate:settings.fps},audio:{codec:'A_OPUS',numberOfChannels:2,sampleRate:48000},firstTimestampBehavior:'offset'})
  let failure:DOMException|Error|undefined
  const failed=(e:DOMException|Error)=>{failure=e}
  const audioEncoder=new AudioEncoder({output:(chunk,metadata)=>{try{muxer.addAudioChunk(chunk,metadata)}catch(e){failed(e as Error)}},error:failed})
  const videoEncoder=new VideoEncoder({output:(chunk,metadata)=>{try{muxer.addVideoChunk(chunk,metadata)}catch(e){failed(e as Error)}},error:failed})
  let stage:ReturnType<typeof makeStage>|null=null
  const check=()=>{signal.throwIfAborted();if(failure)throw failure}
  try{
    audioEncoder.configure(config.audio);videoEncoder.configure(config.video)
    stage=makeStage(true)
    if(!stage.webgl)throw new Error('Full 3D export needs WebGL 2. Enable graphics acceleration in Chrome or Edge.')
    stage.resize(width,height)
    const fps=settings.fps,frameCount=Math.max(1,Math.ceil(duration*fps))
    const offline=new OfflineAudioContext(2,Math.max(1,Math.round(duration*48000)),48000)
    const node=offline.createBufferSource();node.buffer=source;node.connect(offline.destination);node.start(0,start,duration)
    const audio=await offline.startRendering()
    const left=audio.getChannelData(0),right=audio.getChannelData(1)
    const audioChunk=960
    let audioIndex=0
    function writeAudio(until:number){
      while(audioIndex<until&&audioIndex<left.length){
        const n=Math.min(audioChunk,left.length-audioIndex)
        const data=new Float32Array(n*2)
        data.set(left.subarray(audioIndex,audioIndex+n))
        data.set(right.subarray(audioIndex,audioIndex+n),n)
        const input=new AudioData({format:'f32-planar',sampleRate:48000,numberOfFrames:n,numberOfChannels:2,timestamp:Math.round(audioIndex*1e6/48000),data})
        try{audioEncoder.encode(input)}finally{input.close()}
        audioIndex+=n
      }
    }
    for(let i=0;i<frameCount;i++){
      check()
      stage.draw(course,settings,start+i/fps)
      const timestamp=Math.round(i*1e6/fps)
      const next=Math.min(Math.round((i+1)*1e6/fps),Math.round(duration*1e6))
      const frame=new VideoFrame(stage.canvas,{timestamp,duration:Math.max(1,next-timestamp)})
      try{videoEncoder.encode(frame,{keyFrame:i%(fps*2)===0})}finally{frame.close()}
      writeAudio(Math.round((i+1)*48000/fps))
      while(videoEncoder.encodeQueueSize>8||audioEncoder.encodeQueueSize>40){await yieldUI();check()}
      if(i%3===0){onProgress(Math.round(98*(i+1)/frameCount));await yieldUI()}
    }
    writeAudio(left.length)
    await Promise.all([videoEncoder.flush(),audioEncoder.flush()])
    check();muxer.finalize();onProgress(100)
    return {blob:new Blob([target.buffer!],{type:'video/'+config.ext}),ext:config.ext}
  }finally{
    if(videoEncoder.state!=='closed')videoEncoder.close()
    if(audioEncoder.state!=='closed')audioEncoder.close()
    stage?.dispose()
  }
}
