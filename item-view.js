(() => {
  'use strict';
  function crateTexture(T) {
    const canvas=document.createElement('canvas'); canvas.width=canvas.height=128;
    const g=canvas.getContext('2d');
    function face(x,y,w,h,top,bottom) {
      const color=g.createLinearGradient(0,y,w,y+h);
      color.addColorStop(0,top);color.addColorStop(1,bottom);
      g.fillStyle=color;g.fillRect(x,y,w,h);
    }
    face(0,0,128,128,'#fff198','#c06009');
    face(6,6,116,116,'#fff7bb','#efa919');
    face(13,13,102,102,'#961e10','#ffd44d');
    face(16,16,96,96,'#fa6537','#a91123');
    g.font='1000 90px Arial, sans-serif';g.textAlign='center';g.textBaseline='middle';
    g.lineJoin='round';g.lineWidth=7;g.strokeStyle='#97290b';g.strokeText('?',64,70);
    g.fillStyle='#ffdb3c';g.fillText('?',64,70);g.fillStyle='#fff19a';g.fillText('?',62,67);
    for(const x of [8,120])for(const y of [8,120]){
      g.beginPath();g.arc(x,y,3,0,Math.PI*2);g.fillStyle='#96521a';g.fill();
      g.beginPath();g.arc(x-1,y-1,1.6,0,Math.PI*2);g.fillStyle='#fff6c7';g.fill();
    }
    const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;return tex;
  }
  const clamp01=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>{x=clamp01(x);return x*x*(3-2*x);};
  const tau=Math.PI*2;
  function originalMesh(T,part,material){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(part.p,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(part.u,2));
    geo.setIndex(part.i);return new T.Mesh(geo,material);
  }
  function shellMaterial(T,pattern){
    return new T.ShaderMaterial({
      uniforms:{pattern:{value:pattern},tint:{value:new T.Color()},weight:{value:1},water:{value:0}},
      transparent:true,depthWrite:false,
      vertexShader:`varying vec3 n;varying vec3 eye;varying vec2 texUv;
        void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;eye=-p.xyz;texUv=uv;gl_Position=projectionMatrix*p;}`,
      fragmentShader:`varying vec3 n;varying vec3 eye;varying vec2 texUv;
        uniform vec3 tint;uniform float weight;uniform float water;uniform sampler2D pattern;
        void main(){
          vec3 normal=normalize(n);
          float rim=pow(1.-max(dot(normal,normalize(eye)),0.),1.8);
          vec2 tile=texUv*vec2(9.,5.);
          tile.x+=mod(floor(tile.y),2.)*.5;
          float shieldLines=texture2D(pattern,fract(tile)).a;
          float glint=smoothstep(.925,.976,dot(normal,normalize(vec3(-.46,.57,.60))));
          float highlight=mix(.17*shieldLines,glint*.38,water);
          float a=(.033+rim*.68+highlight)*weight;
          vec3 color=mix(tint,vec3(.92,.99,1.),max(rim*.58,glint*water));
          gl_FragColor=vec4(color,a);
          #include <colorspace_fragment>
        }`
    });
  }
  // Camera-facing quads for the transient stars, droplets, and dust share one draw.
  class Particles{
    constructor(T,atlas){
      const max=256,geo=new T.InstancedBufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0],3));
      geo.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));
      geo.setIndex([0,1,2,0,2,3]);geo.instanceCount=0;
      const attribute=(name,size)=>{
        const a=new T.InstancedBufferAttribute(new Float32Array(max*size),size);
        a.setUsage(T.DynamicDrawUsage);geo.setAttribute(name,a);return a;
      };
      this.centers=attribute('center',3);this.tiles=attribute('tile',4);this.colors=attribute('shade',4);
      const mat=new T.ShaderMaterial({
        uniforms:{atlas:{value:atlas}},transparent:true,depthWrite:false,
        vertexShader:`attribute vec3 center;attribute vec4 tile;attribute vec4 shade;varying vec2 vUv;varying vec4 vShade;
          void main(){vec4 p=modelViewMatrix*vec4(center,1.);vec2 q=position.xy*tile.xy;
            float c=cos(tile.z),s=sin(tile.z);p.xy+=vec2(c*q.x-s*q.y,s*q.x+c*q.y);
            gl_Position=projectionMatrix*p;vUv=(vec2(mod(tile.w,3.),1.-floor(tile.w/3.))+uv)/vec2(3.,2.);vShade=shade;}`,
        fragmentShader:`uniform sampler2D atlas;varying vec2 vUv;varying vec4 vShade;
          void main(){vec4 tex=texture2D(atlas,vUv);float a=tex.a*vShade.a;if(a<.008)discard;
            gl_FragColor=vec4(tex.rgb*vShade.rgb,a);
            #include <colorspace_fragment>
          }`
      });
      this.mesh=new T.Mesh(geo,mat);this.mesh.frustumCulled=false;this.mesh.renderOrder=3;
      this.geometry=geo;this.max=max;this.color=new T.Color();this.count=0;
    }
    add(type,x,y,z,w,h,rotation,tint,alpha){
      if(this.count>=this.max||alpha<.015||w<.015||h<.015)return;
      const i=this.count++,c=this.color.setHex(tint);
      this.centers.setXYZ(i,x,y,z);this.tiles.setXYZW(i,w,h,rotation,type);
      this.colors.setXYZW(i,c.r,c.g,c.b,alpha);
    }
    flush(){
      this.geometry.instanceCount=this.count;
      this.mesh.visible=this.count>0;
      if(this.count)for(const attr of [this.centers,this.tiles,this.colors])attr.needsUpdate=true;
    }
  }
  class ItemView {
    constructor(scene,count){
      const {T}=window.Race3D,art=window.KartItemArt;
      this.root=new T.Group();scene.add(this.root);
      const loader=new T.TextureLoader(),pending=[];
      // Data URLs also feed WebGL from locally opened HTML.
      function texture(data,flip=false){
        let resolve,reject;pending.push(new Promise((yes,no)=>{resolve=yes;reject=no;}));
        const t=loader.load(data,resolve,undefined,reject);t.flipY=flip;t.colorSpace=T.SRGBColorSpace;return t;
      }
      const peelMat=new T.MeshBasicMaterial({map:texture(art.textures.banana),side:T.DoubleSide,alphaTest:.1});
      this.peel=new T.Group();this.peel.add(originalMesh(T,art.peel,peelMat),originalMesh(T,art.toss,peelMat));
      const flyMat=new T.MeshBasicMaterial({map:texture(art.textures.fly),side:T.DoubleSide,alphaTest:.12});
      this.fly=new T.Group();for(const part of [art.fly.body,art.fly.left,art.fly.right])this.fly.add(originalMesh(T,part,flyMat));
      this.peels=[];this.flies=[];
      this.airborne=[];this.motionPreference=window.matchMedia('(prefers-reduced-motion: reduce)');
      this.crates=new T.InstancedMesh(new T.BoxGeometry(2.45,2.45,2.45),new T.MeshLambertMaterial({map:crateTexture(T)}),64);
      this.crates.frustumCulled=false;this.crates.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.root.add(this.crates);this.transform=new T.Object3D();
      const sphere=new T.SphereGeometry(1,26,18),pattern=texture(art.textures.shield);
      this.shells=[];
      this.setCarCount=count=>{
        while(this.shells.length<count){
          const shell=new T.Mesh(sphere,shellMaterial(T,pattern));
          this.root.add(shell);this.shells.push(shell);
        }
        for(const shell of this.shells)shell.visible=false;
      };
      this.setCarCount(count);
      this.particles=new Particles(T,texture(art.textures.atlas,true));this.root.add(this.particles.mesh);
      this.ready=Promise.all(pending);
      this.ready.catch(error=>console.error('道具贴图载入失败',error));
    }
    drawObjects(pool,template,list,position){
      while(pool.length<list.length){const obj=template.clone();this.root.add(obj);pool.push(obj);}
      for(let i=0;i<pool.length;i++){
        pool[i].visible=i<list.length;
        if(pool[i].visible)position(pool[i],list[i]);
      }
    }
    drawBoxes(r){
      const {length}=r.course,now=r.worldTime,dummy=this.transform;
      let count=0;
      for(const box of r.items.boxes){
        if(box.readyAt>now)continue;
        const d=box.distance-r.s,nearby=d-Math.round(d/length)*length;
        if(nearby < -170 || nearby > 325)continue;
        const p=box.point,spawn=box.readyAt?smooth((now-box.readyAt)/.32):1;
        dummy.position.set(p.x,p.y+1.35+.57*spawn+.18*Math.sin(now*2.7+box.row),p.z);
        dummy.scale.setScalar(.10+.90*spawn);dummy.rotation.set(.06,p.heading+.3+now*.72+(1-spawn)*.6,.075);
        dummy.updateMatrix();this.crates.setMatrixAt(count++,dummy.matrix);
        if(spawn<1)this.particles.add(4,p.x,p.y+2.42,p.z,.8,.8,now,0xfff57b,1-spawn);
      }
      this.crates.count=count;this.crates.instanceMatrix.needsUpdate=true;
    }
    drawPeel(obj,peel,r){
      const age=r.worldTime-peel.start,place=r.course.pose(peel.distance,peel.lane);
      const flight=clamp01(age/.32),bounce=clamp01((age-.32)/.26);
      const along=1.9*(1-flight),hop=(1-flight)*.8+Math.sin(flight*Math.PI)*1.15+.48*Math.sin(Math.PI*bounce);
      obj.position.set(place.x+Math.sin(place.heading)*along,place.y+.04+hop,place.z+Math.cos(place.heading)*along);
      obj.rotation.set(0,place.heading+(1-flight)*.78,0,'YXZ');
      const [skin,whole]=obj.children;
      whole.visible=flight<1;skin.visible=!whole.visible;
      whole.rotation.set(flight*Math.PI*1.7,0,.62);
      whole.scale.setScalar(1.85);
      const squash=Math.sin(bounce*Math.PI);
      skin.scale.set(1.19+.15*squash,1.12-.20*squash,1.19+.15*squash);
    }
    drawFly(obj,fly,r){
      const now=r.worldTime,miss=fly.target===null;
      const start=miss?fly.at:fly.start,duration=miss?.72:fly.arrival-start,t=clamp01((now-start)/duration);
      const forward=miss?Math.max(0,fly.car.speed)*duration+16:fly.target.distance-fly.distance;
      const sideways=miss?1.7:fly.target.lane-fly.lane;
      const point=u=>r.course.pose(fly.distance+forward*u,fly.lane+sideways*u);
      const height=u=>miss?1.6+4.2*u+2.5*u*u:1.55+Math.sin(Math.PI*u)*3.25+.20*Math.sin(Math.PI*u*2);
      const p=point(t);
      obj.position.set(p.x,p.y+height(t),p.z);
      obj.rotation.set(-.27+.20*Math.cos(t*Math.PI),p.heading,.08*Math.sin(t*tau),'YXZ');
      obj.scale.setScalar(miss?1.27*(1-smooth((t-.44)/.56)):1.28+.12*Math.sin(t*Math.PI));
      const flap=this.reduced?.5*Math.sin((now-start)*tau*4):Math.sin((now-start)*tau*8.2);
      obj.children[1].rotation.z=-.37*flap;obj.children[2].rotation.z=.37*flap;
      const distance=Math.max(1,Math.abs(forward));
      for(let j=1;j<=5;j+=this.reduced?2:1){
        const u=t-j*Math.min(.032,.9/distance);if(u<=0)break;
        const q=point(u),size=.38-j*.047;
        this.particles.add(1,q.x,q.y+height(u)-.10-j*.09,q.z,size,size,0,0x8cebff,.75-j*.095);
      }
    }
    burst(e,age,opts){
      const {time,count,type,color,spread,height,size,lift=1.4,fall=0,startRadius=.32}=opts,t=clamp01(age/time);
      if(t>=1)return;
      const phase=e.distance*.082,alpha=(1-t*t);
      for(let i=0;i<count;i+=this.reduced?2:1){
        const a=i*2.39996+phase,w=.72+(i%3)*.14,rad=(startRadius+(spread-startRadius)*t)*w;
        const up=height*(.5+(i%4)*.19)*t-fall*t*t;
        const s=size*(.85+(i%2)*.3)*(1-t*.58);
        this.particles.add(type,e.x+Math.cos(a)*rad,e.y+lift+up,e.z+Math.sin(a)*rad,s,s,type===1?0:a+t*2,color,alpha);
      }
    }
    ring(x,y,z,t,size,tint,flat=1){
      if(t<0||t>=1)return;
      const s=size*(.20+.80*smooth(t));
      this.particles.add(2,x,y,z,s,s*flat,.18,tint,(1-t)*.9);
    }
    drawEvent(e,r,actors){
      const age=r.worldTime-e.at;if(age<0||Math.hypot(e.x-r.x,e.z-r.z)>240)return;
      const fx=this.particles,carIndex=r.items.cars.indexOf(e.car),actor=actors[carIndex];
      if(!actor)return;
      const body=actor.root.position;
      if(e.kind==='pickup'){
        this.burst(e,age,{time:.55,count:8,type:4,color:0xffef8a,startRadius:1.75,spread:3.2,height:2.4,size:.79,lift:2.2});
        const t=age/.38;if(t<1){
          const a=smooth(t),envelope=Math.sin(Math.PI*t);
          fx.add(0,e.x+(body.x-e.x)*a,e.y+2.5+(body.y-e.y)*a+envelope*1.55,e.z+(body.z-e.z)*a,2.15,2.15,t,0xfff59a,envelope*.96);
        }
      }else if(e.kind==='launch'){
        this.ring(e.x,e.y+1.8,e.z,age/.30,2.4,0x7be4ff);
      }else if(e.kind==='deploy'){
        this.ring(e.x,e.y+.19,e.z,(age-.31)/.32,2.7,0xffd664,.40);
      }else if(e.kind==='shield'){
        this.ring(body.x,body.y+1.3,body.z,age/.42,5.7,0xffdf76,.40);
      }else if(e.kind==='boost'){
        this.ring(e.x,e.y+.85,e.z,age/.27,3.05,0x78ddff);
        if(age<.26){const s=2.55*(1-age/.26);fx.add(0,e.x,e.y+.85,e.z,s,s*.72,0,0xb8fbff,1-age/.26);}
      }else if(e.kind==='block'){
        this.ring(e.x,e.y+1.70,e.z,.42+age/.55,7.6,0xffec8c);
        this.burst(e,age,{time:.52,count:9,type:4,color:0xffe593,startRadius:2.1,spread:3.8,height:2.7,size:.79,lift:2.0});
      }else if(e.kind==='hit' && e.item==='fly'){
        this.burst(e,age,{time:.39,count:7,type:1,color:0x6bdcff,spread:1.8,height:2.15,size:.6,lift:1.5});
      }else if(e.kind==='release' && e.item==='fly'){
        this.ring(e.x,e.y+1.65,e.z,.48+age/.6,7.3,0xa9efff);
        this.burst(e,age,{time:.66,count:12,type:5,color:0xc9f5ff,startRadius:2.2,spread:3.75,height:2.8,size:.69,lift:1.95,fall:3.05});
      }else if(e.kind==='hit' && e.item==='banana'){
        this.burst(e,age,{time:.6,count:5,type:3,color:0xfff0d5,spread:2.4,height:1.2,size:1.24,lift:.40});
      }
    }
    drawCar(r,car,actor,index){
      const now=r.worldTime,gear=car.gear,shell=this.shells[index];
      const hit=gear.hitUntil>now,water=hit && gear.hitKind==='fly',spin=hit && gear.hitKind==='banana';
      const phase=hit?clamp01(1-(gear.hitUntil-now)/(water?1.35:.9)):0;
      const lift=water?(this.reduced?.55:1.48)*smooth(phase/.19)*smooth((1-phase)/.22):0;
      actor.model.position.y=lift;
      actor.model.rotation.y=spin?(this.reduced?.22*Math.sin(phase*tau):tau*smooth(phase)):0;
      if(spin){
        const skid=Math.sin(phase*Math.PI),angle=actor.root.rotation.y+actor.model.rotation.y;
        actor.model.rotation.z+=.09*skid*Math.sin(phase*tau*1.5);
        for(const side of [-1,1]){
          const x=actor.root.position.x+Math.cos(angle)*side*1.18-Math.sin(angle)*1.1;
          const z=actor.root.position.z-Math.sin(angle)*side*1.18-Math.cos(angle)*1.1;
          this.particles.add(3,x,actor.root.position.y+.47,z,1.34*skid,1.02*skid,angle,0xffead3,.52*skid);
          const a=now*6+side*1.58;
          this.particles.add(4,actor.root.position.x+Math.cos(a)*1.32,actor.root.position.y+3+.19*Math.sin(a),actor.root.position.z+Math.sin(a)*1.32,.47,.47,a,0xffe79b,skid);
        }
      }
      const shield=gear.shieldUntil>now;
      const impact=r.items.effects.find(e=>e.kind==='block' && e.car===car && now-e.at<.22);
      shell.visible=water||shield||Boolean(impact);
      if(shell.visible){
        const left=gear.shieldUntil-now,start=smooth((3.2-left)/.21);
        const opacity=water?smooth(phase/.14):impact?1-smooth((now-impact.at)/.22):start*smooth(left/.34);
        const scale=water?.82+.18*smooth(phase/.12):.64+start*.36;
        const wobble=water?.026*Math.sin(now*8):0;
        shell.position.copy(actor.root.position);shell.position.y+=1.57+lift;
        shell.scale.set(2.79*scale*(1+wobble),scale*(water?2.84:2.46)*(1-wobble),2.79*scale);
        const u=shell.material.uniforms;u.tint.value.setHex(water?0x40b8ff:0xffcb45);
        u.weight.value=opacity;u.water.value=water?1:0;
      }
    }
    draw(r,actors){
      const effects=this.particles,items=r.items;effects.count=0;
      this.reduced=this.motionPreference.matches;
      this.drawBoxes(r);
      this.drawObjects(this.peels,this.peel,items.peels,(obj,peel)=>this.drawPeel(obj,peel,r));
      this.airborne.length=0;
      this.airborne.push(...items.flies);
      for(const e of items.effects){
        if(e.kind==='launch' && e.target===null && r.worldTime-e.at<.72)this.airborne.push(e);
      }
      this.drawObjects(this.flies,this.fly,this.airborne,(obj,fly)=>this.drawFly(obj,fly,r));
      for(let i=0;i<items.cars.length;i++)this.drawCar(r,items.cars[i],actors[i],i);
      for(const e of items.effects)this.drawEvent(e,r,actors);
      effects.flush();
    }
  }
  window.KartItemView=ItemView;
})();
