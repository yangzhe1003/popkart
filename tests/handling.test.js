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
function driveFor(race, seconds, keys, step=dt) {
  for(let left=seconds;left>1e-7;left-=step)race.update(Math.min(left,step),keys);
}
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

test('each mini pulls ahead of full throttle within 200 ms, even at cruising speed', () => {
  for(const [kind,speed] of [['起步喷',0],['漂移喷',50],['落地喷',57]]){
    const normal=flat(asphalt,cars[0]);
    normal.speed=speed;
    driveFor(normal,.2,gas);
    const speeds=[1/90,1/120,1/144].map(step=>{
      const race=flat(asphalt,cars[0]);
      race.speed=speed;
      race.readyMini(kind);
      driveFor(race,.2,gas,step);
      assert.ok(race.speed-normal.speed>=6,kind);
      return race.speed;
    });
    assert.ok(Math.max(...speeds)-Math.min(...speeds)<.1,kind);
  }
});

test('a high-speed mini stays below nitro speed and settles back to cruising speed', () => {
  for(const car of cars){
    const race=flat(asphalt,car);
    const cruise=57*race.tuning.topSpeed;
    race.speed=cruise;
    race.readyMini('落地喷');
    driveFor(race,.46,gas);
    assert.ok(race.speed>=cruise+10 && race.speed<80*race.tuning.topSpeed,car.name);
    driveFor(race,1,gas);
    assert.equal(race.speed,cruise);
  }
});

test('nitro takes over without stacking the initial mini push', () => {
  const mini=flat(asphalt,cars[0]),normal=flat(asphalt,cars[0]);
  mini.speed=40;
  mini.readyMini('漂移喷');
  driveFor(mini,.05,gas);
  normal.speed=mini.speed;
  for(const race of [mini,normal]){
    race.bottles=1;
    race.nitro();
    driveFor(race,.1,gas);
  }
  assert.equal(mini.speed,normal.speed);
});

test('holding gas through the countdown still requires a fresh press', () => {
  const race = new Race('time',asphalt,cars[0]);
  while(race.countdown)race.update(dt,gas);
  checkManualMini(race,'起步喷');
  const late = new Race('time',asphalt,cars[0]);
  while(late.elapsed<.41)late.update(dt,released);
  late.update(dt,gas);
  assert.equal(late.miniBoost,0);
});

test('a fresh press up to 150 ms early fires exactly at GO, including the crossing step', () => {
  for(const lead of [.151,.15,.05,dt]){
    const race=new Race('time',asphalt,cars[0]);
    race.countdown=lead;
    driveFor(race,lead-dt,gas);
    assert.equal(race.miniBoost,0);
    assert.equal(race.speed,0);
    race.update(dt,gas);
    assert.deepEqual(race.events,lead<=.15?['go','mini']:['go']);
    assert.equal(race.countdown,0);
    driveFor(race,.1,gas);
    assert.equal(race.events.filter(e=>e==='mini').length,lead<=.15?1:0);
  }
});

test('GO preserves the rest of the step and judges taps by press time at the closing edge', () => {
  for(const step of [1/90,1/120,1/144]){
    const race=new Race('time',asphalt,cars[0]);
    driveFor(race,3,released,step);
    assert.deepEqual(race.events,['tick','tick','go']);
    driveFor(race,.4,released,step);
    race.readThrottle(gas);
    race.readThrottle(released);
    race.update(step,released);
    assert.ok(race.miniBoost>0);
  }
  const race=new Race('time',asphalt,cars[0]);
  race.countdown=.003;
  race.update(.01,released);
  assert.ok(Math.abs(race.elapsed-.007)<1e-9);
  driveFor(race,.394,released);
  race.update(dt,gas);
  assert.equal(race.miniBoost,0);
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

test('drift boost accepts either order of throttle and Shift release, only after a full drift', () => {
  const drifting=new Set(['ShiftLeft','KeyA']);
  const accelerating=new Set([...drifting,'KeyW']);
  for(const [duration,lead,valid] of [[.32,.15,true],[.32,0,true],[.32,.151,false],[.319,.1,false]]){
    const race=flat(asphalt,cars[0]);
    race.speed=40;
    driveFor(race,duration-lead,drifting);
    driveFor(race,lead,accelerating);
    assert.equal(race.miniBoost,0);
    race.update(dt,gas);
    assert.equal(race.miniBoost>0,valid);
  }
});

function villageCrest() {
  const race = new Race('time',asphalt,cars[0]);
  race.countdown=0;
  const s=race.course.road[332].s-5;
  Object.assign(race,race.course.pose(s),{s,index:331,speed:55});
  race.travel=race.heading;
  return race;
}
test('a village crest lifts the kart and only arms a boost on touchdown', () => {
  const race=villageCrest();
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

test('a tap just before or on the landing step fires once on contact, never in midair', () => {
  // Replay the same jump with a tap between steps so the approach speed stays identical.
  const reference=villageCrest();
  for(let i=0;i<180 && !reference.miniReady;i++)reference.update(dt,released);
  assert.equal(reference.miniReady,'落地喷');
  for(const steps of [1,10,14]){
    const race=villageCrest();
    driveFor(race,reference.elapsed-steps*dt,released);
    assert.ok(race.airTime>0);
    race.readThrottle(gas);
    race.readThrottle(released);
    driveFor(race,(steps-1)*dt,released);
    assert.ok(race.airTime>0);
    assert.equal(race.miniBoost,0);
    race.update(dt,released);
    assert.equal(race.airTime,0);
    assert.equal(race.miniBoost>0,steps*dt<=.15);
    race.update(dt,gas);
    assert.deepEqual(race.events,['mini']);
  }
});

test('braking and pausing discard an early press', () => {
  for(const brake of [true,false]){
    const race=new Race('time',asphalt,cars[0]);
    race.countdown=.1;
    race.update(dt,gas);
    if(brake)race.update(dt,new Set(['KeyS']));
    else race.resetInput();
    driveFor(race,.1,released);
    assert.deepEqual(race.events,['go']);
    race.update(dt,gas);
    assert.deepEqual(race.events,['go','mini']);
  }
});
