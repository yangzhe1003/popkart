// Run with node --test tests/handling.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
for (const file of ['assets/route','assets/track-routes','assets/glacier-boundary','tracks','karts','driving']) require('../'+file+'.js');

const {cars, performanceOn} = KartGarage;
const {Race, angle} = KartPhysics;
const ice = KartTracks.find(track => track.id === 'glacier');
const asphalt = KartTracks.find(track => track.id === 'village');
const dt = 1/90;
function flat(track, car) {
  const race = new Race('time', track, car);
  race.countdown = 0;
  race.grade = 0;
  // Isolate tire response from walls, hills and lap gates.
  race.moveOnRoad = () => ({heading:race.heading});
  return race;
}

for (const track of KartTracks) {
  test(track.name+' · garage values and handling', () => {
    for (const car of cars) {
      const race = flat(track,car);
      const stats = performanceOn(car,track);
      race.update(dt,new Set(['KeyW']));
      assert.ok(Math.abs(race.speed/dt - 24*stats.acceleration)<1e-8);
      race.speed = 57;
      race.update(dt,new Set(['KeyS']));
      assert.ok(Math.abs((57-race.speed)/dt - 35*stats.grip)<1e-8);
      const keys = new Set(['ShiftLeft','KeyA','KeyW']);
      let peak = 0;
      for(let i=0;i<120;i++){
        race.update(dt,keys);
        const slip = Math.abs(angle(race.heading-race.travel))*180/Math.PI;
        peak = Math.max(peak, slip);
        assert.ok(slip<=stats.driftAngle+1e-8);
      }
      assert.ok(peak>stats.driftAngle*.85,car.name);
    }
  });
}
test('ice favors grip, sand rewards traction', () => {
  const solid = cars.find(car=>car.id==='solid4');
  const burst = cars.find(car=>car.id==='burst6');
  const sand = KartTracks.find(track=>track.id==='desert');
  assert.ok(performanceOn(solid,ice).grip > performanceOn(burst,ice).grip);
  assert.ok(performanceOn(burst,asphalt).acceleration > performanceOn(solid,asphalt).acceleration);
  assert.ok(performanceOn(burst,sand).acceleration < performanceOn(solid,sand).acceleration);
  for(const car of cars) {
    assert.ok(performanceOn(car,ice).driftAngle > performanceOn(car,asphalt).driftAngle);
  }
});

test('glacier bends use the ice outline even outside the racing line', () => {
  const race = new Race('time',ice,cars[0]);
  for(const [index,x,z] of [[333,795,-461],[488,390,-485],[526,292,-399]]){
    Object.assign(race,{index,x,z,s:race.course.road[index].s,speed:55,travel:0,heading:0,drift:1});
    race.moveOnRoad(dt,.5);
    assert.equal(race.x,x);
    assert.equal(race.z,z+.5);
    assert.equal(race.heading,0);
    assert.equal(race.travel,0);
    assert.equal(race.speed,55);
    assert.equal(race.drift,1);
  }
  assert.ok(race.shoreline(338,-617),'the actual shore still blocks the kart');
});

test('glacier: two laps across five lines with each kart', () => {
  for(const car of cars)for(const lane of [-12,-6,0,6,12]){
    const race = new Race('time',ice,car);
    race.countdown = 0;
    const keys = new Set(['KeyW']);
    for(let i=0;i<18000 && !race.done;i++){
      const target = race.course.pose(race.s+28,lane);
      const turn = angle(Math.atan2(target.x-race.x,target.z-race.z)-race.heading);
      keys.delete('KeyA');keys.delete('KeyD');
      if(Math.abs(turn)>.035)keys.add(turn>0?'KeyA':'KeyD');
      race.update(dt,keys);
    }
    assert.ok(race.done,car.name+' lane '+lane);
  }
});

const gas = new Set(['ArrowUp']);
const released = new Set();
function checkManualMini(race, kind) {
  assert.equal(race.miniReady,kind);
  assert.equal(race.miniBoost,0);
  race.update(dt,gas);
  assert.equal(race.miniBoost,0,'holding gas must not fire');
  race.update(dt,released);
  race.update(dt,new Set(['KeyW']));
  assert.equal(race.miniReady,'');
  assert.ok(race.miniBoost>0);
  race.update(dt,released);
  race.update(dt,gas);
  assert.equal(race.events.filter(e=>e==='mini').length,1);
}

test('start requires a fresh press after GO', () => {
  const race = new Race('time',asphalt,cars[0]);
  while(race.countdown)race.update(dt,gas);
  checkManualMini(race,'起步喷');
  const late = new Race('time',asphalt,cars[0]);
  while(late.elapsed<.41)late.update(dt,released);
  late.update(dt,gas);
  assert.equal(late.miniBoost,0);
});

function finishDrift(steps) {
  const race = flat(asphalt,cars[0]);
  race.speed=40;
  const keys = new Set(['ArrowUp','ShiftLeft','KeyA']);
  for(let i=0;i<steps;i++)race.update(dt,keys);
  race.update(dt,gas);
  return race;
}
test('drift release only arms a single manual boost', () => {
  checkManualMini(finishDrift(36),'漂移喷');
  assert.equal(finishDrift(12).miniReady,'');
  const expired=finishDrift(36);
  for(let i=0;i<52;i++)expired.update(dt,released);
  expired.update(dt,gas);
  assert.equal(expired.miniBoost,0);
  const reset=finishDrift(36);
  reset.recover();
  assert.equal(reset.miniReady,'');
});

test('a village crest lifts the kart and only arms a boost on touchdown', () => {
  const race = new Race('time',asphalt,cars[0]);
  race.countdown=0;
  const s=race.course.road[332].s-5;
  Object.assign(race,race.course.pose(s),{s,index:331,speed:55});
  race.travel=race.heading;
  let airborne=false;
  for(let i=0;i<180;i++){
    race.update(dt,gas);
    if(race.airTime){
      airborne=true;
      assert.ok(race.y>race.course.pose(race.s).y-1e-6);
      assert.equal(race.miniReady,'');
    }else if(airborne)break;
  }
  assert.ok(airborne);
  checkManualMini(race,'落地喷');
});
