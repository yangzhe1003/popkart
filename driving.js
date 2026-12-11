/* Each circuit uses its own world coordinates, asphalt widths and lap distance. */
(function () {
  'use strict';
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const loop = (x, n) => (x % n + n) % n;
  const angle = x => Math.atan2(Math.sin(x), Math.cos(x));
  const blend = (current, desired, rate, dt) => current + (desired - current) * (1 - Math.exp(-rate * dt));
  // Release the throttle first, then blend in the brake. Integrating only
  // until zero also handles a very slow or reversing kart crossing the line.
  function brakeAfterLine(car, dt, age) {
    const before = car.speed, speed = Math.abs(before);
    const pressure = clamp((age - dt * .5 - .18) / .48, 0, 1);
    const deceleration = 3 + 26 * pressure * pressure * (3 - 2 * pressure);
    car.speed = Math.sign(before) * Math.max(0, speed - deceleration * dt);
    return (before + car.speed) * .5 * Math.min(dt, speed / deceleration);
  }
  function makeCourse(rows) {
    const road = rows.map(([x, y, z, left, right], i) => {
      const next = rows[(i + 1) % rows.length];
      const dx = next[0] - x, dz = next[2] - z;
      const len = Math.hypot(dx, dz);
      return {x, y, z, left, right, dx:dx/len, dz:dz/len, len, heading:Math.atan2(dx,dz), s:0};
    });
    let length = 0;
    for (const piece of road) { piece.s = length; length += piece.len; }
    function segmentAt(distance) {
      const s = loop(distance, length);
      let lo = 0, hi = road.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (road[mid].s <= s) lo = mid; else hi = mid - 1;
      }
      return [lo, s - road[lo].s];
    }
    function sample(i, along, lane) {
      const a = road[i], b = road[(i + 1) % road.length], f = along / a.len;
      const nextHeading = road[(i + (f < .5 ? road.length - 1 : 1)) % road.length].heading;
      const heading = a.heading + angle(nextHeading - a.heading) * Math.abs(f - .5);
      return {x:a.x + a.dx * along - Math.cos(heading) * lane, z:a.z + a.dz * along + Math.sin(heading) * lane,
        y:a.y + (b.y-a.y)*f, heading, grade:(b.y-a.y)/a.len, left:a.left+(b.left-a.left)*f, right:a.right+(b.right-a.right)*f};
    }
    function pose(s, lane=0) { const [i, along] = segmentAt(s); return sample(i, along, lane); }
    function locate(x, z, index) {
      let best = null, min = Infinity;
      for (let off=-6;off<=6;off++) {
        const i = loop(index + off, road.length), a = road[i];
        const along = clamp((x-a.x)*a.dx+(z-a.z)*a.dz,0,a.len);
        const dx = x-a.x-along*a.dx, dz = z-a.z-along*a.dz;
        const d = dx*dx+dz*dz;
        if (d < min) {
          min = d;
          best = {i, along, s:a.s+along, lane:-dx*a.dz+dz*a.dx};
        }
      }
      return best;
    }
    return {road,length,segmentAt,sample,pose,locate};
  }
  const village=makeCourse(window.KartRoute);
  class Race {
    constructor(mode, track=window.KartTracks?.[0], kart) {
      this.track=track;
      this.kart=kart;
      const {acceleration=1,steering=1,driftDrag=1,boost=1,topSpeed=1}=kart?.tuning ?? kart ?? {};
      this.tuning={acceleration,steering,driftDrag,boost,topSpeed};
      this.course=track && track.rows!==window.KartRoute ? makeCourse(track.rows) : village;
      const {length,segmentAt,pose}=this.course;
      this.mode=mode; this.elapsed=0; this.countdown=3; this.done=false; this.rank=1;
      this.runoutTime=0;
      this.laps=[]; this.lapStart=0; this.lap=1; this.nextGate=length/4;
      this.speed=0; this.drift=0; this.driftTime=0; this.slide=0; this.charge=0;
      this.bottles=0; this.boost=0; this.miniBoost=0; this.steer=0; this.crashDelay=0;
      this.distance=0; this.index=0; this.s=0; this.lane=0; this.turnBack=0; this.events=[];
      const opponents=mode==='race'||mode==='item';
      if(opponents){
        this.distance=-16;this.s=loop(this.distance,length);this.index=segmentAt(this.s)[0];this.lane=3.4;
      }
      Object.assign(this,pose(this.s,this.lane));this.travel=this.heading;
      this.rivals=opponents?[-3.4,3.4,-3.4].map((lane,i)=>({distance:[-15.9,-7,-7][i],lane,speed:0,finish:0,index:i})): [];
      this.items=mode==='item'?new window.KartItems.ItemRace(this):null;
      this.rank=this.rivals.length+1;
    }
    recover() {
      const point=this.course.pose(this.s); Object.assign(this,point);
      this.speed=0;this.travel=this.heading;this.lane=0;this.steer=0;this.slide=0;this.drift=0;this.driftTime=0;this.boost=0;this.miniBoost=0;this.turnBack=0;
      if(this.gear)this.gear.lastLane=0;
      this.events.push('recovered');
    }
    nitro() {
      if(this.bottles && this.boost<=0 && this.countdown<=0 && !this.done){
        this.bottles--;this.boost=2.8;this.events.push('boost');
      }
    }
    update(dt, keys) {
      if(this.done)return;
      if(this.countdown>0) {
        const before=Math.ceil(this.countdown);this.countdown=Math.max(0,this.countdown-dt);
        if(Math.ceil(this.countdown)!==before)this.events.push(this.countdown?'tick':'go');
        return;
      }
      const {length}=this.course;
      this.elapsed+=dt;
      const gas=keys.has('ArrowUp')||keys.has('KeyW'), brake=keys.has('ArrowDown')||keys.has('KeyS');
      const turn=Number(keys.has('ArrowLeft')||keys.has('KeyA'))-Number(keys.has('ArrowRight')||keys.has('KeyD'));
      const handbrake=keys.has('ShiftLeft')||keys.has('ShiftRight');
      const stunned=this.gear && this.gear.hitUntil>this.elapsed;
      this.crashDelay=Math.max(0,this.crashDelay-dt);
      this.boost=Math.max(0,this.boost-dt);this.miniBoost=Math.max(0,this.miniBoost-dt);
      if(!stunned && handbrake && turn && this.speed>13 && !this.drift){this.drift=turn;this.driftTime=0;}
      if(this.drift && (!handbrake || this.speed<8)){
        if(this.driftTime>.32 && gas){this.miniBoost=.48;this.events.push('mini');}
        this.drift=0;this.driftTime=0;
      }
      this.driftTime+=this.drift?dt:0;
      this.steer=blend(this.steer,turn,turn?7:10,dt);
      const boosting=this.boost>0, mini=this.miniBoost>0;
      const max=(boosting?80:mini?66:57)*this.tuning.topSpeed;
      if(stunned)this.speed=blend(this.speed,0,this.gear.hitKind==='fly'?4.6:2.6,dt);
      else if(brake && this.speed>1)this.speed=Math.max(0,this.speed-35*dt);
      else if(brake && !gas)this.speed=Math.max(-10,this.speed-12*dt);
      else if(gas || boosting || mini){
        const driveForce=boosting?42*this.tuning.boost:mini?32*this.tuning.boost:24*this.tuning.acceleration;
        const acceleration=driveForce*(1-.65*clamp(this.speed/max,0,1));
        const driveAcceleration=this.drift && !boosting && !mini ? acceleration*.10 : acceleration;
        this.speed=Math.min(Math.max(this.speed,max),this.speed+(driveAcceleration-this.grade*10)*dt);
      }else this.speed=blend(this.speed,0,.22,dt);
      if(this.speed>max)this.speed=Math.max(max,this.speed-15*dt);
      const rate=(1.87-.66*Math.min(1,Math.abs(this.speed)/57))*(this.drift?1.32:1)*this.tuning.steering;
      const driftTurn=this.drift ? this.steer*.72+this.drift*.28 : this.steer;
      this.heading+=driftTurn*rate*clamp(Math.abs(this.speed)/6,0,1)*Math.sign(this.speed)*dt;
      this.travel+=angle(this.heading-this.travel)*(1-Math.exp(-(this.drift?2.7:9)*dt));
      const slip=angle(this.heading-this.travel);
      if(this.drift && this.speed>0){
        // Sliding tires shed more speed as the kart moves farther sideways.
        const lateralSpeed=Math.abs(this.speed*Math.sin(slip));
        const scrubRate=(.17+.004*lateralSpeed)*this.tuning.driftDrag;
        this.speed*=Math.exp(-scrubRate*dt);
      }
      this.slide=blend(this.slide,this.drift?this.drift*.18+slip*.30:slip*.16,7,dt);
      if(!this.items && this.drift && this.bottles<2){
        this.charge+=(.16+Math.min(.75,Math.abs(slip))*.42)*clamp(this.speed/40,0,1.4)*dt;
        if(this.charge>=1){this.bottles++;this.charge=0;this.events.push('charged');}
      }
      const surface=this.moveOnRoad(dt,this.speed*dt);
      this.turnBack=Math.cos(this.heading-surface.heading)<-.45 && this.speed>5?this.turnBack+dt:0;
      this.updateRivals(dt);
      if(this.items)this.items.update();
      while(this.distance+1e-5>=this.nextGate){
        const gates=Math.round(this.nextGate/(length/4));this.nextGate=(gates+1)*length/4;
        if(gates%4===0){
          this.laps.push(this.elapsed-this.lapStart);this.lapStart=this.elapsed;
          if(this.mode!=='practice' && this.lap>=2){
            this.done=true;this.boost=0;this.miniBoost=0;this.drift=0;
            this.events.push('finish');break;
          }
          this.lap++;this.events.push('lap');
        }
      }
    }
    moveOnRoad(dt,distance) {
      const {road,length,locate,sample}=this.course;
      this.x+=Math.sin(this.travel)*distance;this.z+=Math.cos(this.travel)*distance;
      const hit=locate(this.x,this.z,this.index);
      const surface=sample(hit.i,hit.along,0);
      const lane=clamp(hit.lane,-surface.left+1.55,surface.right-1.55);
      if(Math.abs(hit.lane-lane)>.015){
        const p=road[hit.i];this.x=p.x+p.dx*hit.along-p.dz*lane;this.z=p.z+p.dz*hit.along+p.dx*lane;
        const tangent=surface.heading+(Math.cos(this.travel-surface.heading)<0?Math.PI:0);
        const impact=Math.abs(Math.sin(this.travel-tangent))*Math.abs(this.speed);
        if(!this.done && this.crashDelay<=0 && impact>3){
          this.speed*=Math.max(.48,1-impact*.018);this.crashDelay=.45;this.events.push('crash');this.drift=0;
        }
        this.travel+=angle(tangent-this.travel)*(1-Math.exp(-12*dt));
        this.heading+=angle(tangent-this.heading)*(1-Math.exp(-4*dt));
      }
      let delta=hit.s-this.s;
      if(delta>length/2)delta-=length;if(delta<-length/2)delta+=length;
      this.distance+=delta;this.s=hit.s;this.index=hit.i;this.lane=lane;this.y=surface.y;this.grade=surface.grade;
      return surface;
    }
    // Expose the same finish timestamp as the rivals for targeting and pickups.
    get finish(){return this.done ? this.elapsed : 0;}
    get worldTime(){return this.elapsed+this.runoutTime;}
    coastAfterFinish(dt) {
      this.runoutTime+=dt;
      if(this.speed!==0){
        const reversing=this.speed<0;
        const distance=brakeAfterLine(this,dt,this.runoutTime);
        // Aim along the current lane so an angled or drifting finish unwinds
        // continuously, including on circuits that bend past the line.
        const ahead=this.course.pose(this.s+Math.max(5,Math.abs(this.speed)*.36),this.lane);
        const target=Math.atan2(ahead.x-this.x,ahead.z-this.z)+(reversing?Math.PI:0);
        this.travel+=clamp(angle(target-this.travel),-1.65*dt,1.65*dt);
        this.heading+=clamp(angle(this.travel-this.heading),-1.45*dt,1.45*dt);
        this.slide=blend(this.slide,0,6,dt);
        this.steer=blend(this.steer,0,7,dt);
        this.moveOnRoad(dt,distance);
      }
      this.updateRivals(dt);
      if(this.items)this.items.update();
    }
    updateRivals(dt) {
      const {pose,length}=this.course;
      const now=this.worldTime;
      for(const r of this.rivals){
        if(r.finish){r.distance+=brakeAfterLine(r,dt,now-r.finish);continue;}
        const p=pose(r.distance), ahead=pose(r.distance+26);
        const curve=Math.min(1,Math.abs(angle(ahead.heading-p.heading)));
        let target=([47,50,53][r.index]-curve*19)+Math.sin(r.distance*.005+r.index)*1.7;
        let response=.57;
        if(r.gear?.hitUntil>now){target=0;response=r.gear.hitKind==='fly'?4.6:2.6;}
        else if(r.gear?.boostUntil>now){target+=23;response=1;}
        r.speed=blend(r.speed,target,response,dt);
        r.distance+=r.speed*dt;
        if(r.distance>=length*2){r.finish=now;continue;}
        const racingLine=this.items?[-7.3,7.3,-2.4]:[-3.4,3.4,.3];
        const surface=pose(r.distance);
        const laneTarget=clamp(racingLine[r.index]+Math.sin(r.distance*.015+r.index)*.8,
          -Math.min(surface.left,ahead.left)+1.55,Math.min(surface.right,ahead.right)-1.55);
        r.lane=clamp(blend(r.lane,laneTarget,2,dt),-surface.left+1.55,surface.right-1.55);
        if(this.done)continue;
        const gap=loop(r.distance-this.s+length/2,length)-length/2;
        if(Math.abs(gap)<3.5 && Math.abs(this.lane-r.lane)<2.6 && this.crashDelay<=0){
          this.speed*=.86;this.crashDelay=.65;this.events.push('crash');
          const nudge=this.lane>=r.lane?.8:-.8;
          this.x-=Math.cos(p.heading)*nudge;this.z+=Math.sin(p.heading)*nudge;
        }
      }
      if(!this.done)this.rank=1+this.rivals.filter(r=>r.finish||r.distance>this.distance).length;
    }
  }
  window.KartPhysics={Race,angle,clamp,pose:village.pose,road:village.road,length:village.length};
})();
