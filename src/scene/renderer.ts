import * as T from 'three'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {clamp,random,themes,type Settings} from '../project'
import {BALL,cameraPose,pose,spring,type Course} from './course'

export interface Stage {
  canvas:HTMLCanvasElement
  webgl:boolean
  resize(width:number,height:number,scale?:number):void
  draw(course:Course,settings:Settings,time:number):void
  dispose():void
}
const displayRadius=1.13
export function makeStage(render=false):Stage{
  const probe=document.createElement('canvas')
  const context=probe.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'})
  if(!context)return compatibilityStage()
  const gl=new T.WebGLRenderer({canvas:probe,context,antialias:true,preserveDrawingBuffer:render})
  gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=1.12
  gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFShadowMap
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(42,16/9,.2,90)
  scene.background=new T.Color()
  scene.fog=new T.FogExp2('#191e2e',.044)
  const room=new RoomEnvironment(), pmrem=new T.PMREMGenerator(gl), env=pmrem.fromScene(room,.08)
  scene.environment=env.texture;scene.environmentIntensity=.74
  pmrem.dispose();room.dispose()
  const target=new T.Object3D();scene.add(target)
  const key=new T.DirectionalLight('#ffffff',3.5),fill=new T.DirectionalLight('#ffffff',1.22),rim=new T.DirectionalLight('#dcffdf',2.9)
  for(const light of [key,fill,rim]){scene.add(light);light.target=target}
  key.castShadow=true;key.shadow.mapSize.set(1024,1024)
  Object.assign(key.shadow.camera,{left:-8,right:8,bottom:-8,top:8,near:2,far:28})
  key.shadow.normalBias=.028;key.shadow.bias=-.00032
  scene.add(new T.HemisphereLight('#cad4ef','#373342',.58))
  const material=(c:string,m:number,r:number,clear=.12)=>new T.MeshPhysicalMaterial({color:c,metalness:m,roughness:r,clearcoat:clear})
  const casing=material('#364541',.51,.43),stem=material('#55595d',.69,.34)
  const metal=material('#cc9d65',.83,.29,.21), rail=material('#5c6a54',.41,.52)
  const ballMat=material('#edb45c',.37,.21,.85)
  const porcelain=material('#f8e7cf',.08,.31,.38),black=material('#262321',.29,.48)
  const mesh=<M extends T.Material>(parent:T.Object3D,geometry:T.BufferGeometry,mat:M,shadow=false)=>{
    const m=new T.Mesh(geometry,mat);parent.add(m);m.castShadow=shadow;m.receiveShadow=true;return m
  }
  const cyl=(r:number,b:number,h:number,n=32)=>new T.CylinderGeometry(r,b,h,n)
  const tor=(r:number,t:number,segments=48)=>new T.TorusGeometry(r,t,8,segments)
  function merged(parts:T.BufferGeometry[]){
    const out=mergeGeometries(parts)!
    parts.forEach(p=>p.dispose());return out
  }
  function flatRing(r:number,t:number,y:number){
    return tor(r,t).rotateX(Math.PI/2).translate(0,y,0)
  }
  const lower=merged([cyl(1.16,.77,.49).translate(0,-.34,0),cyl(.46,.62,.24,12).translate(0,-.9,0),cyl(.22,.31,.8,12).translate(0,-1.18,0)])
  const fasteners=merged(Array.from({length:8},(_,i)=>{
    const phase=i*Math.PI/4;return cyl(.044,.044,.045,6).translate(Math.sin(phase)*1.025,-.006,Math.cos(phase)*1.025)
  }))
  const topShape=[32,6,8,32].map(n=>cyl(displayRadius,displayRadius,.13,n).translate(0,-.065,0))
  const faceRings=[flatRing(.91,.018,.003),flatRing(.79,.018,.003),flatRing(.87,.018,.003),flatRing(.92,.022,.003)]
  const springs=merged(Array.from({length:4},(_,i)=>flatRing(.33,.042,-.69-i*.14)))
  const shellFins=merged(Array.from({length:7},(_,i)=>{
    const angle=i*Math.PI/3.5
    return new T.BoxGeometry(.12,.47,.18).translate(0,-.53,.89).rotateY(angle)
  }))
  const ringGeo=new T.RingGeometry(.96,1,48).rotateX(-Math.PI/2)
  const pads=Array.from({length:20},()=>{
    const group=new T.Group(),cap=new T.Group()
    scene.add(group);group.add(cap)
    mesh(group,lower,casing,true);mesh(group,springs,stem);mesh(group,shellFins,stem)
    const topMat=material('#344839',.4,.31,.29)
    const top=mesh(cap,topShape[0],topMat,true)
    mesh(cap,fasteners,metal)
    const rim=mesh(cap,faceRings[0],metal,true)
    const ring=mesh(group,ringGeo,new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide}))
    return {group,cap,top,rim,ring}
  })
  const ball=new T.Group(),rotor=new T.Group();scene.add(ball);ball.add(rotor)
  mesh(rotor,new T.SphereGeometry(BALL,36,24),ballMat,true)
  mesh(rotor,tor(BALL*.992,.012,44),porcelain).rotation.x=Math.PI/2
  const emblem=new T.Group();ball.add(emblem)
  mesh(emblem,cyl(.128,.14,.026,24),porcelain).rotateX(Math.PI/2)
  const eyes=new T.SphereGeometry(.017,10,8)
  mesh(emblem,eyes,black).position.set(-.044,.025,.021)
  mesh(emblem,eyes,black).position.set(.044,.025,.021)
  mesh(emblem,new T.TorusGeometry(.026,.006,6,12,Math.PI),black).position.set(0,-.022,.024)
  const bead=new T.SphereGeometry(.12,12,8)
  const tail=Array.from({length:8},()=>mesh(scene,bead,new T.MeshBasicMaterial({transparent:true,depthWrite:false})))

  const petal=merged([new T.BoxGeometry(.39,.075,1.07),cyl(.20,.20,.07,24).translate(0,0,.53)])
  const halo=new T.Group();scene.add(halo)
  mesh(halo,flatRing(2.14,.076,-.22),metal,true)
  const petals=Array.from({length:12},(_,i)=>{
    const phase=i*Math.PI/6,h=new T.Group();halo.add(h)
    h.position.set(2.0*Math.sin(phase),-.19,2.0*Math.cos(phase));h.rotation.y=phase
    mesh(h,cyl(.13,.20,.58,8),stem).position.y=-.22
    const plate=mesh(h,petal,metal,true);plate.position.set(0,.13,.46)
    return plate
  })
  const arches=Array.from({length:8},()=>{
    const group=new T.Group();scene.add(group)
    const ribs=merged([
      tor(7.45,.14,72),tor(7.68,.065,72),
      ...Array.from({length:8},(_,j)=>new T.BoxGeometry(.22,.67,.43).translate(0,7.48,0).rotateZ(j*Math.PI/4)),
    ])
    mesh(group,ribs,rail)
    return group
  })
  const bed=cyl(1.04,.58,.31,10)
  const leaf=new T.SphereGeometry(1,10,6)
  const budGeo=new T.IcosahedronGeometry(.238,1)
  const crystal=material('#8cc9ad',.32,.29,.48)
  const seedLights=Array.from({length:9},()=>{
    const group=new T.Group();scene.add(group)
    const blooms:T.Mesh<T.BufferGeometry,T.MeshPhysicalMaterial>[]=[]
    const boughs:T.Group[]=[]
    for(const side of [-1,1]){
      const branch=new T.Group();group.add(branch);boughs.push(branch)
      const x=side*5.1
      branch.position.set(x,-2.55,-2.75)
      mesh(branch,bed,casing,true)
      const rods:T.BufferGeometry[]=[],leafForms:T.BufferGeometry[]=[]
      const seed=random(side<0?71:93)
      for(let j=0;j<6;j++){
        const place=(j-2.5)*.37, high=1.3+j*.28, bias=(seed()-.5)*1.2
        const curve=new T.CubicBezierCurve3(
          new T.Vector3(place,0,-(j%2)*.35),new T.Vector3(place+.18*side,.55,-.10),
          new T.Vector3(place+bias*.8,high*.73,.18),new T.Vector3(place+bias,high,.25+(j%3)*.18)
        )
        rods.push(new T.TubeGeometry(curve,9,.035,5,false))
        for(let k=1;k<=2;k++){
          const pos=curve.getPoint(.38+k*.16),ellipse=leaf.clone().scale(.12,.55,.075)
          leafForms.push(ellipse.rotateZ(side*(k===1?.78:-.84)).translate(pos.x+side*(k===1?-.15:.15),pos.y,pos.z))
        }
        if(j%2===0){
          const lamp=mesh(branch,budGeo,crystal.clone())
          lamp.position.copy(curve.getPoint(1));lamp.scale.set(.72,1.31,.82);blooms.push(lamp)
        }
      }
      mesh(branch,merged(rods),metal);mesh(branch,merged(leafForms),stem)
    }
    return {group,blooms,boughs}
  })
  leaf.dispose()
  const dustGeo=new T.BufferGeometry(),d=new Float32Array(690),rng=random(411)
  for(let i=0;i<d.length;i+=3){d[i]=(rng()-.5)*17;d[i+1]=(rng()-.48)*15;d[i+2]=(rng()-.5)*64}
  dustGeo.setAttribute('position',new T.BufferAttribute(d,3))
  const dust=new T.Points(dustGeo,new T.PointsMaterial({color:'#f1dab1',size:.035,transparent:true,opacity:.43}));scene.add(dust)
  const face=new T.Vector3()
  const color=new T.Color(),fogBase=new T.Color(),mist=new T.Color(),hit=new T.Color()
  const mineral=new T.Color('#223957'), amber=new T.Color('#624539'), lightKey=new T.Color(), amberKey=new T.Color('#ffd6a3')
  let theme:Settings['theme']|null=null
  let aspect=16/9,quality=-1

  function draw(course:Course,s:Settings,t:number){
    const palette=themes[s.theme]
    if(theme!==s.theme){
      theme=s.theme
      fogBase.set(palette.fog);mist.set(palette.mist);hit.set(palette.hit)
      casing.color.set(palette.base);rail.color.set(palette.structure);metal.color.set(palette.metal)
      stem.color.set(palette.structure).lerp(metal.color,.28);ballMat.color.set(palette.ball)
      lightKey.set(palette.key);fill.color.set(palette.fill);crystal.color.set(palette.hit)
      for(const p of pads)p.top.material.color.set(palette.base).lerp(porcelain.color,.075)
      for(const item of seedLights)for(const bloom of item.blooms){bloom.material.color.set(palette.metal).lerp(hit,.4);bloom.material.emissive.copy(hit)}
      for(const m of tail)m.material.color.set(palette.ball)
    }
    if(quality!==s.polish){
      quality=s.polish
      gl.shadowMap.enabled=quality>=35
      key.shadow.radius=quality>=72?4:2
      scene.environmentIntensity=.45+quality*.005
    }
    const b=pose(course,t),c=cameraPose(course,t,aspect,s)
    const current=b.index,p=course.pads
    camera.fov=c.fov;camera.position.set(c.x,c.y,c.z)
    camera.lookAt(c.tx,c.ty,c.tz);camera.rotateZ(c.roll);camera.updateProjectionMatrix()
    ball.position.set(b.x,b.y,b.z)
    rotor.rotation.set(-b.progress*.90,t*.65,b.x*.21)
    emblem.quaternion.copy(camera.quaternion)
    const wink=(1-Math.max(0,Math.cos(t*1.4))**110*.85)
    emblem.children[1].scale.y=wink
    const faceOffset=face.set(0,0,BALL*.994).applyQuaternion(camera.quaternion)
    emblem.position.copy(faceOffset)
    target.position.set(b.x,b.y-.7,b.z-1.8)
    key.position.set(b.x-5,b.y+8,b.z+2)
    fill.position.set(b.x+5,b.y+4,b.z+3)
    rim.position.set(b.x+1,b.y+5,b.z-9)
    const travel=clamp(t/(course.duration||1),0,1),mid=Math.sin(travel*Math.PI)**6
    const warmth=clamp((travel-.65)*2.86,0,1)
    color.copy(fogBase).lerp(mist,.29).lerp(mineral,mid*.47).lerp(amber,warmth*.52)
    key.color.copy(lightKey).lerp(amberKey,warmth*.8)
    rim.intensity=2.65+mid*.52+warmth*.58
    ;(scene.background as T.Color).copy(color)
    ;(scene.fog as T.FogExp2).color.copy(color)

    const first=Math.max(0,current-5)
    pads.forEach(({group,cap,top,rim,ring},i)=>{
      const pad=p[first+i];group.visible=Boolean(pad)
      if(!pad)return
      group.position.set(pad.x,pad.y,pad.z);group.rotation.y=pad.angle
      const age=t-pad.t,accent=clamp(pad.s/(course.meanStrength||1),.6,1.6)
      const flash=age>=0?Math.exp(-age*(7.3-s.polish*.025)):0
      cap.position.y=spring(age)
      top.geometry=topShape[pad.kind];rim.geometry=faceRings[pad.kind]
      top.material.emissive.copy(hit);top.material.emissiveIntensity=flash*(.71+accent*.31)
      ring.visible=age>=0&&age<.58&&s.polish>=24
      if(ring.visible){
        ring.position.y=.09;ring.scale.setScalar(1+2.08*(1-Math.exp(-4.3*age)))
        ring.material.color.copy(hit);ring.material.opacity=flash*.58
      }
    })

    const h=p[course.hero]
    halo.visible=Boolean(h&&Math.abs(h.z-b.z)<27&&s.creativity>=25)
    if(halo.visible&&h){
      halo.position.set(h.x,h.y,h.z)
      petals.forEach((plate,i)=>{
        const age=t-h.t-.012*i,impulse=age>0?Math.exp(-3.6*age)*Math.sin(age*12):0
        plate.rotation.x=-.18-1.45*impulse
      })
    }
    const envIndex=Math.floor(current/4)*4
    arches.forEach((group,i)=>{
      const index=envIndex+(i-2)*4
      const near=p[clamp(index,0,Math.max(0,p.length-1))]
      const z=index>=0&&index<p.length?near.z:-index*3.6
      group.position.set(0,(near?.y??0)-1.1,z-1.4)
      group.rotation.z=Math.sin(index*.31)*.25
      group.scale.set(index%12===4?1.14:1,index%12===4?.89:1,1)
    })
    seedLights.forEach(({group,blooms,boughs},i)=>{
      const index=envIndex+(i-2)*4,near=p[clamp(index,0,Math.max(0,p.length-1))]
      const z=index>=0&&index<p.length?near.z:-index*3.6
      group.position.set(0,near?.y??0,z-2.5)
      group.visible=s.creativity>=28
      const nearest=p[clamp(current,0,Math.max(0,p.length-1))]
      const age=t-(nearest?.t??0)
      const wave=Math.exp(-Math.max(0,age)*5.6)*Math.exp(-Math.abs(z-b.z)*.22)
      for(const [j,bough] of boughs.entries())bough.rotation.z=(j===0?1:-1)*(.09*Math.sin(t*.7+index)+wave*.11)
      for(const bloom of blooms)bloom.material.emissiveIntensity=s.polish>=37?wave*.90+.07:0
    })
    dust.visible=s.polish>=45;dust.position.set(0,b.y,b.z-12)
    tail.forEach((m,i)=>{
      const prior=pose(course,t-(i+1)*.016)
      const speed=Math.hypot(b.x-prior.x,b.y-prior.y,b.z-prior.z)
      m.visible=s.polish>=40&&t>(i+1)*.016&&speed>.12
      if(m.visible){
        m.position.set(prior.x,prior.y,prior.z)
        m.scale.setScalar(1.45-i*.125);m.material.opacity=.31-i*.028
      }
    })
    gl.render(scene,camera)
  }
  function dispose(){
    const geos=new Set<T.BufferGeometry>([...topShape,...faceRings]),mats=new Set<T.Material>()
    scene.traverse(obj=>{
      if(obj instanceof T.Mesh||obj instanceof T.Points){
        geos.add(obj.geometry)
        for(const mat of Array.isArray(obj.material)?obj.material:[obj.material])mats.add(mat)
      }
    })
    geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());env.dispose();gl.dispose();gl.forceContextLoss()
  }
  return {canvas:gl.domElement,webgl:true,draw,dispose,resize(w,h,scale=1){
    aspect=w/h;camera.aspect=aspect;camera.updateProjectionMatrix();gl.setPixelRatio(scale);gl.setSize(w,h,false)
  }}
}
function compatibilityStage():Stage{
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')!
  const camera=new T.PerspectiveCamera(42,16/9,.2,90),point=new T.Vector3()
  function screen(x:number,y:number,z:number){
    point.set(x,y,z).project(camera)
    return [(point.x+1)*canvas.width/2,(1-point.y)*canvas.height/2]
  }
  function ring(x:number,y:number,z:number,r:number,vertical=false,sides=32){
    ctx.beginPath()
    for(let j=0;j<sides;j++){
      const a=j*Math.PI*2/sides,c=Math.cos(a),s=Math.sin(a)
      const p=screen(x+r*c,y+(vertical?r*s:0),z+(vertical?0:r*s))
      if(j)ctx.lineTo(p[0],p[1]);else ctx.moveTo(p[0],p[1])
    }
    ctx.closePath()
  }
  return {canvas,webgl:false,resize(w,h,scale=1){
    canvas.width=w*scale;canvas.height=h*scale;camera.aspect=w/h
  },dispose(){canvas.width=1;canvas.height=1},draw(course,s,t){
    const {width:w,height:h}=canvas,pal=themes[s.theme],b=pose(course,t)
    const c=cameraPose(course,t,w/h,s)
    camera.fov=c.fov;camera.position.set(c.x,c.y,c.z);camera.lookAt(c.tx,c.ty,c.tz);camera.rotateZ(c.roll)
    camera.updateMatrixWorld();camera.updateProjectionMatrix()
    const fade=ctx.createRadialGradient(w*.48,h*.44,0,w*.48,h*.44,w*.72)
    fade.addColorStop(0,pal.mist);fade.addColorStop(1,pal.fog);ctx.fillStyle=fade;ctx.fillRect(0,0,w,h)
    const p=course.pads
    for(let i=Math.min(p.length-1,b.index+19);i>=Math.max(0,b.index-4);i--){
      const a=p[i],age=t-a.t,flash=age>=0&&age<.16
      if(a.z>c.z-2.1)continue
      if(i%4===0){
        ring(0,a.y-1.1,a.z-1.4,6.9,true)
        ctx.strokeStyle=pal.metal+'64';ctx.lineWidth=Math.max(1,w*.002);ctx.stroke()
      }
      const sides=a.kind===1?6:a.kind===2?8:32
      for(const [depth,r,ink] of [[1.3,.34,pal.structure],[.57,.84,pal.base],[.30,1.07,pal.structure],[.14,1.15,pal.metal],[0,1.03,flash?pal.hit:pal.base]] as const){
        ring(a.x,a.y-depth,a.z,r,false,sides);ctx.fillStyle=ink;ctx.fill();ctx.strokeStyle=pal.metal;ctx.lineWidth=Math.max(.6,w*.00065);ctx.stroke()
      }
      if(age>=0&&age<.52){
        ring(a.x,a.y+.06,a.z,1.1+age*3.4)
        ctx.globalAlpha=(1-age/.52)*.75;ctx.strokeStyle=pal.hit;ctx.stroke();ctx.globalAlpha=1
      }
      if(i===course.hero&&s.creativity>=25){
        ring(a.x,a.y-.2,a.z,2.2,false,12);ctx.strokeStyle=pal.metal;ctx.lineWidth=Math.max(1,w*.003);ctx.stroke()
      }
    }
    const [x,y]=screen(b.x,b.y,b.z), [,edge]=screen(b.x,b.y+BALL,b.z)
    const r=Math.max(4,Math.abs(y-edge)), light=ctx.createRadialGradient(x-r*.31,y-r*.39,r*.06,x,y,r)
    light.addColorStop(0,'#fff6d8');light.addColorStop(.42,pal.ball);light.addColorStop(1,pal.metal)
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=light;ctx.fill()
    ctx.beginPath();ctx.ellipse(x,y,r*.94,r*.28,.4+Math.sin(t*2)*.5,0,Math.PI);ctx.strokeStyle='#ffe2b6';ctx.lineWidth=r*.10;ctx.stroke()
  }}
}
