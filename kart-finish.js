(() => {
  'use strict';
  const {T}=window.Race3D;
  let paintLighting;

  // RGB holds the broad studio lighting. Alpha holds the clear coat reflection.
  // Sampling one small normal-based lookup keeps the car independent of track lighting.
  function makePaintLighting(){
    const size=96,pixels=new Uint8Array(size*size*4);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      let nx=(2*x+1)/size-1,ny=(2*y+1)/size-1;
      const length=Math.max(1,Math.hypot(nx,ny));nx/=length;ny/=length;
      const nz=Math.sqrt(Math.max(0,1-nx*nx-ny*ny));
      const rx=2*nz*nx,ry=2*nz*ny,rz=2*nz*nz-1;
      const key=Math.max(0,-.49*nx+.76*ny+.42*nz);
      const sky=(ny+1)*.5;
      const diffuse=.60+.23*sky+.17*key;
      const panel=Math.exp(-((ry-.68)**2/.017+(rx+.35)**2/.48+(rz-.42)**2/.95));
      const rim=(1-nz)**3*(.35+.65*sky);
      const i=(y*size+x)*4;
      pixels[i]=255*diffuse;
      pixels[i+1]=255*diffuse*(.987+.013*sky);
      pixels[i+2]=255*Math.min(1,diffuse*(1.035-.045*sky));
      pixels[i+3]=255*Math.min(1,.82*panel+.48*rim);
    }
    const map=new T.DataTexture(pixels,size,size,T.RGBAFormat);
    map.magFilter=T.LinearFilter;map.minFilter=T.LinearFilter;map.needsUpdate=true;return map;
  }
  class KartPaint extends T.MeshMatcapMaterial {
    onBeforeCompile(shader){
      shader.fragmentShader=shader.fragmentShader.replace(
        'vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;',
        `float value = max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b);
         float coat = mix(0.018, 0.14, smoothstep(0.015, 0.26, value));
         vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb + vec3(0.87,0.94,1.0) * matcapColor.a * coat;`);
    }
  }
  function prepare(scene,id){
    if(scene.userData.kartFinished)return;
    paintLighting??=makePaintLighting();
    const wheels=Array.from({length:4},(_,i)=>scene.getObjectByName('wheel'+i));
    const wheelParts=new Set();
    for(const wheel of wheels)wheel.traverse(part=>wheelParts.add(part));
    const converted=new Map();
    scene.traverse(node=>{
      if(!node.isMesh||wheelParts.has(node))return;
      const original=node.material;
      if(!converted.has(original)){
        const finish=new KartPaint({
          color:original.color,map:original.map,matcap:paintLighting,
          side:original.side,vertexColors:original.vertexColors,alphaTest:original.alphaTest,
          transparent:original.transparent,opacity:original.opacity,depthWrite:original.depthWrite
        });
        finish.name=original.name;converted.set(original,finish);
      }
      node.material=converted.get(original);
    });
    wheels.forEach((wheel,index)=>window.KartWheels.refine(wheel,id,index));
    scene.userData.kartFinished=true;
  }
  function paintCotton(scene,shade){
    const colors=new Map(),paints=new Map();
    scene.traverse(node=>{
      const original=node.material;
      if(!node.isMesh||!original.map)return;
      if(!paints.has(original)){
        const map=original.map;
        if(!colors.has(map)){
          const canvas=document.createElement('canvas');canvas.width=map.image.width;canvas.height=map.image.height;
          const ctx=canvas.getContext('2d');ctx.drawImage(map.image,0,0);
          const frame=ctx.getImageData(0,0,canvas.width,canvas.height),pixels=frame.data;
          for(let i=0;i<pixels.length;i+=4){
            const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
            if(g<=r*1.3||g<=b*1.4)continue;
            const intensity=g/220;
            pixels[i]=shade[0]*intensity;pixels[i+1]=shade[1]*intensity;pixels[i+2]=shade[2]*intensity;
          }
          ctx.putImageData(frame,0,0);
          const dyed=map.clone();dyed.source=new T.Source(canvas);dyed.needsUpdate=true;colors.set(map,dyed);
        }
        const paint=original.clone();paint.map=colors.get(map);paints.set(original,paint);
      }
      node.material=paints.get(original);
    });
  }
  window.KartFinish={prepare,paintCotton};
})();
