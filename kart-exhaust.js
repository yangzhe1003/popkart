/* Instanced jet volumes, sparks and road lighting shared across the exhaust ports. */
(() => {
  'use strict';
  const {T}=window.Race3D;
  const {clamp,angle}=window.KartPhysics;
  const quietMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  // Aperture radii and rear-face offsets in the native body coordinates.
  const outlets={
    cotton1:  [.053,.053,-.001],
    marathon3:[.087,.087,-.018],
    solid4:   [.056,.051,-.006],
    saber5:   [.090,.090,-.019],
    burst6:   [.037,.051, .025],
    panda1:   [.049,.049, .021]
  };
  const vertexShader=`
    varying vec3 surface;
    varying vec3 ray;
    varying vec2 streamData;
    varying float aspectRatio;
    attribute vec2 stream;
    void main(){
      mat4 mv=modelViewMatrix*instanceMatrix;
      vec4 eye=mv*vec4(position,1.);
      vec3 eyeRay=isOrthographic ? vec3(0.,0.,-1.) : eye.xyz;
      ray=inverse(mat3(mv))*eyeRay;
      surface=position;
      streamData=stream;
      aspectRatio=length(instanceMatrix[2].xyz)/length(instanceMatrix[0].xyz);
      gl_Position=projectionMatrix*eye;
    }`;
  const fragmentShader=`
    uniform float flowPhase;
    uniform float power, nitro, pulse;
    uniform float bend;
    uniform float movement;
    varying vec3 surface;
    varying vec3 ray;
    varying vec2 streamData;
    varying float aspectRatio;
    void main(){
      // Integrate across the visible chord of the jet. This also works looking
      // straight into the pipe and from the orthographic overhead camera.
      vec3 dir=normalize(ray);
      vec3 inv=1./((2.*step(vec3(0.),dir)-1.)*max(abs(dir),vec3(1e-5)));
      vec3 a=(vec3(-1.,-1.,0.)-surface)*inv;
      vec3 b=(vec3( 1., 1.,1.)-surface)*inv;
      vec3 farFace=max(a,b);
      float span=min(min(farFace.x,farFace.y),farFace.z);
      if(span<=0.) discard;
      const int steps=8;
      vec3 stepRay=dir*(span/float(steps));
      float depth=min(1.35,length(stepRay*vec3(1.,1.,aspectRatio)));
      vec3 p=surface+stepRay*.5;
      vec3 light=vec3(0.);
      float alpha=0.;
      float seed=streamData.x;
      float flow=flowPhase+seed;
      float shockPhase=.45*sin(flow*.42);
      for(int i=0;i<steps;i++){
        float z=clamp(p.z,0.,1.);
        float tail=z*z;
        float wave=z*15.-flow;
        vec2 eddy=vec2(sin(wave),sin(.76*wave+seed));
        vec2 axis=tail*vec2(bend,.13)+eddy*(.018*z+.14*tail)*movement;
        vec2 xy=p.xy-axis;
        float r2=dot(xy,xy);
        float ripple=eddy.x*eddy.y;
        float width=.215+1.26*z*(1.-z)+.03*z;
        width*=1.+pulse*.19;
        width*=1.+(.05+.23*z)*ripple*movement;
        float radial=r2/(width*width);
        float jacket=.45*exp(-2.4*radial)+.55*(1.-smoothstep(.18,.52,radial));
        float end=1.-smoothstep(.58,.98,z+.065*ripple*movement);
        float sheath=jacket*end*(.95+.28*ripple*movement);
        // The hot narrow core breaks down before the translucent outer stream.
        float diamond=.5+.5*cos(z*34.-shockPhase);
        float coreWidth=(.19+.16*diamond+.15*sin(z*3.14))*(1.-.65*z);
        float core=exp(-2.45*r2/(coreWidth*coreWidth))*(1.-smoothstep(.4,.9,z));
        vec2 wispOffset=eddy.yx*.29*z;
        vec2 strand=xy-wispOffset;
        float wisp=exp(-dot(strand,strand)*68.)*z*(1.-z)*end*.95;
        float hot=core*(2.9-z);
        float density=hot+sheath+wisp;
        vec3 corona=mix(vec3(1.,.16,.006),vec3(.006,.25,1.),nitro);
        vec3 inner=mix(vec3(1.,.77,.09),vec3(.035,.92,1.),nitro);
        vec3 coreColor=mix(vec3(1.),inner,smoothstep(.15,.72,z));
        vec3 tint=(hot*coreColor+sheath*corona+wisp*inner)/max(.001,density);
        float opacity=1.-exp(-density*depth*(1.75+power+.7*pulse)*streamData.y);
        // Emissive filament remains visible through the cooler outer plume.
        float filament=exp(-32.*r2/(1.05-z))*end;
        light+=(1.-alpha)*opacity*tint+opacity*filament*inner*.54;
        alpha+=(1.-alpha)*opacity;
        p+=stepRay;
      }
      // Light the gas just inside the lip even when the camera sees the bore head on.
      if(dir.z<-.001){
        vec2 face=surface.xy-dir.xy*(surface.z/dir.z);
        float glow=(1.-smoothstep(.10,.23,length(face)))*streamData.y;
        light+=(1.-alpha)*glow*vec3(.89,.94,1.);
        alpha+=(1.-alpha)*glow;
      }
      if(alpha<.005) discard;
      gl_FragColor=vec4(light/alpha,alpha);
      #include <colorspace_fragment>
    }`;
  const source=new T.Vector3(),direction=new T.Vector3(),dimensions=new T.Vector3();
  const roadFacing=new T.Quaternion(),vertical=new T.Vector3(0,1,0),tint=new T.Color();
  const transform=new T.Matrix4(),relative=new T.Matrix4(),modelInverse=new T.Matrix4();
  let spillGeometry,spillPaint;
  function roadLight(){
    if(!spillPaint){
      const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
      const ctx=canvas.getContext('2d'),fade=ctx.createRadialGradient(32,32,0,32,32,32);
      for(const [at,alpha] of [[0,1],[.30,.68],[.64,.19],[1,0]]){
        fade.addColorStop(at,'rgba(255,255,255,'+alpha+')');
      }
      ctx.fillStyle=fade;ctx.fillRect(0,0,64,64);
      spillGeometry=new T.PlaneGeometry(2,2).rotateX(-Math.PI/2);
      spillPaint=new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),color:0xffffff,
        transparent:true,blending:T.AdditiveBlending,opacity:.32,depthWrite:false});
    }
    const spill=new T.InstancedMesh(spillGeometry,spillPaint,8);
    spill.setColorAt(0,tint.setRGB(1,1,1));spill.count=0;
    spill.instanceMatrix.setUsage(T.DynamicDrawUsage);
    spill.instanceColor.setUsage(T.DynamicDrawUsage);
    spill.boundingSphere=new T.Sphere(new T.Vector3(0,0,-3),5);
    spill.renderOrder=1;return spill;
  }

  // One batch for the throat glow and all the sparks, sharing the jet transforms.
  function jetFlashes(jets){
    const geo=new T.BufferGeometry(),vertices=[];
    for(let i=0;i<=16;i++){
      for(const [x,y] of [[-1,0],[1,0],[1,1],[-1,0],[1,1],[-1,1]])vertices.push(x,y,i);
    }
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.setAttribute('stream',jets.geometry.attributes.stream);
    const material=new T.ShaderMaterial({
      uniforms:jets.material.uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      side:T.DoubleSide,forceSinglePass:true,
      vertexShader:`
        uniform float flowPhase, pulse, movement, bend, nitro;
        attribute vec2 stream;
        varying vec2 uvJet;
        varying vec4 glow;
        void main(){
          mat4 mv=modelViewMatrix*instanceMatrix;
          float i=position.z;
          float seed=stream.x+i*2.4;
          float age=fract(flowPhase*(.17+.053*sin(seed))+i*.618);
          vec2 axis=vec2(cos(seed),sin(seed));
          vec3 eye;
          float strength=stream.y;
          uvJet=vec2(position.x,position.y*2.-1.);
          if(i==0.){
            eye=(mv*vec4(0.,0.,.035,1.)).xyz;
            eye.xy+=uvJet*(.54+.32*pulse)*strength;
            strength*=1.15;
          }else{
            float t=.16+age*(.94+.24*cos(seed*7.));
            float z=t+position.y*(.07+.085*age+.046*sin(seed*4.));
            vec2 spread=axis*(.36+z*(.8+.43*sin(seed*3.)))*(1.+pulse*.6);
            spread+=vec2(bend,.13)*z*z;
            eye=(mv*vec4(spread,z,1.)).xyz;
            vec3 along=mv[2].xyz;
            vec2 side=normalize(vec2(-along.y,along.x)+vec2(.00001));
            eye.xy+=side*position.x*(.027+.015*pulse);
            strength*=sin(age*3.14159)*movement;
          }
          glow=vec4(mix(vec3(1.,.58,.12),vec3(.18,.75,1.),nitro),strength);
          gl_Position=projectionMatrix*vec4(eye,1.);
        }`,
      fragmentShader:`
        varying vec2 uvJet;
        varying vec4 glow;
        void main(){
          float d=dot(uvJet,uvJet);
          gl_FragColor=vec4(glow.rgb,glow.a*max(0.,1.-d)*exp(-2.3*d));
        }`
    });
    const flashes=new T.InstancedMesh(geo,material,8);
    flashes.instanceMatrix=jets.instanceMatrix;
    flashes.boundingSphere=jets.boundingSphere;
    flashes.renderOrder=3;
    return flashes;
  }

  class KartExhaust extends T.InstancedMesh {
    constructor(seed){
      const geometry=new T.BoxGeometry(2,2,1).translate(0,0,.5);
      const data=new T.InstancedBufferAttribute(new Float32Array(8*2),2).setUsage(T.DynamicDrawUsage);
      geometry.setAttribute('stream',data);
      const material=new T.ShaderMaterial({
        vertexShader,fragmentShader,transparent:true,depthWrite:false,
        uniforms:{pulse:{value:0},nitro:{value:0},flowPhase:{value:0},power:{value:0},bend:{value:0},movement:{value:1}}
      });
      super(geometry,material,8);
      this.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.seed=seed*2.79;
      this.boundingSphere=new T.Sphere(new T.Vector3(0,.55,-2.5),4);
      this.renderOrder=2;
      this.flashes=jetFlashes(this);
      this.add(this.flashes);
      this.spill=roadLight();
      this.reset();
    }
    reset(){
      this.target=0;this.pulse=0;
      this.visible=false;this.count=0;this.power=0;this.bend=0;this.clock=0;this.flow=0;this.heading=null;
      this.spill.visible=false;this.spill.count=0;
    }
    equip(actor){
      this.reset();
      this.ports=[];
      const [width,height,offset]=outlets[actor.kartId];
      const transforming=actor.boostPorts.length>0;
      actor.ports.forEach((node,i)=>{
        const x=transforming ? (i===0 ? -.062 : .062) : 0;
        const z=offset+(actor.kartId==='panda1' && i===1 ? .023 : 0);
        this.ports.push({node,x,z,width,height,hot:false,tilt:transforming ? .32 : 0});
      });
      // SR upper, main and auxiliary outlets open with its native body animation.
      actor.boostPorts.forEach((node,i)=>{
        const radius=i<2 ? .075 : i<4 ? .084 : .042;
        this.ports.push({node,width:radius,height:radius,x:0,z:0,hot:true,
          tilt:i<2 ? .36 : i<4 ? .03 : .54,auxiliary:i>=4});
      });
      this.locate(actor);
    }
    locate(actor){
      actor.model.updateWorldMatrix(true,false);
      modelInverse.copy(actor.model.matrixWorld).invert();
      for(const port of this.ports){
        // Ancestors can move independently as the SR unfolds.
        port.node.updateWorldMatrix(true,false);
        relative.multiplyMatrices(modelInverse,port.node.matrixWorld);
        port.origin??=new T.Vector3();
        port.origin.setFromMatrixPosition(relative);
        port.origin.x+=port.x;port.origin.z+=port.z;
        // Transformed effect markers can have zero scale even at the authored
        // endpoint. Their position remains valid, but their basis does not.
        let tilt=port.tilt;
        if(port.hot){
          direction.setFromMatrixColumn(relative,1);
          if(direction.z>.45)tilt=Math.atan2(-direction.y,direction.z);
        }
        port.orientation??=new T.Quaternion();
        port.orientation.set(0,Math.cos(tilt*.5),Math.sin(tilt*.5),0);
      }
    }
    update(actor,dt,target,speed,heading,slip){
      const yaw=this.heading===null||!dt?0:angle(heading-this.heading)/dt;
      this.heading=heading;
      const u=this.material.uniforms;
      if(target>this.target)this.pulse=quietMotion.matches ? 0 : 1;
      else this.pulse*=Math.exp(-dt*8);
      this.target=target;
      if(target)u.nitro.value=target>.75 ? 1 : 0;
      u.pulse.value=this.pulse;
      this.power+=(target-this.power)*(-Math.expm1(-dt*(target>this.power?42:18)));
      if(this.power<.012 && !target){
        this.power=0;this.visible=false;this.count=0;
        this.spill.visible=false;this.spill.count=0;return;
      }
      const move=quietMotion.matches ? .25 : 1;
      this.bend+=(-clamp(yaw*.20+slip*1.1,-.55,.55)-this.bend)*(-Math.expm1(-dt*9));
      this.clock+=dt;
      this.flow+=dt*(8.+this.power*3.)*(quietMotion.matches ? .45 : 1);
      u.flowPhase.value=this.flow;
      u.power.value=this.power;u.bend.value=this.bend;u.movement.value=move;
      const motion=actor.bodyAnimation;
      const deployment=motion?T.MathUtils.smoothstep(motion.time/motion.duration,.30,.82):0;
      const intensity=Math.sqrt(this.power);
      const length=intensity*(1.93+.67*clamp(Math.abs(speed)/76,0,1)+this.pulse*.87);
      this.count=0;this.spill.count=0;
      actor.model.updateMatrix();
      roadFacing.setFromAxisAngle(vertical,actor.model.rotation.y);
      const data=this.geometry.attributes.stream;
      for(let i=0;i<this.ports.length;i++){
        const port=this.ports[i],weight=port.hot?deployment:1-deployment;
        if(weight<.012)continue;
        const seed=this.seed+i*2.39;
        const gain=weight*intensity*(port.hot && port.tilt>.2 ? .68 : 1);
        const reach=length*(port.hot ? .84 : 1)*(.20+.80*weight)*(port.auxiliary ? .58 : 1)*
          (1.+move*(.024*Math.sin(this.clock*8.+seed)+.016*Math.sin(this.clock*12.3+seed)));
        const aperture=(1.34+.44*intensity+.24*this.pulse)*(.72+.28*weight)*Math.min(1,.066/port.width);
        dimensions.set(port.width*aperture/.235,port.height*aperture/.235,reach);
        transform.compose(port.origin,port.orientation,dimensions);
        this.setMatrixAt(this.count,transform);data.setXY(this.count,seed,gain);
        this.count++;
        if(port.auxiliary)continue;
        source.copy(port.origin);source.z-=.12+reach*.26;source.applyMatrix4(actor.model.matrix);
        const height=source.y;
        source.y=.105;
        dimensions.set(.68+height*.48,1,.62+reach*.83+height*.33);
        transform.compose(source,roadFacing,dimensions);
        const strength=gain*(1.+this.pulse)/(1.+height*height*1.4);
        this.spill.setMatrixAt(this.spill.count,transform);
        this.spill.setColorAt(this.spill.count,tint.setHex(u.nitro.value ? 0x279aff : 0xff861e).multiplyScalar(strength));
        this.spill.count++;
      }
      this.flashes.count=this.count;
      this.visible=this.count>0;
      this.spill.visible=this.spill.count>0;
      this.spill.instanceMatrix.needsUpdate=true;this.spill.instanceColor.needsUpdate=true;
      this.instanceMatrix.needsUpdate=true;data.needsUpdate=true;
    }
  }
  window.KartExhaust=KartExhaust;
})();
