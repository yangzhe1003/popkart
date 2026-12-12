/* Round the low-poly drivers in bind pose, once per model before cloning. */
(() => {
  'use strict';
  const {T}=window.Race3D;
  const edgeKey=(a,b)=>a<b?a+':'+b:b+':'+a;

  // A joint can occupy different slots on the two ends of an edge.
  function blendSkin(a,b){
    if(a.bones[0]===b.bones[0] && a.weights[0]===1 && b.weights[0]===1)return a;
    const blend=new Map();
    for(const skin of [a,b])for(let i=0;i<4;i++){
      const bone=skin.bones[i],weight=skin.weights[i];
      if(weight)blend.set(bone,(blend.get(bone)||0)+weight*.5);
    }
    const influences=Array.from(blend).sort((a,b)=>b[1]-a[1]).slice(0,4);
    const total=influences.reduce((sum,[,weight])=>sum+weight,0);
    const bones=[0,0,0,0],weights=[0,0,0,0];
    let i=0;
    for(const [bone,weight] of influences){bones[i]=bone;weights[i++]=weight/total;}
    return {bones,weights};
  }

  // Each geometric point can have several texture coordinates at a UV seam.
  // They must move together, even when the source GLB splits every triangle.
  function refine(body){
    const geo=body.geometry;
    const {position,normal,uv,skinIndex,skinWeight}=geo.attributes;
    const head=body.skeleton.bones.findIndex(b=>b.name==='bone5');
    const vertices=[],corners=new Map(),originals=new Map();
    let pointCount=0;
    function point(p,n,skin){
      return {id:pointCount++,p,n,skin,neighbors:new Set(),open:false};
    }
    function vertex(v,tex){
      const corner={id:vertices.length,v,tex};
      vertices.push(corner);
      return corner;
    }
    function corner(i){
      const p=new T.Vector3().fromBufferAttribute(position,i);
      const tex=new T.Vector2().fromBufferAttribute(uv,i);
      const key=p.toArray().join();
      if(!originals.has(key)){
        const n=new T.Vector3().fromBufferAttribute(normal,i);
        const bones=new T.Vector4().fromBufferAttribute(skinIndex,i).toArray();
        const weights=new T.Vector4().fromBufferAttribute(skinWeight,i).toArray();
        originals.set(key,point(p,n,{bones,weights}));
      }
      const v=originals.get(key),id=[v.id,tex.x,tex.y].join();
      if(!corners.has(id))corners.set(id,vertex(v,tex));
      return corners.get(id);
    }

    function subdivide(faces){
      const edges=new Map(),midpoints=new Map(),next=[];
      function midpoint(a,b){
        const u=a.v,v=b.v,key=edgeKey(u.id,v.id);
        if(!edges.has(key)){
          const p=new T.Vector3().addVectors(u.p,v.p).multiplyScalar(.5);
          const n=new T.Vector3().addVectors(u.n,v.n).normalize();
          const mid=point(p,n,blendSkin(u.skin,v.skin));
          edges.set(key,{u,v,mid,count:0});
        }
        const edge=edges.get(key);
        edge.count++;
        const id=edgeKey(a.id,b.id);
        if(!midpoints.has(id)){
          const tex=new T.Vector2().addVectors(a.tex,b.tex).multiplyScalar(.5);
          midpoints.set(id,vertex(edge.mid,tex));
        }
        return midpoints.get(id);
      }
      for(const [a,b,c] of faces){
        const x=midpoint(a,b),y=midpoint(b,c),z=midpoint(c,a);
        next.push([a,x,z],[x,b,y],[z,y,c],[x,y,z]);
      }
      for(const {u,v,mid,count} of edges.values()){
        // Keep the opening under the separate face mesh exactly in place.
        if(count===1){mid.open=u.open=v.open=true;continue;}
        if(u.n.dot(v.n)<=.1)continue;
        // Estimate the arc height from the endpoint normals. Preserve level
        // rings so the goggle strap stays straight around the helmet.
        const d=new T.Vector3().subVectors(v.p,u.p);
        const height=(d.dot(v.n)-d.dot(u.n))/8;
        const z=mid.p.z;
        mid.p.addScaledVector(mid.n,height);
        if(Math.abs(d.z)<.001)mid.p.z=z;
      }
      return next;
    }

    // The helmet and ears are rigidly bound to the head, disconnected from
    // the body. Spend the extra subdivision only on this prominent silhouette.
    const helmet=[],limbs=[];
    for(let i=0;i<geo.index.count;i+=3){
      const face=[corner(geo.index.getX(i)),corner(geo.index.getX(i+1)),corner(geo.index.getX(i+2))];
      const rigid=face.every(({v})=>v.skin.bones[0]===head && v.skin.weights[0]===1);
      (rigid?helmet:limbs).push(face);
    }
    const indices=[];
    function finish(faces,passes,strength){
      const active=new Set();
      for(const face of faces){
        for(const {v,id} of face){
          indices.push(id);
          if(!v.open)active.add(v);
          for(const other of face)if(other.v!==v)v.neighbors.add(other.v);
        }
      }
      // Relax only along normals to avoid sliding the texture over the mesh.
      const delta=new T.Vector3();
      for(let pass=0;pass<passes;pass++){
        for(const v of active){
          delta.set(0,0,0);
          for(const w of v.neighbors)delta.add(w.p);
          delta.multiplyScalar(1/v.neighbors.size).sub(v.p);
          v.offset=strength*delta.dot(v.n);
        }
        for(const v of active)v.p.addScaledVector(v.n,v.offset);
      }
    }
    finish(subdivide(subdivide(helmet)),3,.58);
    finish(subdivide(limbs),1,.43);

    const positions=[],normals=[],texcoords=[],joints=[],weights=[];
    for(const {v,tex} of vertices){
      positions.push(...v.p);normals.push(...v.n);texcoords.push(...tex);
      joints.push(...v.skin.bones);weights.push(...v.skin.weights);
    }
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(texcoords,2));
    geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
    geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    geo.setIndex(indices);
    geo.computeBoundingBox();geo.computeBoundingSphere();
  }
  window.KartDriverGeometry={refine};
})();
