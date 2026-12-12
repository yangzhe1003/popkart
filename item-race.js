(() => {
  'use strict';
  const names = {banana:'香蕉皮', fly:'水苍蝇', shield:'护盾', boost:'加速器'};
  function itemName(item,kart){return item==='boost'&&kart?.itemBoost ? kart.itemBoost.name : names[item];}
  const draws = [
    ['banana','banana','shield','shield','boost'],
    ['banana','fly','fly','shield','boost'],
    ['banana','fly','fly','shield','boost','boost'],
    ['shield','fly','fly','boost','boost','boost']
  ];

  class ItemRace {
    constructor(race) {
      const {length, pose} = race.course;
      this.race = race;
      this.cars = [race, ...race.rivals];
      this.boxes = [];
      this.peels = [];
      this.flies = [];
      this.effects = [];
      for (const car of this.cars) {
        car.gear = {slots:[], shieldUntil:0, hitUntil:0, hitKind:'', hitEffect:null, immuneUntil:0,
          boostUntil:0, boostDuration:2.8, nextUse:0, lastDistance:car.distance, lastLane:car.lane};
      }
      if(race.track?.pickups){
        for(const [distance,lane] of race.track.pickups){
          this.boxes.push({row:this.boxes.length,distance,lane,point:pose(distance,lane),readyAt:0});
        }
        return;
      }
      for (let row = 0; row < 16; row++) {
        const distance = length * (.02 + row / 16);
        const road = pose(distance);
        const spacing = Math.min(2.8, (road.left - 2) / 3, (road.right - 2) / 3);
        for (const factor of [-3,-1,1,3]) {
          const lane = factor * spacing;
          this.boxes.push({row,distance,lane,point:pose(distance,lane),readyAt:0});
        }
      }
    }
    emit(kind, item, car, {position=car, source, target, text, sound}={}) {
      const {distance,lane} = position;
      const point = position === this.race ? position : position.point || this.race.course.pose(distance,lane);
      const effect = {kind,item,car,at:this.race.worldTime,distance,lane,x:point.x,y:point.y,z:point.z};
      if (source) effect.source = source;
      if (target !== undefined) effect.target = target;
      if (this.effects.length >= 40) this.effects.shift();
      this.effects.push(effect);
      this.race.events.push({effect,text,sound});
      return effect;
    }
    frontOf(car) {
      let front = null;
      for (const other of this.cars) {
        if (other !== car && !other.finish && other.distance > car.distance &&
            (!front || other.distance < front.distance)) front = other;
      }
      return front;
    }
    collect(car) {
      const {gear} = car, now = this.race.worldTime;
      const travel = car.distance - gear.lastDistance;
      if (travel <= 0 || gear.slots.length >= 2) return;
      const {length} = this.race.course;
      let closest = null, closestGap = Infinity;
      for (const box of this.boxes) {
        if (box.readyAt > now) continue;
        const lap = Math.floor((car.distance - box.distance) / length);
        const crossedAt = box.distance + lap * length;
        if (crossedAt <= gear.lastDistance) continue;
        const lane = gear.lastLane + (car.lane - gear.lastLane) * (crossedAt - gear.lastDistance) / travel;
        const gap = Math.abs(lane - box.lane);
        if (gap <= 3.15 && gap < closestGap) { closest = box; closestGap = gap; }
      }
      if (!closest) return;
      closest.readyAt = now + 1.65;
      const ahead = this.cars.filter(c => c !== car && (c.finish || c.distance > car.distance)).length;
      // Keep the defensive pool for the leader and scale the catch-up odds by field size.
      const pool = draws[Math.ceil(ahead * (draws.length-1) / (this.cars.length-1))];
      const item = pool[Math.floor(Math.random() * pool.length)];
      if (!gear.slots.length) gear.nextUse = now + .9 + Math.random() * .9;
      gear.slots.push(item);
      const player = car === this.race;
      const pickup=this.emit('pickup',item,car,{position:closest,text:player ? '获得' + itemName(item,car.kart) : undefined,sound:player ? 'pickup' : undefined});
      pickup.slot=gear.slots.length-1;
    }
    use(car) {
      const race = this.race, now = race.worldTime, gear = car.gear;
      if (race.countdown > 0 || car.finish || gear.hitUntil > now || !gear.slots.length) return;
      const item = gear.slots.shift(), player = car === race;
      if (item === 'boost') {
        gear.boostDuration = car.kart?.itemBoost?.duration ?? 2.8;
        if (player) car.boost = gear.boostDuration;
        else gear.boostUntil = now + gear.boostDuration;
        this.emit('boost',item,car);
      } else if (item === 'shield') {
        gear.shieldUntil = now + 3.2;
        this.emit('shield',item,car,{text:player ? '护盾开启' : undefined,sound:player ? 'shield' : undefined});
      } else if (item === 'banana') {
        const peel = {owner:car,distance:car.distance-4.1,lane:car.lane,start:now,expires:now+25};
        this.peels.push(peel);
        this.emit('deploy',item,car,{position:peel,text:player ? '已放下香蕉皮' : undefined});
      } else {
        const target = this.frontOf(car);
        let text;
        if (target) {
          this.flies.push({owner:car,target,distance:car.distance,lane:car.lane,start:now,arrival:now+1.4});
          if (target === race) text = '水苍蝇来袭！';
          else if (player) text = '水苍蝇已锁定前车';
        } else if (player) text = '前方无人，水苍蝇飞走了';
        this.emit('launch',item,car,{target,text,sound:target === race ? 'warning' : undefined});
      }
      gear.nextUse = now + .9 + Math.random() * .9;
    }
    hit(car, kind, owner) {
      const race = this.race, now = race.worldTime, gear = car.gear;
      if (car.finish || gear.immuneUntil > now) return;
      if (gear.shieldUntil > now) {
        gear.shieldUntil = 0;
        const text = car === race ? '护盾挡住了攻击' : owner === race ? '对手用护盾挡住了攻击' : undefined;
        this.emit('block',kind,car,{source:owner,text,sound:text ? 'shield' : undefined});
        return;
      }
      gear.hitKind = kind;
      gear.hitUntil = now + (kind === 'fly' ? 1.35 : .9);
      gear.immuneUntil = gear.hitUntil + 1.25;
      gear.boostUntil = 0;
      let text;
      if (car === race) {
        race.boost = 0; race.miniBoost = 0; race.drift = 0; race.driftTime = 0;
        text = kind === 'fly' ? '被水泡困住了' : '踩到香蕉皮了';
      } else if (owner === race) text = kind === 'fly' ? '水苍蝇困住了对手' : '对手踩中了香蕉皮';
      gear.hitEffect = this.emit('hit',kind,car,{source:owner,text,sound:text ? 'hit' : undefined});
    }
    update() {
      const race = this.race, now = race.worldTime, {length} = race.course;
      while (this.effects.length && now - this.effects[0].at >= 1.5) this.effects.shift();
      for (const car of this.cars) {
        const gear = car.gear;
        if (gear.hitEffect && now >= gear.hitUntil) {
          this.emit('release',gear.hitEffect.item,car,{source:gear.hitEffect.source});
          gear.hitEffect = null;
        }
        if (car.finish) continue;
        this.collect(car);
        gear.lastDistance = car.distance;
        gear.lastLane = car.lane;
        if (car === race || !gear.slots.length) continue;
        const item = gear.slots[0];
        const incoming = item === 'shield' && this.flies.some(f => f.target === car && f.arrival-now < .65);
        if (incoming || (now >= gear.nextUse &&
            (item !== 'fly' || gear.slots.length === 2 || this.frontOf(car)))) this.use(car);
      }
      for (let i = this.flies.length-1; i >= 0; i--) {
        const fly = this.flies[i];
        if (now < fly.arrival) continue;
        this.hit(fly.target, 'fly', fly.owner);
        this.flies.splice(i,1);
      }
      for (let i = this.peels.length-1; i >= 0; i--) {
        const peel = this.peels[i];
        if (peel.expires <= now) { this.peels.splice(i,1); continue; }
        const victim = this.cars.find(car => {
          if (car === peel.owner || car.finish || Math.abs(car.lane-peel.lane) > 2.25) return false;
          const delta = car.distance-peel.distance;
          return Math.abs(delta - Math.round(delta/length)*length) <= 2.4;
        });
        if (victim) { this.hit(victim,'banana',peel.owner); this.peels.splice(i,1); }
      }
    }
  }
  window.KartItems = {ItemRace,names,itemName};
})();
