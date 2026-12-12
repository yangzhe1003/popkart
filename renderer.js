/* Three.js is bundled locally so the same renderer works offline and over HTTP. */
(function () {
  'use strict';
  const {T,GLTFLoader,clone}=window.Race3D;
  const {angle,clamp}=window.KartPhysics;
  function loadModel(encoded){
    const data=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    return new GLTFLoader().parseAsync(data.buffer,'');
  }
  async function loadDriver(encoded){
    const asset=await loadModel(encoded);
    window.KartDriverGeometry.refine(asset.scene.getObjectByName('body'));
    return asset;
  }
  function disposeTrack(group){
    if(!group)return;
    group.removeFromParent();
    const geometry=new Set(),materials=new Set(),textures=new Set(),images=new Set();
    group.traverse(node=>{
      if(node.geometry)geometry.add(node.geometry);
      if(node.material)for(const mat of [].concat(node.material))materials.add(mat);
    });
    for(const mat of materials){
      for(const value of Object.values(mat))if(value?.isTexture)textures.add(value);
      mat.dispose();
    }
    for(const tex of textures){images.add(tex.image);tex.dispose();}
    for(const image of images)image?.close?.();
    for(const geo of geometry)geo.dispose();
  }
  function softTexture(shadow=false) {
    const c=document.createElement('canvas');c.width=c.height=128;
    const ctx=c.getContext('2d');
    function puff(x,y,r,opacity){
      const g=ctx.createRadialGradient(x,y,r*.12,x,y,r);
      const color=shadow?'14,24,53':'255,255,255';
      g.addColorStop(0,'rgba('+color+','+opacity+')');g.addColorStop(.55,'rgba('+color+','+(opacity*.72)+')');g.addColorStop(1,'rgba('+color+',0)');
      ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
    }
    if(shadow)puff(64,64,62,.76);
    else for(const [x,y,r] of [[28,71,24],[51,61,33],[81,56,38],[100,70,21],[68,74,31]])puff(x,y,r,.96);
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
  }
  class RaceView {
    constructor(container) {
      // Keep alpha-to-coverage from letting the page bleed through cutout edges.
      const canvas=document.createElement('canvas');
      const context=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
      this.renderer=new T.WebGLRenderer({canvas,context});
      this.multisampled=context?.getParameter(context.SAMPLES)>1;
      this.frameSeconds=0;this.frameCount=0;this.fastSeconds=0;
      container.replaceChildren(this.renderer.domElement);
      this.scene=new T.Scene();this.skyColor=new T.Color(0x8bd1ff);this.scene.background=this.skyColor;
      this.scene.fog=new T.FogExp2(0xace0fb,.00058);
      this.chase=new T.PerspectiveCamera(59,1,.25,4000);
      this.overhead=new T.OrthographicCamera(-1,1,1,-1,.1,150);
      this.overhead.rotation.x=-Math.PI/2;
      this.camera=this.chase;
      this.scene.add(new T.HemisphereLight(0xfff7ec,0xc9daef,2));
      this.shadowMap=softTexture(true);
      this.skidPoints=new Float32Array(720*2*3);
      this.skidGeo=new T.BufferGeometry();this.skidGeo.setAttribute('position',new T.BufferAttribute(this.skidPoints,3).setUsage(T.DynamicDrawUsage));
      this.skidGeo.setDrawRange(0,0);
      const lines=new T.LineSegments(this.skidGeo,new T.LineBasicMaterial({color:0x253040,transparent:true,opacity:.62,depthWrite:false}));
      lines.frustumCulled=false;this.scene.add(lines);this.actors=[];
      this.previousMarks=null;this.markIndex=0;this.markCount=0;
      this.size=()=>{
        const width=innerWidth,height=innerHeight,aspect=width/height;
        // Start at full quality and preserve any performance reduction across resizes.
        const scale=this.maxResolution ? this.renderer.getPixelRatio()/this.maxResolution : 1;
        this.maxResolution=Math.min(devicePixelRatio,1.5,Math.sqrt(1920*1080/(width*height)));
        this.minResolution=Math.min(this.maxResolution,Math.max(.4,Math.min(.8,720/width)));
        this.renderer.setDrawingBufferSize(width,height,clamp(scale*this.maxResolution,this.minResolution,this.maxResolution));
        this.chase.aspect=aspect;this.chase.updateProjectionMatrix();
        const halfHeight=Math.max(28,25/aspect);
        Object.assign(this.overhead,{left:-halfHeight*aspect,right:halfHeight*aspect,top:halfHeight,bottom:-halfHeight});
        this.overhead.updateProjectionMatrix();
      };
      this.size();window.addEventListener('resize',this.size);
    }
    async init(){
      const models=window.KartModels;
      const [car,driver]=await Promise.all([loadModel(models.car),loadDriver(models.driver)]);
      const defaultKart=window.KartGarage.cars[0],defaultDriver=window.KartDriverRoster[0];
      this.defaultKartId=defaultKart.id;
      window.KartFinish.prepare(car.scene,this.defaultKartId);
      this.kartModels=new Map([[this.defaultKartId,car]]);
      this.driverModels=new Map([[defaultDriver.id,driver]]);
      const cloud=softTexture(), cloudMat=new T.SpriteMaterial({map:cloud,transparent:true,opacity:.94,depthWrite:false,fog:false});
      const clouds=new T.Group();
      for(let i=0;i<43;i++){
        const phase=i*2.39996, dist=1550+Math.sin(i*8)*300;
        const s=new T.Sprite(cloudMat);
        s.position.set(485+Math.sin(phase)*dist,260+(i%6)*71,-730+Math.cos(phase)*dist);
        s.scale.set(230+(i%5)*92,104+(i%4)*32,1);clouds.add(s);
      }
      this.clouds=clouds;this.scene.add(clouds);
      this.setLineup([{kart:defaultKart,driver:defaultDriver}]);
      const arrow=new T.Shape();
      arrow.moveTo(0,2);arrow.lineTo(-1.05,-.7);arrow.lineTo(0,-.2);arrow.lineTo(1.05,-.7);arrow.closePath();
      this.overheadMarker=new T.Mesh(new T.ShapeGeometry(arrow),new T.MeshBasicMaterial({color:0xffe63e,side:T.DoubleSide,depthTest:false,depthWrite:false}));
      this.overheadMarker.rotation.order='YXZ';this.overheadMarker.rotation.x=Math.PI/2;
      this.overheadMarker.renderOrder=100;this.overheadMarker.visible=false;this.scene.add(this.overheadMarker);
      await this.renderer.compileAsync(this.scene,this.camera);
    }
    async setTrack(track,encoded){
      if(this.trackId===track.id)return;
      const model=await loadModel(encoded);
      const anisotropy=Math.min(4,this.renderer.capabilities.getMaxAnisotropy());
      model.scene.traverse(node=>{
        if(!node.material)return;
        for(const material of [].concat(node.material)){
          if(material.map)material.map.anisotropy=anisotropy;
          if(material.userData.kartAdditive){
            material.blending=T.AdditiveBlending;material.transparent=true;material.depthWrite=false;
          }
          // Smooth cutout edges (foliage, fences) only when the default buffer has MSAA.
          if(this.multisampled && material.alphaTest>0 && !material.transparent)material.alphaToCoverage=true;
        }
      });
      disposeTrack(this.trackScene);
      this.trackScene=model.scene;this.trackId=track.id;this.scene.add(model.scene);
      this.trackSky=model.scene.getObjectByName('KartSky');
      this.trackSky?.traverse(node=>{
        if(!node.isMesh)return;
        node.renderOrder=-100;node.frustumCulled=false;
        for(const material of [].concat(node.material)){material.fog=false;material.depthWrite=false;}
      });
      this.trackMixer=null;
      if(model.animations.length){
        this.trackMixer=new T.AnimationMixer(model.scene);
        for(const clip of model.animations)this.trackMixer.clipAction(clip).play();
      }
      this.skyColor.setHex(track.sky);
      this.scene.fog=track.fogRange?new T.Fog(track.fog,...track.fogRange):new T.FogExp2(track.fog,track.density);
      this.clouds.visible=(track.baseId||track.id)==='village';
      await this.renderer.compileAsync(this.scene,this.camera);
    }
    makeActor(i) {
      const root=new T.Group(),model=new T.Group();
      const shades=[[26,113,222],[240,75,60],[235,168,19],[136,74,228]];
      model.scale.setScalar(2.15);root.add(model);
      const shadeMesh=new T.Mesh(new T.PlaneGeometry(4.5,5.1),new T.MeshBasicMaterial({map:this.shadowMap,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
      shadeMesh.rotation.x=-Math.PI/2;shadeMesh.position.y=.07;root.add(shadeMesh);
      const exhaust=new window.KartExhaust(i);
      model.add(exhaust);root.add(exhaust.spill);this.scene.add(root);
      return {root,model,exhaust,shade:shades[i%shades.length]};
    }
    async registerKart(id,encoded){
      if(this.kartModels.has(id))return;
      const asset=await loadModel(encoded);
      window.KartFinish.prepare(asset.scene,id);
      this.kartModels.set(id,asset);
    }
    async registerDriver(id,encoded){
      if(!this.driverModels.has(id))this.driverModels.set(id,await loadDriver(encoded));
    }
    seatDriver(actor,id){
      if(actor.driverId===id)return;
      const asset=this.driverModels.get(id),person=clone(asset.scene).getObjectByName('char_root');
      const mixer=new T.AnimationMixer(person),actions={};
      for(const code of ['f40','f41','f42']){
        const clip=asset.animations.find(a=>a.name===code);
        if(!clip)throw new Error('角色缺少驾驶动作 '+id+' '+code);
        actions[code]=mixer.clipAction(clip);
      }
      if(actor.person){
        actor.mixer.stopAllAction();actor.mixer.uncacheRoot(actor.person);
        actor.person.removeFromParent();
        const skeletons=new Set();
        actor.person.traverse(node=>{if(node.isSkinnedMesh)skeletons.add(node.skeleton);});
        for(const skeleton of skeletons)skeleton.dispose();
      }
      person.traverse(node=>{if(node.isMesh)node.frustumCulled=false;});
      actor.seat.add(person);
      Object.assign(actor,{driverId:id,person,mixer,actions,current:'f40'});
      actions.f40.play();mixer.update(0);
    }
    equip(actor,id){
      if(actor.kartId===id)return;
      const asset=this.kartModels.get(id);
      if(id===this.defaultKartId && !actor.defaultBody){
        actor.defaultBody=clone(asset.scene);
        window.KartFinish.paintCotton(actor.defaultBody,actor.shade);
      }
      const body=id===this.defaultKartId?actor.defaultBody:clone(asset.scene);
      const mount=body.getObjectByName('driver_mount')||body.getObjectByName('Relement');
      const wheels=Array.from({length:4},(_,i)=>body.getObjectByName('wheel'+i));
      if(!mount||wheels.some(w=>!w))throw new Error('赛车模型缺少驾驶位或车轮 '+id);
      actor.body?.removeFromParent();
      actor.model.add(body);
      actor.seat=mount;
      if(actor.person)mount.add(actor.person);
      actor.wheels=wheels;
      actor.distantWheels=false;window.KartWheels.setDistant(wheels,false);
      actor.grip=body.getObjectByName('handle')?.children.find(part=>part.userData.steeringGrip);
      actor.body=body;actor.kartId=id;
      actor.ports=['port0','port1'].map(name=>body.getObjectByName(name)).filter(Boolean);
      const clip=asset.animations.find(a=>a.name==='boostTransform');
      actor.bodyAnimation=null;
      if(clip){
        const mixer=new T.AnimationMixer(body);
        const open=mixer.clipAction(clip).setLoop(T.LoopOnce,1);
        const closeClip=asset.animations.find(a=>a.name==='boostRestore');
        const close=closeClip?mixer.clipAction(closeClip).setLoop(T.LoopOnce,1):null;
        open.play();open.paused=true;
        actor.bodyAnimation={mixer,open,close,action:open,time:0,duration:clip.duration};
        mixer.update(0);
      }
      const socketNames=body.getObjectByName('ReKart')?.userData.boostPorts||[];
      actor.boostPorts=socketNames.map(name=>body.getObjectByName(name)).filter(Boolean);
      actor.exhaust.equip(actor);
    }
    poseBody(actor,time){
      const motion=actor.bodyAnimation;
      if(motion.time===time)return;
      // Switch between the original opening and closing motions at matching endpoints.
      // An interrupted motion retraces its current path so the body never jumps.
      let action=motion.action;
      if(motion.time===0)action=motion.open;
      else if(motion.time===motion.duration && motion.close)action=motion.close;
      if(action!==motion.action){
        motion.action.stop();action.play();action.paused=true;motion.action=action;
      }
      action.time=action===motion.close?(1-time/motion.duration)*action.getClip().duration:time;
      motion.time=time;motion.mixer.update(0);
      actor.exhaust.locate(actor);
    }
    setLineup(lineup){
      lineup.forEach(({kart,driver},i)=>{
        const actor=this.actors[i]??=this.makeActor(i);
        this.equip(actor,kart.id);
        this.seatDriver(actor,driver.id);
      });
    }
    setView(mode){
      this.camera=mode==='overhead'?this.overhead:this.chase;
      this.overheadMarker.visible=this.camera===this.overhead;
      this.snapCamera=true;
    }
    async prepareItems(count){
      if(this.itemView){this.itemView.setCarCount(count);return;}
      this.itemView=new window.KartItemView(this.scene,count);
      this.itemView.root.visible=false;
      for(const texture of await this.itemView.ready)this.renderer.initTexture(texture);
      // Warm the transient materials during loading, before the first pickup.
      const templates=new T.Group();
      templates.add(this.itemView.peel,this.itemView.fly);
      await this.renderer.compileAsync(templates,this.camera,this.scene);
      await this.renderer.compileAsync(this.itemView.root,this.camera,this.scene);
    }
    tuneResolution(seconds){
      // Measure sustained frame pressure. Use a longer recovery window to avoid oscillation.
      if(seconds<=0)return;
      this.frameSeconds+=Math.min(.25,seconds);this.frameCount++;
      if(this.frameCount<8 || this.frameSeconds<.85)return;
      const average=this.frameSeconds/this.frameCount,ratio=this.renderer.getPixelRatio();
      this.fastSeconds=average<.018?this.fastSeconds+this.frameSeconds:0;
      let next=ratio;
      if(average>.034)next=ratio*Math.max(.65,Math.sqrt(.028/average));
      else if(this.fastSeconds>9){next=ratio*1.1;this.fastSeconds=0;}
      next=clamp(next,this.minResolution,this.maxResolution);
      if(next!==ratio)this.renderer.setPixelRatio(next);
      this.frameCount=0;this.frameSeconds=0;
    }
    updateCamera(r,dt,snap){
      if(this.camera===this.overhead){
        this.overhead.position.set(r.x,r.y+27,r.z);
        this.overheadMarker.position.set(r.x,r.y+4,r.z);
        this.overheadMarker.rotation.y=r.heading;
        return;
      }
      if(r.done && !this.reduceMotion && r.runoutTime>=.24){
        // Cut to a low tracking shot on the inside of the road, then ease toward the nose.
        const progress=clamp((r.runoutTime-.24)/2.5,0,1);
        const ease=1-(1-progress)**3;
        const yaw=r.heading+this.finishSide*(1.04-.65*ease);
        const radius=(9.6-3.4*ease)*Math.max(1,.74/this.chase.aspect);
        const height=2.7+.65*ease+Math.cos(yaw-r.heading)*radius*r.grade;
        this.chase.position.set(r.x+Math.sin(yaw)*radius,r.y+height,r.z+Math.cos(yaw)*radius);
        this.chase.lookAt(r.x,r.y+1.55,r.z);
        return;
      }
      if(!r.done)this.finishSide=r.lane<0?-1:1;
      if(snap){
        this.cameraYaw=r.heading;
        this.cameraRate=0;
      }else if(dt>0){
        // Follow the kart's turn immediately. A small, bounded correction handles
        // residual heading error without a fast swing after the steering is released.
        const maxRate=1.4, maxAcceleration=3.6;
        const kartRate=clamp(angle(r.heading-this.lastKartYaw)/dt,-maxRate,maxRate);
        const error=angle(this.lastKartYaw-this.cameraYaw);
        const correctionLimit=Math.max(.20,Math.abs(kartRate)*.25);
        const correction=clamp(error*3,-correctionLimit,correctionLimit);
        const targetRate=clamp(.75*kartRate+correction,-maxRate,maxRate);
        this.cameraRate+=clamp(targetRate-this.cameraRate,-maxAcceleration*dt,maxAcceleration*dt);
        this.cameraYaw+=this.cameraRate*dt;
      }
      this.lastKartYaw=r.heading;
      const back=this.chase.aspect<1?16:14;
      this.chase.position.set(r.x-Math.sin(this.cameraYaw)*back,r.y+6.5,r.z-Math.cos(this.cameraYaw)*back);
      this.chase.rotation.set(-.245,this.cameraYaw+Math.PI,0,'YXZ');
    }
    reset(race){
      this.reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.frameCount=0;this.frameSeconds=0;this.fastSeconds=0;this.markIndex=0;this.markCount=0;this.previousMarks=null;
      this.skidGeo.setDrawRange(0,0);
      if(race.items && !this.itemView)this.itemView=new window.KartItemView(this.scene,race.items.cars.length);
      if(this.itemView)this.itemView.root.visible=Boolean(race.items);
      this.actors.forEach((a,i)=>{
        a.root.visible=i===0||i<=race.rivals.length;
        a.model.position.y=0;a.model.rotation.y=0;
        if(a.bodyAnimation)this.poseBody(a,0);
        a.exhaust.reset();
      });
      this.draw(race,0,true);
    }
    drawActor(a,x,y,z,heading,grade,steering,speed,thrust,dt,nitro=thrust>0,slip=0) {
      a.root.position.set(x,y+.07,z);a.root.rotation.order='YXZ';a.root.rotation.y=heading;a.root.rotation.x=-Math.atan(grade);
      a.model.rotation.z=steering*.023;
      if(a.grip)a.grip.rotation.z=.58*clamp(steering,-1,1);
      const anim=steering>.2?'f41':steering<-.2?'f42':'f40';
      if(anim!==a.current){const prev=a.actions[a.current],next=a.actions[anim];next.reset().play().crossFadeFrom(prev,.12,false);a.current=anim;}
      a.mixer.update(dt);
      if(a.bodyAnimation){
        const {time,duration}=a.bodyAnimation;
        this.poseBody(a,clamp(time+(nitro?dt:-dt),0,duration));
      }
      for(const w of a.wheels)w.rotateX(-speed*dt*1.95);
      a.exhaust.update(a,dt,thrust,speed,heading,slip);
    }
    draw(r,dt,snap=false){
      this.trackMixer?.update(dt);
      const thrust=r.boost>0 ? 1 : r.miniBoost>0 ? .49 : 0;
      const heading=r.heading+r.slide;
      this.drawActor(this.actors[0],r.x,r.y,r.z,heading,r.grade,r.steer,r.speed,thrust,dt,r.boost>0,angle(heading-r.travel));
      for(const rival of r.rivals){
        const p=r.course.pose(rival.distance,rival.lane),next=r.course.pose(rival.distance+12,rival.lane);
        const heading=Math.atan2(next.x-p.x,next.z-p.z);
        const actor=this.actors[rival.index+1];
        const dx=p.x-r.x,dy=p.y-r.y,dz=p.z-r.z;
        const range=actor.distantWheels?36:45;
        const distant=this.camera===this.chase && dx*dx+dy*dy+dz*dz>range*range;
        if(distant!==actor.distantWheels){
          window.KartWheels.setDistant(actor.wheels,distant);actor.distantWheels=distant;
        }
        this.drawActor(actor,p.x,p.y,p.z,heading,p.grade,angle(next.heading-p.heading)*2,rival.speed,!rival.finish && rival.gear?.boostUntil>r.worldTime ? 1 : 0,dt);
      }
      if(r.items)this.itemView.draw(r,this.actors);
      if(r.drift && dt>0 && r.speed>12){
        const h=r.heading+r.slide, s=Math.sin(h), c=Math.cos(h);
        const marks=[-1.03,1.03].map(v=>[r.x-s*1.5+c*v,r.y+.11,r.z-c*1.5-s*v]);
        if(this.previousMarks){
          marks.forEach((m,i)=>{this.skidPoints.set([...this.previousMarks[i],...m],this.markIndex*6);this.markIndex=(this.markIndex+1)%720;this.markCount=Math.min(720,this.markCount+1);});
          this.skidGeo.attributes.position.needsUpdate=true;this.skidGeo.setDrawRange(0,this.markCount*2);
        }
        this.previousMarks=marks;
      }else this.previousMarks=null;
      if(snap||this.snapCamera){this.updateCamera(r,0,true);this.snapCamera=false;}
      if(this.trackSky)this.trackSky.position.copy(this.camera.position);
      this.renderer.render(this.scene,this.camera);
    }
    dispose(){window.removeEventListener('resize',this.size);disposeTrack(this.trackScene);this.renderer.dispose();}
  }
  window.KartView=RaceView;
})();
