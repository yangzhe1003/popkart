/* Rounded wheel profiles, fitted to the original ReKart wheel joints and footprint. */
(function () {
  'use strict';
  const {T}=window.Race3D;
  const styles={
    cotton1:  {spokes:4, sweep:.03, accent:'#82ac71', grooves:12, hubY:21},
    burst6:   {spokes:6, sweep:.19, accent:'#41b4b9', grooves:16, hubY:107},
    marathon3:{spokes:5, sweep:.05, accent:'#a3afbd', grooves:12, hubY:21},
    solid4:   {spokes:5, sweep:0,   accent:'#cfab57', grooves:10, hubY:21},
    saber5:   {spokes:6, sweep:.24, accent:'#447fbd', grooves:16, hubY:21},
    panda1:   {spokes:0, sweep:0,   accent:'#646870', grooves:8,  hubY:32}
  };
  const materials=new WeakMap();
  const levelsByGeometry=new WeakMap();

  function circle(ctx,r,color){
    ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  }

  function face(ctx,style,source){
    ctx.save();ctx.translate(128,128);
    const rubber=ctx.createRadialGradient(0,0,70,0,0,128);
    for(const [stop,color] of [[0,'#282b31'],[.30,'#16191e'],[.48,'#393d44'],[.65,'#2a2e34'],[.87,'#393e45'],[1,'#2c3037']])
      rubber.addColorStop(stop,color);
    circle(ctx,132,rubber);
    for(const [radius,color] of [[109,'#20242a'],[107,'#40454c'],[89,'#1b1e23']]){
      ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=1.8;ctx.stroke();
    }
    if(style.spokes){
      // A recessed dish and a raised lip frame the kart's own painted centre cap.
      circle(ctx,80,'#171b21');circle(ctx,76,'#8d969e');circle(ctx,73,'#545f69');
      circle(ctx,69,'#20272e');circle(ctx,66,'#303a44');
      for(let i=0;i<style.spokes;i++){
        ctx.save();ctx.rotate(i*Math.PI*2/style.spokes);
        const drift=style.sweep*66;
        ctx.beginPath();ctx.moveTo(30,-9);ctx.quadraticCurveTo(48,-7+drift,68,-10+drift);
        ctx.lineTo(68,6+drift);ctx.quadraticCurveTo(52,4+drift,30,12);ctx.closePath();
        ctx.fillStyle='#76828d';ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle='#46515b';ctx.stroke();
        ctx.beginPath();ctx.moveTo(38,-6);ctx.quadraticCurveTo(55,-5+drift,66,-8+drift);
        ctx.strokeStyle='#adb5bb';ctx.stroke();ctx.restore();
      }
      circle(ctx,43,'#1d2228');circle(ctx,40,style.accent);
    }else{
      // The panda has three little rollers below its sculpted paws.
      circle(ctx,69,'#1c1e24');circle(ctx,63,'#42454b');circle(ctx,57,'#292c32');
    }
    ctx.save();
    const panda=!style.spokes, radius=panda?40:37, cut=panda?5.5:9;
    ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.clip();
    const hubX=panda?245.5:235,sx=source.width/256,sy=source.height/128;
    ctx.drawImage(source,(hubX-cut)*sx,(style.hubY-cut)*sy,cut*2*sx,cut*2*sy,
      -radius,-radius,radius*2,radius*2);
    ctx.restore();ctx.restore();
  }

  function tread(ctx,style){
    const x=256,w=256,h=256;
    ctx.save();ctx.beginPath();ctx.rect(x,0,w,h);ctx.clip();ctx.translate(x,0);
    const treadColor=ctx.createLinearGradient(0,0,w,0);
    for(const [stop,color] of [[0,'#2c3037'],[.12,'#373c42'],[.29,'#40454a'],
      [.51,'#393e44'],[.75,'#40454a'],[.90,'#353a41'],[1,'#2c3037']])treadColor.addColorStop(stop,color);
    ctx.fillStyle=treadColor;ctx.fillRect(0,0,w,h);
    const pitch=h/style.grooves;
    for(let i=-1;i<=style.grooves;i++){
      for(const side of [-1,1]){
        const y=i*pitch+(side<0?0:pitch*.28);
        const path=new Path2D();path.moveTo(128+side*126,y);
        path.bezierCurveTo(128+side*102,y+pitch*.03,128+side*86,y+pitch*.50,128+side*45,y+pitch*.61);
        ctx.strokeStyle='#4b5055';ctx.lineWidth=3.5;ctx.stroke(path);
        ctx.strokeStyle='#292e34';ctx.lineWidth=2.2;ctx.stroke(path);
      }
    }
    for(const x of [79,177]){
      ctx.fillStyle='#292e34';ctx.fillRect(x,0,3.8,h);
      ctx.fillStyle='#474b50';ctx.fillRect(x+4,0,1.2,h);
    }
    ctx.restore();
  }

  function wheelMaterial(original,id){
    let byKart=materials.get(original);
    if(!byKart){byKart=new Map();materials.set(original,byKart);}
    if(byKart.has(id))return byKart.get(id);
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;
    const ctx=canvas.getContext('2d');
    face(ctx,styles[id],original.image);tread(ctx,styles[id]);
    const map=new T.CanvasTexture(canvas);map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const material=new T.MeshStandardMaterial({name:'KartRefinedTyre',map,roughness:.84,metalness:.08});
    byKart.set(id,material);
    return material;
  }

  // From the inboard cap to the outboard medallion. Radius is relative to the
  // measured tyre radius, axial position is a fraction of the source width.
  const profile=[
    [0,0],[.008,.43],[.012,.75],[.037,.875],[.08,.95],[.145,.985],
    [.25,1],[.75,1],[.855,.985],[.92,.95],[.963,.875],[.98,.77],
    [.968,.66],[.986,.625],[.988,.575],[.953,.53],[.952,.36],[.989,.30],[1,0]
  ];
  const nearRings=[[0,1,2,3,4],[4,5,6,7,8,9],[9,10,11,12,13,14,15,16,17,18]];
  const distantRings=[[0,2,4],[4,6,7,9],[9,11,13,15,17,18]];

  function roundedGeometry(bounds,side,segments,bands){
    const radius=(bounds.max.y-bounds.min.y+bounds.max.z-bounds.min.z)/4;
    const width=bounds.max.x-bounds.min.x,start=side>0?bounds.min.x:bounds.max.x;
    const cy=(bounds.min.y+bounds.max.y)/2,cz=(bounds.min.z+bounds.max.z)/2;
    const positions=[],normals=[],uv=[],indices=[];
    // Each band owns its boundary UVs. Both levels sample the same source profile.
    for(const [band,rings] of bands.entries()){
      let previous=0;
      for(const [row,i] of rings.entries()){
        const [x,r]=profile[i],a=profile[Math.max(0,i-1)],b=profile[Math.min(profile.length-1,i+1)];
        const dx=(b[0]-a[0])*width,dr=(b[1]-a[1])*radius;
        const norm=Math.hypot(dx,dr),base=positions.length/3;
        for(let j=0;j<=segments;j++){
          const angle=j*Math.PI*2/segments,cos=Math.cos(angle),sin=Math.sin(angle);
          positions.push(start+side*x*width,cy+radius*r*cos,cz+radius*r*sin);
          normals.push(-side*dr/norm,dx*cos/norm,dx*sin/norm);
          if(band===1)uv.push(.504+.492*(x-.08)/.84,.004+.992*j/segments);
          else uv.push(.25-side*.246*r*cos,.5-.492*r*sin);
          if(row>0&&j<segments){
            const a=previous+j,b=a+1,c=base+j,d=c+1;
            if(profile[rings[row-1]][1]>0)side>0?indices.push(a,b,d):indices.push(a,d,b);
            if(r>0)side>0?indices.push(a,d,c):indices.push(a,c,d);
          }
        }
        previous=base;
      }
    }
    const geo=new T.BufferGeometry();geo.setIndex(indices);
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.computeBoundingBox();geo.computeBoundingSphere();return geo;
  }

  function refine(wheel,kartId,index){
    if(!wheel||!styles[kartId]||wheel.userData.refinedWheel)return;
    const mesh=wheel.children.find(n=>n.isMesh);
    if(!mesh?.material?.map||mesh.geometry.attributes.position.count<8)return;
    mesh.geometry.computeBoundingBox();
    const side=index%2===0?1:-1,bounds=mesh.geometry.boundingBox;
    const levels={near:roundedGeometry(bounds,side,40,nearRings),far:roundedGeometry(bounds,side,12,distantRings)};
    levelsByGeometry.set(levels.near,levels);levelsByGeometry.set(levels.far,levels);
    mesh.geometry=levels.near;
    mesh.material=wheelMaterial(mesh.material.map,kartId);
    wheel.userData.refinedWheel=true;
  }

  function setDistant(wheels,distant){
    for(const wheel of wheels){
      if(!wheel?.userData.refinedWheel)continue;
      const mesh=wheel.children.find(child=>child.isMesh);
      const levels=levelsByGeometry.get(mesh?.geometry);
      if(levels)mesh.geometry=distant?levels.far:levels.near;
    }
  }

  window.KartWheels={refine,setDistant};
})();
