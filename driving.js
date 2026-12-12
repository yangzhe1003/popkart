/* Each circuit uses its own world coordinates, asphalt widths and lap distance. */
(function () {
  'use strict';
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const loop = (x, n) => (x % n + n) % n;
  const angle = x => Math.atan2(Math.sin(x), Math.cos(x));
  const blend = (current, desired, rate, dt) => current + (desired - current) * (1 - Math.exp(-rate * dt));
  const timeEpsilon=1e-7;
  const miniLead=.15, miniWindows={'起步喷':.4,'漂移喷':.55,'落地喷':.5};
  const miniKick={duration:.15,acceleration:40};
  // Release the throttle first, then blend in the brake. Integrating only
  // until zero also handles a very slow or reversing kart crossing the line.
  function brakeAfterLine(car, dt, age) {
    const before = car.speed, speed = Math.abs(before);
    const pressure = clamp((age - dt * .5 - .18) / .48, 0, 1);
    const deceleration = 3 + 26 * pressure * pressure * (3 - 2 * pressure);
    car.speed = Math.sign(before) * Math.max(0, speed - deceleration * dt);
    return (before + car.speed) * .5 * Math.min(dt, speed / deceleration);
  }
  // Bucket the shoreline by Z so each physics step tests only nearby edges.
  function shoreline(rings){
    const bands=new Map(),edges=[];
    for(const ring of rings){
      let [x,z]=ring[ring.length-1];
      for(const [u,v] of ring){
        const dx=u-x,dz=v-z;
        const edge={x,z,v,dx,dz,len2:dx*dx+dz*dz};
        edges.push(edge);
        for(let i=Math.floor(Math.min(z,v)/16);i<=Math.floor(Math.max(z,v)/16);i++){
          if(!bands.has(i))bands.set(i,[]);
          bands.get(i).push(edge);
        }
        x=u;z=v;
      }
    }
    return (x,z)=>{
      let inside=false;
      for(const e of bands.get(Math.floor(z/16))||[]){
        if((e.z>z)!==(e.v>z) && x<e.x+(z-e.z)*e.dx/e.dz)inside=!inside;
      }
      if(inside)return null;
      let nearest=null,min=Infinity;
      for(const e of edges){
        const f=clamp(((x-e.x)*e.dx+(z-e.z)*e.dz)/e.len2,0,1);
        const dx=e.x+f*e.dx-x,dz=e.z+f*e.dz-z;
        const d=dx*dx+dz*dz;
        if(d<min){
          min=d;
          nearest={dx,dz};
        }
      }
      return nearest;
    };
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
  const gridSpacing=7;
  function makeRivals(count, playerDistance, mode) {
    // Stagger pairs ahead of the player, centering a lone front runner.
    // Leave the middle open for launch boosts before aiming for the item rows.
    const lines=mode==='item' ? [7.3,2.4,10.5] : [6.8,3.4,10.2];
    return Array.from({length:count},(_,index)=>{
      const row=Math.floor(index/2),side=index%2 ? 1 : -1;
      const solo=index===count-1 && count%2===1;
      const distance=playerDistance+(row+1)*gridSpacing;
      const startLine=side*(row%2 ? 5.2 : 8.6);
      const lane=solo ? 0 : startLine;
      const line=solo ? 0 : side*lines[row%lines.length];
      const pace=47+6*index/Math.max(1,count-1);
      return {distance,lane,startLine,line,pace,speed:0,finish:0,index};
    });
  }
  class Race {
    constructor(mode, track=window.KartTracks?.[0], kart) {
      this.track=track;
      if(track?.basin?.rings)this.shoreline=shoreline(track.basin.rings);
      this.kart=kart;
      this.tuning=window.KartGarage.performanceOn(kart,track);
      this.course=track && track.rows!==window.KartRoute ? makeCourse(track.rows) : village;
      const {length,segmentAt,pose}=this.course;
      this.mode=mode; this.elapsed=0; this.countdown=3; this.done=false; this.rank=1;
      this.runoutTime=0;
      this.resetInput();this.miniReady='';this.miniFrom=0;this.miniUntil=0;this.miniKickUntil=0;
      this.airTime=0;this.verticalSpeed=0;
      this.finishDeadline=null;
      this.totalLaps=mode==='practice'?Infinity:track.lapCount;
      this.laps=[]; this.lapStart=0; this.lap=1; this.nextGate=length/4;
      this.speed=0; this.drift=0; this.driftTime=0; this.slide=0; this.charge=0;
      this.bottles=0; this.boost=0; this.miniBoost=0; this.steer=0; this.crashDelay=0;
      const count=mode==='race'||mode==='item' ? track.rivalCount : 0;
      this.distance=count ? -gridSpacing*(1+Math.ceil(count/2)) : 0;
      this.s=loop(this.distance,length);this.index=segmentAt(this.s)[0];
      this.lane=0; this.turnBack=0; this.events=[];
      Object.assign(this,pose(this.s));
      if(count){
        // Face the start line even when the back row sits on a bend.
        const start=pose(0);
        this.heading=Math.atan2(start.x-this.x,start.z-this.z);
      }
      this.travel=this.heading;
      this.rivals=makeRivals(count,this.distance,mode);
      this.items=mode==='item'?new window.KartItems.ItemRace(this):null;
      this.rank=this.rivals.length+1;
    }
    recover() {
      const point=this.course.pose(this.s); Object.assign(this,point);
      this.speed=0;this.travel=this.heading;this.lane=0;this.steer=0;this.slide=0;this.drift=0;this.driftTime=0;this.boost=0;this.miniBoost=0;this.turnBack=0;
      this.cancelMini();this.airTime=0;this.verticalSpeed=0;
      if(this.gear)this.gear.lastLane=0;
      this.events.push('recovered');
    }
    nitro() {
      if(this.bottles && this.boost<=0 && this.countdown<=0 && !this.done){
        this.bottles--;this.boost=2.8;this.events.push('boost');
      }
    }
    resetInput() {
      this.gasHeld=false;this.gasPressedAt=null;
    }
    readThrottle(keys) {
      const gas=keys.has('ArrowUp')||keys.has('KeyW');
      // Both sides of GO share one clock. Keep a tap even if it ends before the next step.
      if(gas && !this.gasHeld)this.gasPressedAt=this.elapsed-this.countdown;
      this.gasHeld=gas;
      return gas;
    }
    cancelMini() {
      this.miniReady='';this.gasPressedAt=null;
    }
    readyMini(kind, at=this.elapsed) {
      this.miniReady=kind;
      this.miniFrom=at-miniLead;
      this.miniUntil=at+miniWindows[kind];
      this.tryMini(at);
    }
    tryMini(at=this.elapsed) {
      if(!this.miniReady)return;
      // Judge the press itself, even if the physics step ends just past the deadline.
      const press=this.gasPressedAt;
      if(press!==null && press>=this.miniFrom-timeEpsilon && press<=this.miniUntil+timeEpsilon){
        this.miniBoost=this.miniReady==='起步喷' ? .8 : .48;
        this.miniKickUntil=at+miniKick.duration;
        this.events.push('mini');
        this.cancelMini();
      }else if(this.elapsed>this.miniUntil+timeEpsilon)this.cancelMini();
    }
    update(dt, keys) {
      if(this.done)return;
      const gas=this.readThrottle(keys), brake=keys.has('ArrowDown')||keys.has('KeyS');
      if(this.countdown>0) {
        const before=this.countdown;
        this.countdown=before-dt>timeEpsilon ? before-dt : 0;
        if(Math.ceil(this.countdown)!==Math.ceil(before))this.events.push(this.countdown?'tick':'go');
        if(brake)this.cancelMini();
        if(this.countdown)return;
        if(!brake)this.readyMini('起步喷');
        dt-=before;
        if(dt<=timeEpsilon)return;
      }
      const {length}=this.course;
      // Include a crossing exactly at the deadline, never a later physics step.
      if(this.finishDeadline!==null)dt=Math.min(dt,this.remaining);
      const inputTime=this.elapsed;
      this.elapsed+=dt;
      const turn=Number(keys.has('ArrowLeft')||keys.has('KeyA'))-Number(keys.has('ArrowRight')||keys.has('KeyD'));
      const handbrake=keys.has('ShiftLeft')||keys.has('ShiftRight');
      const stunned=this.gear && this.gear.hitUntil>this.elapsed;
      this.crashDelay=Math.max(0,this.crashDelay-dt);
      this.boost=Math.max(0,this.boost-dt);this.miniBoost=Math.max(0,this.miniBoost-dt);
      const canMini=!stunned && !brake && !this.boost;
      if(!canMini)this.cancelMini();
      if(!this.airTime && !stunned && handbrake && turn && this.speed>13 && !this.drift){this.drift=turn;this.driftTime=0;}
      if(this.drift){
        this.miniReady='';
        if(!handbrake || this.speed<8){
          if(!handbrake && this.speed>=8 && this.driftTime+timeEpsilon>=.32 && canMini)this.readyMini('漂移喷',inputTime);
          this.drift=0;this.driftTime=0;
        }
      }else this.tryMini(inputTime);
      this.driftTime+=this.drift?dt:0;
      this.steer=blend(this.steer,turn,turn?7:10,dt);
      const boosting=this.boost>0, mini=this.miniBoost>0;
      const max=(boosting?80:mini?69:57)*this.tuning.topSpeed;
      if(stunned)this.speed=blend(this.speed,0,this.gear.hitKind==='fly'?4.6:2.6,dt);
      else if(brake && this.speed>1)this.speed=Math.max(0,this.speed-35*this.tuning.grip*dt);
      else if(brake && !gas)this.speed=Math.max(-10,this.speed-12*dt);
      else if(gas || boosting || mini){
        const driveForce=boosting?42*this.tuning.boost:mini?32*this.tuning.boost:24*this.tuning.acceleration;
        const acceleration=driveForce*(1-.65*clamp(this.speed/max,0,1));
        const driveAcceleration=this.drift && !boosting && !mini ? acceleration*.10 : acceleration;
        // Add the initial push independently of speed falloff, including partial steps.
        const kickTime=mini && !boosting ? clamp(this.miniKickUntil-inputTime,0,dt) : 0;
        const kick=miniKick.acceleration*this.tuning.boost*kickTime;
        this.speed=Math.min(Math.max(this.speed,max),this.speed+(driveAcceleration-this.grade*10)*dt+kick);
      }else this.speed=blend(this.speed,0,.22,dt);
      if(this.speed>max)this.speed=Math.max(max,this.speed-15*dt);
      const rate=(1.87-.66*Math.min(1,Math.abs(this.speed)/57))*(this.drift?1.32:1)*this.tuning.steering;
      const driftTurn=this.drift ? this.steer*.72+this.drift*.28 : this.steer;
      this.heading+=driftTurn*rate*clamp(Math.abs(this.speed)/6,0,1)*Math.sign(this.speed)*dt;
      // At full steering and 57 m/s, yaw rate / response gives the
      // sustained drift angle. Grip also determines normal tire recovery.
      const driftLimit=this.tuning.driftAngle*Math.PI/180;
      const response=this.drift ? 1.21*1.32*this.tuning.steering/driftLimit : 9*this.tuning.grip;
      this.travel+=angle(this.heading-this.travel)*(1-Math.exp(-response*dt));
      if(this.drift){
        const yaw=angle(this.heading-this.travel);
        this.travel+=yaw-clamp(yaw,-driftLimit,driftLimit);
      }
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
      const previousY=this.y, previousGrade=this.grade;
      const surface=this.moveOnRoad(dt,this.speed*dt);
      this.updateJump(dt,previousY,previousGrade,surface,canMini);
      this.turnBack=Math.cos(this.heading-surface.heading)<-.45 && this.speed>5?this.turnBack+dt:0;
      this.updateRivals(dt);
      if(this.items)this.items.update();
      while(this.distance+1e-5>=this.nextGate){
        const gates=Math.round(this.nextGate/(length/4));this.nextGate=(gates+1)*length/4;
        if(gates%4===0){
          this.laps.push(this.elapsed-this.lapStart);this.lapStart=this.elapsed;
          if(this.lap>=this.totalLaps){
            this.done=true;this.cancelMini();this.boost=0;this.miniBoost=0;this.drift=0;
            this.startFinishClock();break;
          }
          this.lap++;this.events.push('lap');
        }
      }
    }
    updateJump(dt,previousY,previousGrade,surface,canMini) {
      // Carry upward momentum over a crest. Ignore small seams and sideways crossings.
      if(!this.airTime){
        const forward=this.speed*Math.cos(this.travel-surface.heading);
        if(surface.grade==null || forward<22 || previousGrade<-.04 || previousGrade-surface.grade<=.1 || this.crashDelay)return;
        this.verticalSpeed=Math.min(10,previousGrade*forward);
      }
      const gravity=48;
      const height=previousY+this.verticalSpeed*dt-.5*gravity*dt*dt;
      if(height>surface.y){
        this.airTime+=dt;
        this.verticalSpeed-=gravity*dt;
        this.y=height;
        this.grade=this.verticalSpeed/Math.max(22,this.speed);
        this.drift=0;this.driftTime=0;this.miniReady='';
      }else{
        if(this.airTime+timeEpsilon>=.16 && canMini && !this.crashDelay && this.speed>8)this.readyMini('落地喷');
        this.airTime=0;
      }
    }
    moveOnRoad(dt,distance) {
      const {road,length,locate,sample}=this.course;
      this.x+=Math.sin(this.travel)*distance;this.z+=Math.cos(this.travel)*distance;
      const hit=locate(this.x,this.z,this.index);
      const surface=sample(hit.i,hit.along,0);
      const p=road[hit.i],soft=this.track?.softEdges,basin=this.track?.basin;
      let lane=hit.lane,contact=false;
      const onIce=this.shoreline && hit.i>=basin.start && hit.i<=basin.end;
      if(onIce){
        // The racing line measures progress only. A hairpin can switch the
        // nearest segment without the kart crossing any physical boundary.
        const edge=this.shoreline(this.x,this.z);
        if(edge){
          const depth=Math.hypot(edge.dx,edge.dz);
          const f=Math.min(1,(Math.abs(distance)+dt*6)/Math.max(depth,1e-6));
          this.x+=edge.dx*f;this.z+=edge.dz*f;
          lane+=(-p.dz*edge.dx+p.dx*edge.dz)*f;
          contact=(Math.sin(this.travel)*edge.dx+Math.cos(this.travel)*edge.dz)*distance<0;
        }
        // Passing alongside a jump should not lift the kart off flat ice.
        const ramp=clamp((20-Math.abs(lane))/6,0,1);
        surface.y=12.79+(surface.y-12.79)*ramp;
        surface.grade*=ramp;
      }else{
        const excess=lane-clamp(lane,-surface.left+1.55,surface.right-1.55);
        if(Math.abs(excess)>.015){
          if(soft){
            const lateral=distance*Math.sin(p.heading-this.travel);
            const limit=Math.max(0,Math.sign(excess)*lateral)+dt*6;
            const correction=clamp(excess,-limit,limit);
            this.x+=p.dz*correction;this.z-=p.dx*correction;
            lane-=correction;
            contact=excess*lateral>0;
          }else{
            lane-=excess;
            this.x=p.x+p.dx*hit.along-p.dz*lane;
            this.z=p.z+p.dz*hit.along+p.dx*lane;
            contact=true;
          }
        }
      }
      if(contact && onIce){
        // At a concave shore two edge tangents can trap the kart. Aim
        // back toward the next bend only while pushing against the edge.
        const direction=Math.cos(this.travel-surface.heading)*distance<0?-1:1;
        const ahead=this.course.pose(hit.s+direction*40);
        const escape=Math.atan2(ahead.x-this.x,ahead.z-this.z)+(this.speed<0?Math.PI:0);
        this.travel+=angle(escape-this.travel)*(1-Math.exp(-12*dt));
        this.heading+=angle(escape-this.heading)*(1-Math.exp(-6*dt));
      }else if(contact){
        const tangent=surface.heading+(Math.cos(this.travel-surface.heading)<0?Math.PI:0);
        const impact=Math.abs(Math.sin(this.travel-tangent))*Math.abs(this.speed);
        const graze=soft && impact<14;
        if(!graze && !this.done && this.crashDelay<=0 && impact>3){
          this.speed*=soft ? Math.max(.72,1-impact*.008) : Math.max(.48,1-impact*.018);
          this.crashDelay=soft ? .8 : .45;
          this.cancelMini();this.events.push('crash');this.drift=0;
        }
        this.travel+=angle(tangent-this.travel)*(1-Math.exp(-(graze?18:12)*dt));
        if(!graze)this.heading+=angle(tangent-this.heading)*(1-Math.exp(-4*dt));
      }
      let delta=hit.s-this.s;
      if(delta>length/2)delta-=length;if(delta<-length/2)delta+=length;
      this.distance+=delta;this.s=hit.s;this.index=hit.i;this.lane=lane;this.y=surface.y;this.grade=surface.grade;
      return surface;
    }
    // Expose the same finish timestamp as the rivals for targeting and pickups.
    get finish(){return this.done ? this.elapsed : 0;}
    startFinishClock(){
      if(this.rivals.length && this.finishDeadline===null)this.finishDeadline=this.worldTime+10;
    }
    get remaining(){
      return this.finishDeadline===null?Infinity:Math.max(0,this.finishDeadline-this.worldTime);
    }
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
        const tuning=r.tuning??=window.KartGarage.performanceOn(r.kart,this.track);
        let target=r.pace*tuning.topSpeed-curve*19/tuning.grip+Math.sin(r.distance*.005+r.index)*1.7;
        let response=.57*tuning.acceleration;
        if(r.gear?.hitUntil>now){target=0;response=r.gear.hitKind==='fly'?4.6:2.6;}
        else if(r.gear?.boostUntil>now){target+=23*tuning.boost;response=1;}
        r.speed=blend(r.speed,target,response,dt);
        r.distance+=r.speed*dt;
        if(r.distance>=length*this.totalLaps && (this.finishDeadline===null || now<=this.finishDeadline)){r.finish=now;this.startFinishClock();continue;}
        const surface=pose(r.distance);
        const line=r.distance<60 ? r.startLine : r.line;
        const laneTarget=clamp(line+Math.sin(r.distance*.015+r.index)*.8,
          -Math.min(surface.left,ahead.left)+1.55,Math.min(surface.right,ahead.right)-1.55);
        r.lane=clamp(blend(r.lane,laneTarget,Math.min(2,r.speed*.08),dt),-surface.left+1.55,surface.right-1.55);
        if(this.done)continue;
        const gap=loop(r.distance-this.s+length/2,length)-length/2;
        if(Math.abs(gap)<3.5 && Math.abs(this.lane-r.lane)<2.6 && this.crashDelay<=0){
          this.speed*=.86;this.crashDelay=.65;this.cancelMini();this.events.push('crash');
          const nudge=this.lane>=r.lane?.8:-.8;
          this.x-=Math.cos(p.heading)*nudge;this.z+=Math.sin(p.heading)*nudge;
        }
      }
      if(!this.done)this.rank=1+this.rivals.filter(r=>r.finish||r.distance>this.distance).length;
    }
  }
  window.KartPhysics={Race,angle,clamp,miniWindows,pose:village.pose,road:village.road,length:village.length};
})();
