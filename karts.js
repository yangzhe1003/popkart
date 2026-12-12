(() => {
  'use strict';
  const cars=[
    {id:'cotton1',name:'棉花糖 C1',series:'COTTON',trait:'起步平顺，适合熟悉赛道和练习漂移。',tuning:{grip:1,driftAngle:34}},
    {id:'burst6',name:'爆烈 SR',series:'BURST',trait:'喷射劲头最足，出弯后留好加速空间。',
      tuning:{grip:0.94,driftAngle:42,acceleration:1.058,steering:1.103,driftDrag:.813,boost:1.144,topSpeed:1.080}},
    {id:'marathon3',name:'马拉松 G3',series:'MARATHON',trait:'转向平缓，长直道上比棉花糖 C1 更快。',
      tuning:{grip:1.05,driftAngle:31,acceleration:1.009,steering:1.022,driftDrag:.974,boost:1.009,topSpeed:1.033}},
    {id:'solid4',name:'合金 R4',series:'SOLID',trait:'转向比马拉松 G3 更快，连续弯里更容易保住速度。',
      tuning:{grip:1.14,driftAngle:30,acceleration:1.023,steering:1.051,driftDrag:.935,boost:1.023,topSpeed:1.043}},
    {id:'saber5',name:'尖锋 PRO',series:'SABER',trait:'入弯反应灵敏，出弯后能迅速提速。',
      tuning:{grip:0.99,driftAngle:39,acceleration:1.037,steering:1.056,driftDrag:.922,boost:1.037,topSpeed:1.060}},
    {id:'panda1',name:'熊猫车 G3',series:'PANDA',trait:'道具赛中捡到的加速器会变成熊猫加速器，喷射时间更长。',
      itemBoost:{name:'熊猫加速器',duration:2.8*4/3},
      tuning:{grip:1.08,driftAngle:33,acceleration:1.023,steering:1.034,driftDrag:.977,boost:1.023,topSpeed:1.029}}
  ];
  for(const car of cars)car.preview='assets/karts/previews/'+car.id+'.webp?v=8';
  // Shared by the garage, driving simulation and computer opponents.
  function performanceOn(kart,track){
    const {acceleration=1,steering=1,driftDrag=1,boost=1,topSpeed=1,grip=1,driftAngle=34}=kart?.tuning ?? kart ?? {};
    const surface=track?.surface ?? {grip:1,drive:1};
    const traction=grip*surface.grip;
    // Extra grip recovers some of the drive lost on loose surfaces.
    const drive=Math.min(1,surface.drive+(1-surface.drive)*(grip-1)*3);
    return {acceleration:acceleration*drive,steering,driftDrag,boost,topSpeed,
      grip:traction,driftAngle:Math.min(48,driftAngle/Math.sqrt(traction))};
  }
  window.KartGarage={cars,performanceOn};
})();
