const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
for (const file of ['assets/route','assets/track-routes','assets/glacier-boundary','tracks','karts','item-race','driving']) {
  require('../'+file+'.js');
}

for (const track of KartTracks.filter(t => t.baseId)) {
  test(track.name+' · two timed laps and item placement', () => {
    const race = new KartPhysics.Race('time',track,KartGarage.cars[0]);
    const keys = new Set();
    race.countdown = 0;
    // Follow the centerline through the real movement and checkpoint logic.
    for (let i=0; i<30000 && !race.done; i++) {
      const target = race.course.pose(race.s+1);
      race.heading = race.travel = Math.atan2(target.x-race.x,target.z-race.z);
      race.speed = 28;
      race.update(1/90,keys);
      assert.ok(Math.abs(race.lane)<1);
    }
    assert.equal(race.laps.length,2);
    const {items} = new KartPhysics.Race('item',track,KartGarage.cars[0]);
    assert.ok(items.boxes.length);
    for (const {lane,point} of items.boxes) assert.ok(lane>-point.left && lane<point.right);
  });
}

for (const track of KartTracks.filter(t => t.baseId)) {
  test(track.name+' · finish with throttle and steering inputs', () => {
    const race = new KartPhysics.Race('time',track,KartGarage.cars[0]);
    race.countdown = 0;
    const keys = new Set(['KeyW']);
    for (let i=0; i<22000 && !race.done; i++) {
      const target = race.course.pose(race.s+28);
      const turn = KartPhysics.angle(Math.atan2(target.x-race.x,target.z-race.z)-race.heading);
      keys.delete('KeyA');
      keys.delete('KeyD');
      if (Math.abs(turn)>.035) keys.add(turn>0?'KeyA':'KeyD');
      race.update(1/90,keys);
    }
    assert.equal(race.laps.length,2);
  });
}
