const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
for (const file of ['assets/route','assets/track-routes','assets/glacier-boundary','tracks','karts','item-race','driving']) {
  require('../'+file+'.js');
}

const lapsByTrack = {village:2, forest:3, desert:3, glacier:3, mine:3, castle:3};
for (const track of KartTracks) {
  const expected = lapsByTrack[track.baseId || track.id];
  test(track.name+' · '+expected+' timed laps and item placement', () => {
    assert.equal(track.lapCount,expected);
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
    assert.ok(race.done);
    assert.equal(race.laps.length,expected);
    assert.equal(race.lap,expected);
    assert.equal(race.events.filter(event=>event==='lap').length,expected-1);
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
    assert.ok(race.done);
    assert.equal(race.laps.length,track.lapCount);
  });
}

for (const mode of ['race','item']) {
  test(mode+' · the first rival starts the countdown only on the final crossing', () => {
    for (const track of KartTracks) {
      const race = new KartPhysics.Race(mode,track,KartGarage.cars[0]);
      const rival = race.rivals[0];
      race.countdown = 0;
      for (let lap=1; lap<=track.lapCount; lap++) {
        rival.distance = lap*race.course.length-.1;
        rival.speed = 40;
        race.update(1/90,new Set());
        const final = lap===track.lapCount;
        assert.equal(rival.finish,final ? race.elapsed : 0,track.name);
        assert.equal(race.finishDeadline,final ? race.elapsed+10 : null,track.name);
      }
    }
  });
}

test('practice continues beyond the scheduled number of laps', () => {
  for (const track of KartTracks) {
    const race = new KartPhysics.Race('practice',track,KartGarage.cars[0]);
    race.countdown = 0;
    race.distance = (track.lapCount+1)*race.course.length;
    race.update(1/90,new Set());
    assert.equal(race.done,false,track.name);
    assert.equal(race.lap,track.lapCount+2);
    assert.equal(race.laps.length,track.lapCount+1);
    assert.equal(race.finishDeadline,null);
  }
});
