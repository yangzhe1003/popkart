const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
require('../vendor/three.min.js');
require('../driver-geometry.js');
require('../assets/models.js');
require('../drivers.js');
const {T,GLTFLoader} = Race3D;

// Count by position, since adjacent triangles may use different UVs.
function headBoundary(geometry,head){
  const {position,skinIndex} = geometry.attributes;
  const edges = new Map();
  const keys = Array.from({length:position.count},(_,i)=>
    new T.Vector3().fromBufferAttribute(position,i).toArray().join());
  for(let i=0;i<geometry.index.count;i+=3){
    const face = geometry.index.array.subarray(i,i+3);
    if(!face.every(id=>skinIndex.getX(id)===head))continue;
    for(let k=0;k<3;k++){
      const edge = [keys[face[k]],keys[face[(k+1)%3]]].sort().join('/');
      edges.set(edge,(edges.get(edge)||0)+1);
    }
  }
  return [...edges].filter(([,count])=>count===1).map(([edge])=>edge);
}

for(const driver of KartDriverRoster){
  test(driver.id+' · smooth driver keeps the face opening and skin weights',async()=>{
    if(driver.id!=='dao')require('../assets/drivers/'+driver.id+'.js');
    const data = driver.id==='dao'?KartModels.driver:KartDrivers[driver.id];
    // Load the actual skeleton and mesh without browser image decoding.
    const loader = new GLTFLoader().register(()=>({
      name:'test-material',loadMaterial:async()=>new T.MeshBasicMaterial()
    }));
    const asset = await loader.parseAsync(Uint8Array.from(Buffer.from(data,'base64')).buffer,'');
    const body = asset.scene.getObjectByName('body'),geo = body.geometry;
    const head = body.skeleton.bones.findIndex(b=>b.name==='bone5');
    const rim = headBoundary(geo,head),original = geo.index.count;
    assert.ok(rim.length>0);
    KartDriverGeometry.refine(body);
    const refined = headBoundary(geo,head);
    assert.equal(refined.length,rim.length*4);
    const points = new Set(refined.flatMap(edge=>edge.split('/')));
    for(const edge of rim)for(const p of edge.split('/'))assert.ok(points.has(p));
    assert.ok(geo.index.count>original);
    const {position,skinIndex,skinWeight} = geo.attributes;
    for(const attr of Object.values(geo.attributes)){
      assert.equal(attr.count,position.count);
      assert.ok(attr.array.every(Number.isFinite));
    }
    assert.ok(skinIndex.array.every(j=>j<body.skeleton.bones.length));
    for(let i=0;i<skinWeight.count;i++){
      const w = new T.Vector4().fromBufferAttribute(skinWeight,i);
      assert.ok(Math.abs(w.x+w.y+w.z+w.w-1)<1e-6);
    }
  });
}
