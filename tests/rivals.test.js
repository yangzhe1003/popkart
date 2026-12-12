const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
for (const file of ['assets/route','assets/track-routes','assets/glacier-boundary','tracks','karts','item-race','driving']) {
  require('../'+file+'.js');
}

const {cars} = KartGarage;
const expectedRivals = {1:4, 2:5, 3:6, 4:7, 5:8};

for (const mode of ['race','item']) {
  test(mode+' · every difficulty has a spaced grid and a clear launch', () => {
    for (const track of KartTracks) {
      const race = new KartPhysics.Race(mode,track,cars[0]);
      const count = expectedRivals[track.difficulty];
      assert.equal(race.rivals.length,count,track.id);
      assert.equal(race.rank,count+1,track.id);
      if (track.baseId) assert.equal(count,KartTracks.find(t=>t.id===track.baseId).rivalCount);
      const positions = [race];
      race.rivals.forEach((r,i)=>{
        r.kart = cars[(i+1)%cars.length];
        assert.equal(r.index,i);
        assert.ok(r.distance>race.distance && r.distance<0,track.id);
        const p = race.course.pose(r.distance,r.lane);
        assert.ok(r.lane>=-p.left+1.55 && r.lane<=p.right-1.55,track.id);
        for (const prev of positions) assert.ok(Math.hypot(prev.x-p.x,prev.z-p.z)>4,track.id);
        positions.push(p);
      });

      const gas = new Set(['KeyW']);
      race.countdown = .1;
      for (let i=0; i<189; i++) race.update(1/90,gas);
      assert.ok(race.events.includes('mini'));
      assert.ok(!race.events.includes('crash'),track.id);
      for (let i=0; i<360; i++) race.update(1/90,gas);
      for (const r of race.rivals) {
        assert.ok(r.distance>60 && Number.isFinite(r.speed) && Number.isFinite(r.lane),track.id);
      }
    }
  });
}

test('time trial and practice stay solo at every difficulty', () => {
  for (const mode of ['time','practice']) for (const track of KartTracks) {
    const race = new KartPhysics.Race(mode,track,cars[0]);
    assert.equal(race.rivals.length,0);
    assert.equal(race.distance,0);
    assert.equal(race.rank,1);
  }
});

test('item pickups work at every rank, from the leader to the last kart', t => {
  t.mock.method(Math,'random',()=>0);
  for (const track of KartTracks) {
    const race = new KartPhysics.Race('item',track,cars[0]);
    const {items} = race;
    const box = items.boxes[0];
    assert.equal(items.cars.length,expectedRivals[track.difficulty]+1);
    for (let ahead=0; ahead<items.cars.length; ahead++) {
      race.rivals.forEach((r,i)=>r.distance=box.distance+(i<ahead ? 10 : -10));
      race.distance=box.distance;
      race.lane=race.gear.lastLane=box.lane;
      race.gear.lastDistance=box.distance-.1;
      box.readyAt=0;
      items.collect(race);
      const item = race.gear.slots.shift();
      assert.ok(KartItems.names[item],track.id+' rank '+(ahead+1));
      if (!ahead) assert.equal(item,'banana');
      if (ahead===race.rivals.length) assert.equal(item,'shield');
    }
  }
});
