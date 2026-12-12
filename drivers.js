(() => {
  'use strict';
  const drivers=[
    {id:'dao',name:'皮蛋',color:'#0086f6'},
    {id:'dizni',name:'黑妞',color:'#ffcc1b'},
    {id:'bazzi',name:'宝宝',color:'#fb020a'},
    {id:'uni',name:'小乖',color:'#30d2d4'}
  ];
  for(const driver of drivers)driver.preview='assets/drivers/previews/'+driver.id+'.webp?v=2';
  window.KartDriverRoster=drivers;
})();
