import AnalysisWorker from './worker?worker&inline'
export type Beat={t:number;s:number;i?:number}
export type Analysis={beats:Beat[];onset:Beat[];wave:number[];bpm:number|null;steady:boolean}
let context:AudioContext|undefined
export function audioContext(){
  if(!context){
    try{context=new AudioContext({sampleRate:22050})}
    catch{context=new AudioContext()}
  }
  return context
}
export async function decode(file:File){
  if(file.size>100*1024*1024)throw new Error('Choose an audio file under 100 MB.')
  try{return await audioContext().decodeAudioData(await file.arrayBuffer())}
  catch{throw new Error('This audio could not be decoded. Try MP3, WAV or FLAC.')}
}
export async function analyze(source:AudioBuffer,signal:AbortSignal):Promise<Analysis>{
  if(source.duration<.25||source.duration>1200)throw new Error('Choose audio between 0.25 seconds and 20 minutes.')
  const rate=22050
  let selected=0,loudest=-1
  for(let i=0;i<source.numberOfChannels;i++){
    const data=source.getChannelData(i)
    let power=0
    for(let n=0;n<data.length;n+=53)power+=data[n]*data[n]
    if(power>loudest){loudest=power;selected=i}
  }
  let samples:Float32Array
  if(source.sampleRate===rate){samples=source.getChannelData(selected).slice()}
  else{
    const offline=new OfflineAudioContext(1,Math.ceil(source.duration*rate),rate)
    const node=offline.createBufferSource(),split=offline.createChannelSplitter(source.numberOfChannels)
    node.buffer=source;node.connect(split);split.connect(offline.destination,selected);node.start()
    samples=(await offline.startRendering()).getChannelData(0).slice()
  }
  signal.throwIfAborted()
  return new Promise((resolve,reject)=>{
    const worker=new AnalysisWorker()
    const clean=()=>{worker.terminate();signal.removeEventListener('abort',abort)}
    const abort=()=>{clean();reject(signal.reason)}
    signal.addEventListener('abort',abort,{once:true})
    worker.onmessage=({data})=>{clean();resolve(data)}
    worker.onerror=()=>{clean();reject(new Error('Audio analysis could not finish.'))}
    worker.postMessage({samples,rate},[samples.buffer])
  })
}
export class Transport {
  private source: AudioBufferSourceNode|null=null
  private origin=0
  private anchor=0
  private generation=0
  get playing(){return Boolean(this.source)}
  get time(){return this.source?audioContext().currentTime-this.origin:this.anchor}
  stop(time=this.time){
    this.generation++
    this.anchor=time
    const source=this.source
    this.source=null
    if(source){source.onended=null;source.stop();source.disconnect()}
  }
  async play(buffer:AudioBuffer,start:number,end:number,onEnd:()=>void){
    this.stop(start)
    const generation=this.generation,ctx=audioContext()
    await ctx.resume()
    if(generation!==this.generation)return false
    const node=ctx.createBufferSource()
    node.buffer=buffer;node.connect(ctx.destination)
    this.source=node;this.origin=ctx.currentTime-start
    node.onended=()=>{
      if(this.source!==node)return
      this.source=null;this.anchor=end;node.disconnect();onEnd()
    }
    node.start(0,start,end-start)
    return true
  }
}
