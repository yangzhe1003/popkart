(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const icon = name => '<svg aria-hidden="true"><use href="#i-'+name+'"/></svg>';
  const modes={race:'经典竞速',item:'道具赛',time:'计时挑战',practice:'自由练习'};
  const svgNS='http://www.w3.org/2000/svg';
  const fmt=seconds=>{
    const n=Math.floor(Math.max(0,seconds)*100+.00001);
    return String(Math.floor(n/6000)).padStart(2,'0')+':'+String(Math.floor(n/100)%60).padStart(2,'0')+'.'+String(n%100).padStart(2,'0');
  };
  const loadLocal=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('classic-kart.'+key))??fallback;}catch{return fallback;}};
  const saveLocal=(key,value)=>{try{localStorage.setItem('classic-kart.'+key,JSON.stringify(value));}catch{/* Session results still work without persistent storage. */}};
  const tracks=window.KartTracks, defaultTrack=tracks[0];
  const cars=window.KartGarage.cars,defaultKart=cars[0];
  const drivers=window.KartDriverRoster,defaultDriver=drivers[0];
  const query=new URLSearchParams(location.search);
  const findTrack=id=>tracks.find(t=>t.id===id);
  const findKart=id=>cars.find(c=>c.id===id);
  const findDriver=id=>drivers.find(driver=>driver.id===id);
  let selectedTrack=findTrack(query.get('track'))||findTrack(loadLocal('track',null))||defaultTrack;
  let selectedKart=findKart(loadLocal('kart',null))||defaultKart;
  let selectedDriver=findDriver(loadLocal('driver',null))||defaultDriver;
  let records=loadLocal('records',[]);
  if(!Array.isArray(records))records=[];
  records=records.filter(r=>r && ['time','race','item'].includes(r.mode) && Number.isFinite(r.time) && Number.isFinite(r.bestLap) && Number.isFinite(r.date));
  for(const record of records){
    record.track??=defaultTrack.id;
    record.lapCount??=2; // All results saved before per-track lap counts were two-lap races.
  }
  const linkedMode=query.get('mode');
  let mode=Object.hasOwn(modes,linkedMode)?linkedMode:loadLocal('mode','race');if(!Object.hasOwn(modes,mode))mode='race';
  let muted=loadLocal('muted',false),state='lobby',race=null,view=null,assetsReady=null;
  let lastFrame=0,raf=0,lastHud=0,notice='',noticeTime=0,modal='',previousFocus=null;
  const keyboard=new Set(),touch=new Map(),inputs=[];
  let keys=new Set();
  let itemMessage='',itemMessageIcon='',itemMessageUntil=0;
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const keysUsed=new Set(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','ControlLeft','ControlRight','Space','KeyR','Escape','KeyP']);
  let cameraMode=loadLocal('camera','chase')==='overhead'?'overhead':'chase';
  const audio = new window.KartAudio();
  audio.music.setVolume(loadLocal('musicVolume',.55));
  const lobbySong={id:'title_original',title:'跑跑卡丁车',trim:.596};
  const countdownSong={id:'game_end',title:'完赛倒计时',trim:.708,loop:false};
  const resultSong={id:'game_result',title:'比赛结果',trim:.589,loop:false};
  let personalBest=false;
  let observedContext=null;
  function queueInput(event,code){
    if(state==='racing')inputs.push({at:event.timeStamp,keys:new Set([...keyboard,...touch.values()]),code});
  }
  function clearKeys(){
    keyboard.clear();touch.clear();keys.clear();inputs.length=0;race?.resetInput();
    document.querySelectorAll('.pushed').forEach(b=>b.classList.remove('pushed'));
  }
  function armSound(){if(!muted)audio.unlock();}
  function beep(frequency,duration,volume=.07){if(!muted)audio.beep(frequency,duration,volume);}
  function play(name,volume){if(!muted)audio.sample(name,volume);}
  function quiet(){audio.stop();}
  function syncMenuMusic(userGesture=false){
    if((state!=='lobby' && state!=='finished') || document.hidden || muted)return;
    const ctx=audio.ensureContext();
    if(!ctx)return;
    if(observedContext!==ctx){
      observedContext=ctx;
      ctx.addEventListener('statechange',()=>{soundIcon();if(ctx.state==='running')syncMenuMusic();});
    }
    if(ctx.state==='running')audio.music.play();
    else{
      audio.music.preload();
      if(userGesture)ctx.resume().catch(()=>{});
    }
  }
  function waitingForSound(){
    return state==='lobby' && !muted && audio.context?.state==='suspended';
  }
  function soundIcon(){
    const waiting=waitingForSound();
    $('sound').innerHTML=icon(muted||waiting?'muted':'volume');
    const label=waiting?'播放大厅音乐':muted?'开启游戏声音':'关闭游戏声音';
    $('sound').title=label;$('sound').setAttribute('aria-label',label);
    $('sound').setAttribute('aria-pressed',String(!muted&&!waiting));
  }
  $('sound').onclick=()=>{
    if(waitingForSound()){syncMenuMusic(true);return;}
    muted=!muted;saveLocal('muted',muted);soundIcon();
    if(muted){quiet();return;}
    if(state==='lobby'||state==='finished')syncMenuMusic(true);
    else{armSound();if(onTrack() && !race.countdown)audio.music.play();}
  };
  // Browsers that allow autoplay start at entry. On fresh visits the first
  // ordinary lobby interaction unlocks the same music without another prompt.
  document.addEventListener('click',()=>syncMenuMusic(true));
  document.addEventListener('keydown',e=>{if(!e.repeat)syncMenuMusic(true);});
  $('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{showDialog('full','DISPLAY','全屏显示','<p class="muted-text">当前窗口未开放全屏。可使用浏览器的全屏功能继续游戏。</p>');}};
  document.addEventListener('fullscreenchange',()=>{const s=document.fullscreenElement?'退出全屏':'进入全屏';$('full').title=s;$('full').setAttribute('aria-label',s);if(view)view.size();});
  function updateRaceInfo(){
    const track=selectedTrack;
    const opponents=mode==='race'||mode==='item' ? ' · '+track.rivalCount+' 名对手' : '';
    $('track-kicker').textContent=track.kicker+' · '+track.surface.name+opponents;
    $('lap-info').textContent=mode==='practice'?'不限圈数':track.lapCount+' 圈';
  }
  function selectMode(next){
    mode=next;saveLocal('mode',mode);
    document.querySelectorAll('[data-mode]').forEach((b,i)=>{
      const selected=b.dataset.mode===next;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));
      if(selected)$('mode-index').textContent='0'+(i+1);
    });
    updateRaceInfo();
    $('start').querySelector('span').textContent=mode==='practice'?'开始练习':'开始比赛';
    const action=mode==='item'?'道具':'氮气';
    $('action-label').textContent=action;document.querySelector('[data-control="ControlLeft"]').textContent=action;
  }
  document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{selectMode(b.dataset.mode);});
  let mapPoint,mapPath;
  function selectTrack(track){
    selectedTrack=track;saveLocal('track',track.id);
    updateRaceInfo();
    const xs=track.rows.map(row=>row[0]),zs=track.rows.map(row=>row[2]);
    const minX=Math.min(...xs),minZ=Math.min(...zs),maxX=Math.max(...xs),maxZ=Math.max(...zs);
    const mapScale=Math.min(90/(maxX-minX),98/(maxZ-minZ));
    mapPoint=(x,z)=>[52+(x-(minX+maxX)/2)*mapScale,55+(z-(minZ+maxZ)/2)*mapScale];
    mapPath=track.rows.map(([x,,z],i)=>(i?'L':'M')+mapPoint(x,z).map(a=>a.toFixed(2)).join(' ')).join('')+'Z';
    const stamp=document.querySelector('.route-outline');makeMap(stamp);dot(stamp,xs[0],zs[0],'#ffda37',4.7);
  }
  function makeMap(svg) {
    const p=document.createElementNS(svgNS,'path');
    p.setAttribute('d',mapPath);p.setAttribute('fill','none');p.setAttribute('stroke','#e9f4ff');p.setAttribute('stroke-width','3.6');p.setAttribute('stroke-linejoin','round');svg.replaceChildren(p);
  }
  function dot(svg,x,z,color,radius){
    const e=document.createElementNS(svgNS,'circle');e.setAttribute('r',radius);e.setAttribute('fill',color);e.setAttribute('stroke','#182638');e.setAttribute('stroke-width','1.2');
    shiftDot(e,x,z);svg.appendChild(e);return e;
  }
  function shiftDot(e,x,z){const [cx,cy]=mapPoint(x,z);e.setAttribute('cx',cx.toFixed(1));e.setAttribute('cy',cy.toFixed(1));}
  const dots=[];
  function prepareMap(){
    const svg=$('race-map');makeMap(svg);dots.length=0;
    for(const rival of race.rivals)dots.push(dot(svg,race.x,race.z,rival.driver.color,2.8));
    dots.push(dot(svg,race.x,race.z,'#ffdf39',4.2));
  }
  function cameraControl(){
    const label=document.createElement('label');label.className='control-row camera-setting';
    const caption=document.createElement('span');caption.textContent='驾驶视角';
    const select=document.createElement('select');
    select.add(new Option('稳定追尾','chase'));select.add(new Option('固定俯视','overhead'));
    select.value=cameraMode;
    select.onchange=()=>{
      cameraMode=select.value;saveLocal('camera',cameraMode);
      if(view && race){view.setView(cameraMode);view.draw(race,0,true);}
    };
    label.append(caption,select);return label;
  }
  function musicControl(){
    const row=document.createElement('div');row.className='control-row music-setting';
    const label=document.createElement('label');label.htmlFor='music-volume';label.textContent='背景音乐';
    if(audio.music.round){
      const title=document.createElement('small');title.textContent=audio.music.round.song.title;label.append(title);
    }
    const slider=document.createElement('input');
    slider.type='range';slider.id='music-volume';slider.min=0;slider.max=100;slider.value=Math.round(audio.music.volume*100);
    const value=document.createElement('span');
    const refresh=()=>{value.textContent=slider.value+'%';slider.setAttribute('aria-valuetext',value.textContent);};
    slider.oninput=()=>{audio.music.setVolume(slider.valueAsNumber/100);refresh();};
    slider.onchange=()=>saveLocal('musicVolume',audio.music.volume);
    refresh();row.append(label,slider,value);return row;
  }
  function showDialog(kind,kicker,title,body,buttons=[]){
    const popup=$('popup');
    if(!popup.open)previousFocus=document.activeElement;
    modal=kind;$('dialog-kicker').textContent=kicker;$('dialog-title').textContent=title;$('dialog-body').innerHTML=body;
    if(kind==='pause'||kind==='guide')$('dialog-body').prepend(cameraControl(),musicControl());
    if(buttons.length){
      const box=document.createElement('div');box.className='dialog-actions';
      for(const [text,fn,primary] of buttons){const b=document.createElement('button');b.textContent=text;b.className=primary?'action-primary':'action-secondary';b.onclick=fn;box.append(b);}
      $('dialog-body').append(box);
    }
    if(!popup.open)popup.showModal();
    if(kind==='pause')$('dialog-body').querySelector('.action-primary')?.focus();
  }
  function closeDialog(){
    if($('popup').open)$('popup').close();
    modal='';
    if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});
  }
  function dismiss(){if(modal==='pause')resume();else closeDialog();}
  $('dialog-close').onclick=dismiss;
  $('popup').addEventListener('cancel',e=>{e.preventDefault();dismiss();});
  $('popup').addEventListener('click',e=>{if(e.target!==$('popup'))return;const r=$('popup').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss();});
  $('guide').onclick=()=>showDialog('guide','DRIVING CONTROLS','操作指南',[
    ['加速','↑ / W'],['刹车 · 停车后倒车','↓ / S'],['向左 / 向右转向','← → / A D'],['按住转向并漂移','Shift'],[mode==='item'?'使用当前道具':'使用氮气','Ctrl / 空格'],['赛道复位','R'],['暂停 / 继续','Esc / P']
  ].map(([a,b])=>'<div class="control-row"><span>'+a+'</span><kbd>'+b+'</kbd></div>').join('')+
    '<p class="muted-text guide-note">用 ↑、W 或触屏油门手动小喷。三种小喷都可提前 0.15 秒踩油门。长按不会自动喷，已踩住时先松开再按。</p>'+
    '<p class="muted-text guide-note">起步喷　GO 亮起后 0.4 秒内踩油门。<br>漂移喷　漂移至少 0.32 秒，松开漂移键后 0.55 秒内踩油门。<br>落地喷　飞跃坡顶，着地后 0.5 秒内踩油门。</p>'+(mode==='item'?
    '<p class="muted-text guide-note">开车碰问号箱即可拾取道具，最多存两个，先捡先用。手机点「道具」使用。</p>'+
    [['banana','留在车后，让踩中的车打滑。'],['fly','锁定前一名车手，用水泡将其困住。'],['shield','短时间内抵挡一次攻击。'],['boost',selectedKart.itemBoost?'拾取后自动强化，喷射持续约四秒。':'立即加速，持续约三秒。']].map(([id,tip])=>'<div class="guide-item"><i class="gear-icon" data-item="'+id+'"></i><b>'+window.KartItems.itemName(id,selectedKart)+'</b><span>'+tip+'</span></div>').join(''):
    '<p class="muted-text guide-note">持续漂移可积攒氮气。集满一管获得一瓶，最多储存两瓶。</p>'));
  function recordRow(r,i){
    const driver=findDriver(r.driver)||defaultDriver;
    const kart=findKart(r.kart)||defaultKart;
    const date=new Date(r.date).toLocaleDateString('zh-CN');
    const rank=r.mode==='item'&&Number.isInteger(r.rank)?' · 第 '+r.rank+' 名':'';
    return `<div class="record-row"><div><b>${String(i+1).padStart(2,'0')}　${modes[r.mode]}</b>
      <small>${driver.name} · ${kart.name} · ${date}${rank} · 最快单圈 ${fmt(r.bestLap)}</small></div>
      <strong>${fmt(r.time)}</strong></div>`;
  }
  $('nav-records').onclick=()=>{
    const sorted=records.filter(r=>r.track===selectedTrack.id).sort((a,b)=>a.time-b.time);
    const groups=new Map([[selectedTrack.lapCount,[]]]);
    for(const r of sorted){
      if(!Number.isInteger(r.lapCount)||r.lapCount<1)continue;
      if(!groups.has(r.lapCount))groups.set(r.lapCount,[]);
      groups.get(r.lapCount).push(r);
    }
    let html='';
    for(const [count,group] of groups){
      const title=count===selectedTrack.lapCount?selectedTrack.name:'历史成绩';
      html+='<p class="muted-text">'+title+' · '+count+' 圈</p>';
      html+=group.length?group.slice(0,12).map(recordRow).join(''):
        `<div class="empty-copy"><svg class="empty-icon"><use href="#i-cup"/></svg><b>还没有 ${count} 圈完赛记录</b>
          <p class="muted-text">完成一场竞速、道具赛或计时挑战，即可在这里查看成绩。</p></div>`;
    }
    showDialog('records','PERSONAL RECORDS','比赛记录',html);
  };
  $('nav-lobby').onclick=()=>{closeDialog();window.scrollTo({top:0,behavior:'smooth'});};
  function script(src){
    return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=()=>{s.remove();resolve(s);};s.onerror=()=>{s.remove();reject(new Error('未能载入 '+src));};document.head.append(s);});
  }
  async function loadTogether(tasks){
    // Finish pending uploads before the loading error handler disposes the view.
    try{return await Promise.all(tasks);}
    catch(error){await Promise.allSettled(tasks);throw error;}
  }
  async function loadWorld(){
    await Promise.all([window.Race3D||script('vendor/three.min.js'),window.KartModels||script('assets/models.js?v=8'),window.KartPhysics||script('driving.js?v=22')]);
    await Promise.all([
      window.KartDriverGeometry||script('driver-geometry.js?v=1'),window.KartWheels||script('kart-wheels.js?v=8'),
      window.KartFinish||script('kart-finish.js?v=8'),window.KartExhaust||script('kart-exhaust.js?v=11')
    ]);
    if(!window.KartView)await script('renderer.js?v=19');
    view=new window.KartView($('world'));await view.init();
  }
  async function loadTrack(track){
    if(view.trackId===track.id)return;
    const modelId=track.baseId||track.id;
    if(modelId==='village'){await view.setTrack(track,window.KartModels.track);return;}
    window.KartTrackModels??={};
    if(!window.KartTrackModels[modelId])await script('assets/tracks/'+modelId+'.js');
    await view.setTrack(track,window.KartTrackModels[modelId]);
    delete window.KartTrackModels[modelId];
  }
  function loadItemView(){
    return Promise.all([window.KartItemArt||script('assets/item-scene.js'),window.KartItemView||script('item-view.js?v=13')]);
  }
  async function prepareLineup(race){
    const raceView=view;
    const carStart=cars.indexOf(selectedKart),driverStart=drivers.indexOf(selectedDriver);
    const lineup=[race,...race.rivals];
    const karts=new Set(),roster=new Set();
    lineup.forEach((racer,i)=>{
      racer.kart=cars[(carStart+i)%cars.length];
      const driver=drivers[(driverStart+i)%drivers.length];
      karts.add(racer.kart);roster.add(driver);
      // Reuse the model, but distinguish repeat drivers in the standings.
      const number=1+Math.floor(i/drivers.length);
      racer.driver=number===1 ? driver : {...driver,name:driver.name+' '+number+'号'};
    });
    async function loadKart(kart){
      if(raceView.kartModels.has(kart.id))return;
      window.KartBodies??={};
      if(!window.KartBodies[kart.id])await script('assets/karts/'+kart.id+'.js?v=8');
      await raceView.registerKart(kart.id,window.KartBodies[kart.id]);
    }
    async function loadDriver(driver){
      if(raceView.driverModels.has(driver.id))return;
      window.KartDrivers??={};
      if(!window.KartDrivers[driver.id])await script('assets/drivers/'+driver.id+'.js');
      try{await raceView.registerDriver(driver.id,window.KartDrivers[driver.id]);}
      catch(error){delete window.KartDrivers[driver.id];throw error;}
    }
    await loadTogether([...Array.from(karts,loadKart),...Array.from(roster,loadDriver)]);
    raceView.setLineup(lineup);
  }
  async function start(){
    if(state==='loading')return;
    closeDialog();cancelAnimationFrame(raf);clearKeys();quiet();armSound();state='loading';$('start').disabled=true;$('lobby').inert=true;
    $('results').inert=true;
    const label=$('start').querySelector('span');label.textContent='载入赛道…';document.title='跑跑卡丁车 · 载入赛道';
    try{
      audio.music.select(selectedTrack,script);
      if(!muted)audio.music.preload();
      assetsReady??=loadWorld();await assetsReady;
      race=new window.KartPhysics.Race(mode,selectedTrack,selectedKart);
      await loadTogether([prepareLineup(race),loadTrack(selectedTrack),race.items&&loadItemView()]);
      if(race.items)await view.prepareItems(race.items.cars.length);
      clearFinishCall();$('lobby').hidden=true;$('race-screen').hidden=false;window.scrollTo(0,0);
      $('race-mode-name').textContent=modes[mode];document.querySelector('.race-title b').textContent=selectedTrack.name;
      $('place').hidden=!race.rivals.length;
      $('rank-total').textContent=' / '+(race.rivals.length+1);
      $('race-screen').setAttribute('aria-label',selectedTrack.name+'比赛');state='racing';document.title=selectedTrack.name+' · '+modes[mode];
      notice='';noticeTime=0;itemMessage='';itemMessageIcon='';itemMessageUntil=0;
      trayAnimations().forEach(animation=>animation.cancel());
      $('item-tray').hidden=!race.items;
      document.querySelector('.nitro-hud').hidden=Boolean(race.items);
      document.querySelector('.nitro-slots').hidden=Boolean(race.items);
      view.size();view.setView(cameraMode);view.reset(race);prepareMap();updateHUD();updateCall();lastHud=0;beep(480,.15);
      lastFrame=performance.now();cancelAnimationFrame(raf);raf=requestAnimationFrame(frame);
    }catch(e){
      console.error('比赛载入失败',e);view?.dispose();view=null;assetsReady=null;lobby();
      showDialog('error','RACE LOADING','比赛载入失败','<p class="muted-text">请确认游戏文件夹完整，并使用支持 WebGL 2 的浏览器。开启浏览器图形加速后可以重试。</p>',[['重新载入',start,true]]);
    }finally{$('results').inert=false;$('lobby').inert=false;$('start').disabled=false;selectMode(mode);}
  }
  $('start').onclick=start;
  function say(text,seconds=1.15){notice=text;noticeTime=seconds;}
  function playItemEffect(effect){
    if(muted)return;
    const {kind,item,car,source,target}=effect;
    if(kind==='hit')audio.endItemBoost(car);
    if(target===race && kind==='launch'){audio.itemCue('warning',item);return;}
    if(car===race){audio.itemCue(kind,item,{owner:car});return;}
    // Nearby rivals are quiet and positioned in the listener's current view.
    // Confirm the player's own hit even when the target is far down the track.
    const dx=effect.x-race.x,dy=effect.y-race.y,dz=effect.z-race.z;
    const distance=Math.hypot(dx,dy,dz),near=Math.max(0,1-distance/42);
    const confirm=source===race&&(kind==='hit'||kind==='block');
    if(!confirm && (!near || kind==='pickup' || kind==='release'))return;
    const right=view.camera.matrixWorld.elements;
    const pan=Math.max(-.8,Math.min(.8,(dx*right[0]+dy*right[1]+dz*right[2])/Math.max(9,distance)));
    audio.itemCue(kind,item,{volume:confirm?.62:.38*near*near,pan,owner:car});
  }
  function events(){
    for(const name of race.events){
      if(name.effect){
        const effect=name.effect;
        playItemEffect(effect);
        if(effect.car===race)animateItemPocket(effect);
        if(name.text){
          itemMessage=name.text;itemMessageIcon=effect.kind==='block'?'shield':effect.item;
          itemMessageUntil=race.elapsed+1.4;
        }else if(effect.kind==='release' && effect.car===race){
          itemMessage='';itemMessageUntil=0;
        }
        continue;
      }
      if(name==='go'){beep(960,.33);if(!muted)audio.music.play();}
      if(name==='tick')beep(480,.14);
      if(name==='crash')play('crash',.36);
      if(name==='mini')play('mini',.22);
      if(name==='boost')play('booster',.42);
      if(name==='charged'){beep(1020,.16);say('氮气就绪',.75);}
      if(name==='recovered'){
        if(race.items)audio.endItemBoost(race);
        view.actors[0].exhaust.reset();view.snapCamera=true;say('已回到赛道',.7);
      }
      if(name==='lap'){beep(825,.2);say(race.lap===race.totalLaps?'最后一圈':'第 '+race.lap+' 圈',1.35);}
    }
    race.events.length=0;
  }
  const digits=Array.from(document.querySelectorAll('.tacho-readout i'));
  const needle=document.querySelector('.tacho-needle'), boostLamp=document.querySelector('.tacho-boost');
  const pockets=[...document.querySelectorAll('.item-pocket')];
  const usedIcon=document.querySelector('.item-used-icon');
  const trayAnimations=()=>$('item-tray').getAnimations({subtree:true});
  function animateItemPocket(effect){
    if(reducedMotion.matches)return;
    const picked=effect.kind==='pickup';
    if(!picked && !['launch','deploy','boost','shield'].includes(effect.kind))return;
    const pocket=pockets[picked?effect.slot:0],icon=pocket.querySelector('i');
    icon.getAnimations().forEach(animation=>animation.cancel());
    if(picked){
      icon.animate([{transform:'translateY(-5px) scale(.62)',opacity:.45},{transform:'scale(1.13)',offset:.56},{transform:'none',opacity:1}],{duration:290,easing:'ease-out'});
    }else{
      usedIcon.getAnimations().forEach(animation=>animation.cancel());
      usedIcon.dataset.item=effect.item;
      usedIcon.animate([{transform:'none',opacity:.95},{transform:'translateY(-12px) scale(1.16)',opacity:0}],{duration:215,easing:'ease-out'});
      if(race.gear.slots.length)icon.animate([{transform:'translateX(16px) scale(.8)',opacity:.45},{transform:'none',opacity:1}],{duration:210,easing:'ease-out'});
    }
  }
  function updateItems(){
    const {gear,elapsed,items}=race;
    pockets.forEach((p,i)=>{
      const item=gear.slots[i]||'';
      if(p.dataset.item===item)return;
      p.dataset.item=item;p.querySelector('b').textContent=window.KartItems.itemName(item,race.kart)||'空槽';
    });
    const incoming=items.flies.find(f=>f.target===race);
    let status='',item='',danger=false,remaining=0;
    if(incoming){
      item='fly';status='水苍蝇来袭！';danger=true;remaining=(incoming.arrival-elapsed)/(incoming.arrival-incoming.start);
    }else if(gear.hitUntil>elapsed){
      item=gear.hitKind;status=item==='fly'?'被水泡困住了':'踩到香蕉皮了';danger=true;
      remaining=(gear.hitUntil-elapsed)/(gear.hitUntil-gear.hitEffect.at);
    }else if(gear.shieldUntil>elapsed){
      status='护盾生效中';item='shield';remaining=(gear.shieldUntil-elapsed)/3.2;
    }else if(race.boost>0){
      status=race.kart?.itemBoost?'熊猫加速中':'加速中';item='boost';remaining=race.boost/gear.boostDuration;
    }else if(elapsed<itemMessageUntil){
      status=itemMessage;item=itemMessageIcon;
    }else if(!gear.slots.length)status='碰问号箱拾取道具';
    const label=$('item-message');
    const text=$('item-message-text');
    if(text.textContent!==status)text.textContent=status;
    if(label.dataset.item!==item)label.dataset.item=item;
    label.hidden=!status;label.classList.toggle('danger',danger);
    label.style.setProperty('--remaining',String(Math.min(1,Math.max(0,remaining))));
  }
  function updateHUD(){
    $('speed').textContent=String(Math.round(Math.abs(race.speed)*3.6)).padStart(3,'0');
    const vel=Number($('speed').textContent);
    needle.style.transform='rotate('+(-90+Math.min(375,vel)*.72)+'deg)';
    digits.forEach((d,i)=>{d.style.backgroundPosition=(-22*Number($('speed').textContent[i]))+'px -170px';});
    boostLamp.classList.toggle('active',race.boost>0 || race.miniBoost>0);
    document.querySelector('.slot-primary').classList.toggle('full',race.bottles>=1);
    document.querySelector('.slot-reserve').classList.toggle('full',race.bottles>=2);
    $('lap').textContent=race.lap+' / '+(race.totalLaps===Infinity?'∞':race.totalLaps);$('timer').textContent=fmt(race.elapsed);
    if($('rank-number').textContent!==String(race.rank))$('rank-number').textContent=race.rank;
    $('nitro-fill').style.width=(race.bottles>=2?146:race.charge*146)+'px';$('nitro-title').textContent='N₂O × '+race.bottles;
    $('drift-label').textContent=race.boost>0?'氮气加速':race.drift?'正在集气':race.bottles?'Ctrl 释放':'漂移集气';
    if(race.items && !race.done)updateItems();
    race.rivals.forEach((r,i)=>{const p=race.course.pose(r.distance,r.lane);shiftDot(dots[i],p.x,p.z);});shiftDot(dots[dots.length-1],race.x,race.z);
  }
  function updateCall(){
    const count=Math.ceil(race.countdown);
    let word='';
    if(count)word=String(count);
    else if(race.elapsed<=window.KartPhysics.miniWindows['起步喷'])word='GO!';
    else if(noticeTime>0)word=notice;
    else if(race.turnBack>1)word='逆向行驶';
    if($('call').textContent!==word){
      $('call').textContent=word;$('call').classList.toggle('notice',word.length>3);
    }
  }
  function onTrack(){return state==='racing'||state==='runout';}
  function frame(now){
    if(!onTrack())return;
    const frameTime=Math.max(0,(now-lastFrame)/1000);lastFrame=now;
    view.tuneResolution(frameTime);
    let left=Math.min(.12,frameTime);
    const dt=left;noticeTime=Math.max(0,noticeTime-dt);
    while(left>1e-7){
      // Split at input timestamps so a tap or Shift release isn't backdated to the start of a slow frame.
      const input=inputs[0];
      const untilInput=input ? left-(now-input.at)/1000 : Infinity;
      if(untilInput<=1e-7){
        inputs.shift();keys=input.keys;
        if(!race.done){
          race.readThrottle(keys);
          if(input.code)press(input.code);
        }
        continue;
      }
      const step=Math.min(1/90,left,untilInput);
      if(race.done)race.coastAfterFinish(step);
      else race.update(step,keys);
      view.updateCamera(race,step,false);
      if(!race.done && race.remaining===0)break;
      left-=step;
    }
    events();updateCall();view.draw(race,dt);lastHud+=dt;
    if(race.done && state==='racing')finish();
    if(lastHud>.032){
      updateHUD();if(!muted)audio.raceSound(race);lastHud=0;
    }
    if(race.done || race.finishDeadline!==null)updateFinishWait();
    if(onTrack())raf=requestAnimationFrame(frame);
  }
  function pause(){
    if(!onTrack())return;state='paused';cancelAnimationFrame(raf);quiet();clearKeys();
    trayAnimations().forEach(animation=>animation.pause());
    showDialog('pause','PAUSED','比赛暂停','<p class="muted-text">'+race.track.name+' · '+race.driver.name+' · '+selectedKart.name+' · '+modes[mode]+' · '+fmt(race.elapsed)+'</p>',[['继续比赛',resume,true],['重新开始',start],['返回大厅',lobby]]);
  }
  function resume(){
    if(state!=='paused')return;armSound();closeDialog();state=race.done?'runout':'racing';clearKeys();
    if(!muted && !race.countdown)audio.music.play();
    trayAnimations().forEach(animation=>animation.play());
    lastFrame=performance.now();raf=requestAnimationFrame(frame);
  }
  function lobby(){
    closeDialog();clearFinishCall();cancelAnimationFrame(raf);state='lobby';quiet();clearKeys();race=null;
    $('lobby').hidden=false;$('race-screen').hidden=true;document.title='跑跑卡丁车 · 竞速大厅';$('start').focus({preventScroll:true});
    enterLobbyMusic();
  }
  function enterLobbyMusic(){
    audio.music.selectSong(lobbySong,script);
    syncMenuMusic();soundIcon();
  }
  function clearFinishCall(){
    personalBest=false;
    $('results').hidden=true;
    $('results-content').replaceChildren();
    $('finish-call').hidden=true;$('finish-wait').hidden=true;
    $('race-screen').classList.remove('running-out');
  }
  function finish(){
    if(state!=='racing')return;
    state='runout';clearKeys();
    if(race.items)audio.endItemBoost(race);
    const entry={mode,track:race.track.id,lapCount:race.totalLaps,kart:selectedKart.id,driver:race.driver.id,time:race.elapsed,bestLap:Math.min(...race.laps),date:Date.now(),rank:race.rank};
    const sameEvent=r=>r.track===entry.track&&r.mode===mode&&r.lapCount===entry.lapCount;
    const results=records.filter(sameEvent);
    personalBest=results.every(r=>r.time>entry.time);
    results.push(entry);results.sort((a,b)=>a.time-b.time);
    records=records.filter(r=>!sameEvent(r)).concat(results.slice(0,100));saveLocal('records',records);
    $('race-screen').classList.add('running-out');
    $('finish-call').hidden=false;
    beep(784,.26);beep(1175,.46,.045);
    updateHUD();
  }
  function updateFinishWait(){
    const wait=$('finish-wait');
    if(race.remaining>0 && race.finishDeadline!==null && wait.hidden){
      wait.hidden=false;
      audio.music.selectSong(countdownSong,script);
      if(!muted)audio.music.play();
    }
    if(!wait.hidden){
      const seconds=String(Math.ceil(race.remaining));
      if($('finish-count').textContent!==seconds)$('finish-count').textContent=seconds;
      $('show-result').hidden=!race.done || race.runoutTime<1;
    }
    if(!race.done){
      if(race.remaining===0)showResult();
      return;
    }
    if(race.runoutTime>=1)$('finish-call').hidden=true;
    // Keep a brief finish shot even for the last driver across the line.
    if(race.remaining===0)wait.hidden=true;
    if(race.runoutTime>=2.8 && (race.remaining===0 || race.rivals.every(r=>r.finish)))showResult();
  }
  function showResult(){
    if(!onTrack() || (!race.done && race.remaining>0))return;
    state='finished';cancelAnimationFrame(raf);quiet();clearKeys();
    $('race-screen').hidden=true;
    audio.music.selectSong(resultSong,script);syncMenuMusic();
    document.title=race.track.name+' · 比赛成绩';
    const results=$('results');
    $('results-content').innerHTML=window.KartFinishView.render({race,best:personalBest,formatTime:fmt,modeName:modes[mode]});
    results.hidden=false;results.scrollTop=0;
    $('rematch').focus({preventScroll:true});
    window.KartFinishView.replay(results);

    // Early viewing keeps the race clock running until the last finisher or timeout.
    const pendingCount=()=>race.remaining>0 ? race.rivals.filter(r=>!r.finish).length : 0;
    let pending=pendingCount();
    let last=performance.now();
    function tick(now){
      if(state!=='finished')return;
      let left=Math.min(race.remaining,(now-last)/1000);
      last=now;
      while(left>0 && race.remaining>0){
        const step=Math.min(1/90,left);
        race.coastAfterFinish(step);
        left-=step;
      }
      const count=pendingCount();
      if(count!==pending)window.KartFinishView.update(results,race,fmt);
      pending=count;
      if(pending)raf=requestAnimationFrame(tick);
    }
    if(pending)raf=requestAnimationFrame(tick);
  }
  $('results-lobby').onclick=lobby;
  $('rematch').onclick=start;
  $('show-result').onclick=showResult;
  $('pause').onclick=pause;
  function press(code){
    if(state!=='racing'||race.countdown>0)return;
    if(code==='KeyR')race.recover();
    if(['ControlLeft','ControlRight','Space'].includes(code)){
      if(race.items)race.items.use(race);else race.nitro();
    }
  }
  window.addEventListener('keydown',e=>{
    if(state==='finished'&&e.code==='Escape'){if(!e.repeat)lobby();return;}
    if(state==='paused'&&(e.code==='Escape'||e.code==='KeyP')){e.preventDefault();if(!e.repeat)resume();return;}
    if(!onTrack()||!keysUsed.has(e.code))return;
    if(e.code==='Space' && e.target===$('show-result') && !e.repeat)return;
    e.preventDefault();if(['Escape','KeyP'].includes(e.code)){if(!e.repeat)pause();return;}
    if(state==='runout')return;
    if(e.repeat || keyboard.has(e.code))return;
    keyboard.add(e.code);queueInput(e,e.code);
  });
  window.addEventListener('keyup',e=>{if(keyboard.delete(e.code))queueInput(e);if(onTrack()&&keysUsed.has(e.code))e.preventDefault();});
  window.addEventListener('blur',()=>{clearKeys();if(onTrack())pause();});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){if(onTrack())pause();else audio.music.pause();}
    else syncMenuMusic();
  });
  window.addEventListener('pagehide',()=>audio.music.pause());
  window.addEventListener('pageshow',()=>syncMenuMusic());
  document.querySelectorAll('[data-control]').forEach(b=>{
    b.onpointerdown=e=>{
      if(state!=='racing')return;
      e.preventDefault();b.setPointerCapture(e.pointerId);
      touch.set(e.pointerId,b.dataset.control);queueInput(e,b.dataset.control);b.classList.add('pushed');
    };
    const up=e=>{
      if(!touch.delete(e.pointerId))return;
      queueInput(e);
      if(![...touch.values()].includes(b.dataset.control))b.classList.remove('pushed');
    };
    b.onpointerup=up;b.onpointercancel=up;b.onlostpointercapture=up;
  });
  window.KartTrackPicker.init(tracks,selectedTrack.id,selectTrack);
  $('current-kart').textContent=selectedKart.name;
  const garage=window.KartPicker.mount({cars,getTrack:()=>selectedTrack,selected:selectedKart.id,onSelect:car=>{
    selectedKart=car;saveLocal('kart',car.id);$('current-kart').textContent=car.name;
  }});
  const driverPicker=window.KartDriverPicker.mount({drivers,selected:selectedDriver.id,onSelect:driver=>{
    selectedDriver=driver;saveLocal('driver',driver.id);
  }});
  selectMode(mode);enterLobbyMusic();
  function openLinkedPanel(){
    if(state!=='lobby')return;
    if(location.hash==='#garage'){
      $('driver-dialog').close();garage.open();
    }else if(location.hash==='#drivers'){
      $('garage-dialog').close();driverPicker.open();
    }
  }
  window.addEventListener('hashchange',openLinkedPanel);
  openLinkedPanel();
})();
