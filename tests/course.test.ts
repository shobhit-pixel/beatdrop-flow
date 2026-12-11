import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three'
import {defaults,dimensions,sizes} from '../src/project'
import {BALL,buildCourse,cameraPose,pose} from '../src/scene/course'
import type {Analysis} from '../src/audio/engine'

function pulses(bpm:number):Analysis {
  const beats=Array.from({length:Math.floor(21*bpm/60)},(_,i)=>({t:.39+i*60/bpm,s:i%4===0?10:5}))
  return {beats,onset:beats,wave:[],bpm,steady:true}
}
test('every retained beat places the center exactly one ball radius above its pad',()=>{
  for(const bpm of [62,124,190]){
    for(const rhythm of ['beat','half','onset'] as const){
      const c=buildCourse(pulses(bpm),20,{...defaults,offset:55,rhythm})
      assert.ok(c.pads.length>4)
      for(const p of c.pads){
        const b=pose(c,p.t)
        assert.ok(Math.hypot(b.x-p.x,b.y-p.y-BALL,b.z-p.z)<1e-12)
      }
      assert.ok(c.pads.every((p,i)=>i===0||p.y<c.pads[i-1].y&&p.z<c.pads[i-1].z))
    }
  }
})
test('the camera and marble are continuous and the marble stays framed in every preset',()=>{
  const camera=new PerspectiveCamera(),screen=new Vector3()
  for(const bpm of [62,124,190]){
    const c=buildCourse(pulses(bpm),20,defaults)
    for(const key of Object.keys(sizes) as (keyof typeof sizes)[]){
      const [w,h]=dimensions({...defaults,size:key})
      let last:ReturnType<typeof cameraPose>|undefined
      for(let i=0;i<=960;i++){
        const t=i/48,b=pose(c,t),v=cameraPose(c,t,w/h,defaults)
        if(last)assert.ok(Math.hypot(v.x-last.x,v.y-last.y,v.z-last.z)<.65)
        last=v
        camera.aspect=w/h;camera.fov=v.fov
        camera.position.set(v.x,v.y,v.z);camera.lookAt(v.tx,v.ty,v.tz);camera.rotateZ(v.roll)
        camera.updateProjectionMatrix();camera.updateMatrixWorld()
        screen.set(b.x,b.y,b.z).project(camera)
        assert.ok(Math.abs(screen.x)<.75&&Math.abs(screen.y)<.75)
      }
    }
  }
})
test('custom output keeps even dimensions and stays inside the 4K pixel budget',()=>{
  assert.deepEqual(dimensions({...defaults,size:'custom',width:501,height:707}),[502,708])
  const [w,h]=dimensions({...defaults,size:'custom',width:9999,height:9999})
  assert.ok(w%2===0&&h%2===0&&w*h<=3840*2160)
})
