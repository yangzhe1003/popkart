(() => {
  'use strict';
  const routes=window.KartTrackRoutes;
  // Ice field cross sections [route sample, left, right]. Interpolate across
  // seams and jump gaps so individual mesh hits cannot pinch the course.
  const glacierRows=routes.glacier.slice();
  function iceField(sections){
    for(let n=1;n<sections.length;n++){
      const [start,l,r]=sections[n-1], [end,left,right]=sections[n];
      for(let i=start;i<=end;i++){
        const t=(i-start)/(end-start);
        const [x,y,z]=routes.glacier[i];
        glacierRows[i]=[x,y,z,l+(left-l)*t,r+(right-r)*t];
      }
    }
  }
  // First ice shelf and round platform. Keep the connecting bridges intact.
  iceField([[30,19,15],[35,10,27],[41,5.5,36],[45,5.5,38],[50,8,35],
    [55,12,33],[60,12,31],[65,8,28],[70,6,25],[75,6,20],[80,9,15],[85,11,12]]);
  iceField([[136,7,8],[141,18,23],[148,31,37],[152,30,35],[156,17,19],[160,7,7]]);
  // Landing, open basin, then the approach to the start arch.
  iceField([[270,14,15],[280,40,23],[294,44,26],[305,33,18],[311,28,18],
    [318,32,32],[330,22,38],[340,26,32],[355,40,30],[369,22,21],
    [380,32,34],[394,36,40],[402,34,38],[412,24,21],[424,29,26],
    [438,32,29],[452,38,24],[464,22,20],[476,32,38],[486,35,30],
    [498,26,23],[506,17,18],[519,22,37],[534,26,40],[542,25,38],
    [551,16,19],[561,37,30],[571,36,40],[581,34,24],[591,24,20],
    [600,21,19],[610,26,21]]);
  window.KartTracks=[
    {id:'village',name:'城镇高速公路',english:'VILLAGE HIGHWAY',kicker:'经典赛道',difficulty:2,lapCount:2,color:'#ffdb50',sky:0x8bd1ff,fog:0xace0fb,density:.00058,rows:window.KartRoute},
    {id:'forest',name:'森林木桶',english:'FOREST · I01',kicker:'森林主题',difficulty:1,lapCount:3,color:'#8ed785',sky:0x9cdafa,fog:0xabedda,fogRange:[80,400],rows:routes.forest,
      pickups:[[118.2,7.3],[118.3,-0.4],[118.3,3.4],[118.4,-8.1],[118.4,-4.2],[679.5,-12.3],[679.5,-6.7],[679.5,-1.1],[679.5,4.5],[679.5,10.1],[1005.2,-7.1],[1006.2,-3.4],[1007.3,0.2],[1008.9,3.6],[1284.9,15.5],[1285,10.5],[1285,5.6],[1285.1,0.6],[1285.6,-4.4],[1840.5,-4.2],[1840.5,-9.1],[1840.6,5.8],[1840.6,0.8],[1840.7,10.8]]},
    {id:'desert',name:'沙漠地狱沙丘',english:'DESERT · I01',kicker:'沙漠主题',difficulty:2,lapCount:3,color:'#f9b86b',sky:0xa4d8ee,fog:0xfab432,density:.00425,rows:routes.desert,
      pickups:[[91.8,-1.8],[91.8,2],[91.8,5.8],[91.8,9.6],[91.9,-9.4],[91.9,-5.6],[406.2,11.8],[406.2,7],[406.2,2.3],[406.2,-2.4],[406.2,-7.1],[406.2,-11.9],[610.7,-11.8],[611.6,-7.9],[612.7,-3.9],[613.3,0],[614,4],[614.6,8],[956.5,-10],[956.7,-5.9],[956.9,-1.8],[957.2,2.3],[957.5,6.5],[957.8,10.6],[1229.1,-12.7],[1229.1,-7.4],[1229.1,-2.2],[1229.1,3],[1229.2,8.2],[1229.2,13.4],[1501.1,13.3],[1501.2,7.8],[1501.4,2.3],[1501.5,-3.2],[1501.7,-8.7],[1501.7,-14.2]]},
    {id:'glacier',name:'冰河冰峰裂谷',english:'ICE · I01',kicker:'冰河主题',difficulty:4,lapCount:3,color:'#7edbff',sky:0xa5d6f4,fog:0xfff0fc,fogRange:[350,700],rows:glacierRows,softEdges:true,basin:{start:276,end:605,rings:window.GlacierBoundary}},
    {id:'mine',name:'矿山宝石开采场',english:'MINE · I01',kicker:'矿山主题',difficulty:3,lapCount:3,color:'#c6a1ff',sky:0x7b91a6,fog:0x978a6a,density:.0025,rows:routes.mine,
      pickups:[[185.3,6.9],[185.4,3.7],[185.5,0.5],[185.6,-5.9],[185.6,-2.7],[416.3,15],[416.5,11.3],[416.7,7.5],[416.9,3.8],[417.2,0],[417.4,-3.7],[417.6,-7.4],[714.1,2.8],[714.1,6],[714.2,-3.4],[714.2,-0.3],[714.8,-6.4],[1021.9,7.7],[1022,4.5],[1022,1.4],[1022.1,-1.8],[1022.1,-4.9],[1022.2,-8.1],[1251.3,-3.2],[1251.4,3],[1251.4,-0.1],[1807.5,7.5],[1807.5,4.5],[1807.6,1.4],[1807.7,-1.6],[1807.8,-4.6],[1807.9,-7.7],[2126,9.3],[2126.6,5.9],[2127.3,2.6],[2127.9,-0.8],[2128.6,-4.1],[2128.9,-7.5]]},
    {id:'castle',name:'大城堡泡沫厨房',english:'CASTLE · I01',kicker:'大城堡主题',difficulty:2,lapCount:3,color:'#ff9fa7',sky:0xddc5ae,fog:0xb8e0ff,fogRange:[300,600],rows:routes.castle,
      pickups:[[125.2,-11.2],[125.2,5.9],[125.2,1.5],[125.2,-2.6],[125.2,-6.9],[125.2,10.4],[484.3,-17.4],[484.8,-13.3],[485.4,-9.2],[485.8,-5],[486.3,-0.9],[486.8,3.2],[487.1,7.4],[487.4,11.6],[938.8,-5.8],[938.8,-9.8],[938.9,-2],[938.9,1.9],[938.9,5.7],[938.9,9.6],[1222.8,8.7],[1223.6,4.5],[1224.3,0.5],[1224.9,-3.5],[1225.4,-7.6],[1226,-11.7],[1496.9,-11.4],[1497.1,-7.2],[1497.3,-3.2],[1497.5,0.9],[1497.7,5],[1497.9,9.1],[1498.1,13.1]]}
  ];
  // Original CN titles and playback trims relative to -15 LUFS.
  const playlists={
    village:[
      {id:'village_01',title:'永远的梦想',trim:0.7},
      {id:'village_02',title:'繁荣山丘',trim:0.531},
      {id:'village_03',title:'车手的命运1',trim:0.55},
      {id:'village_04',title:'赛车大会会歌',trim:0.417}
    ],
    forest:[
      {id:'forest_01',title:'熊出没注意',trim:0.776},
      {id:'forest_02',title:'你是我的伙伴',trim:0.676},
      {id:'forest_03',title:'曲径通幽',trim:0.479}
    ],
    desert:[
      {id:'desert_01',title:'预警',trim:0.661},
      {id:'desert_02',title:'奔跑吧，骆驼',trim:0.624},
      {id:'desert_03',title:'海市蜃楼',trim:0.767},
      {id:'desert_04',title:'绿洲',trim:0.733}
    ],
    glacier:[
      {id:'ice_01',title:'温暖心灵',trim:0.638},
      {id:'ice_02',title:'飘雪的村庄',trim:0.596},
      {id:'ice_03',title:'企鹅舞曲',trim:0.661},
      {id:'ice_04',title:'雪花之祈愿',trim:0.596},
      {id:'ice_05',title:'舞动的白色礼物',trim:0.407}
    ],
    mine:[
      {id:'mine_01',title:'矿工之歌',trim:0.724},
      {id:'mine_02',title:'找金矿',trim:0.813},
      {id:'mine_03',title:'煤矿之歌',trim:0.447},
      {id:'mine_04',title:'钻石泪',trim:0.452},
      {id:'mine_05',title:'夕阳下的黄金之地',trim:0.484},
      {id:'mine_06',title:'矿山隧道追击',trim:0.484}
    ],
    castle:[
      {id:'castle_01',title:'秘密地下室',trim:0.484},
      {id:'castle_02',title:'城堡派对',trim:0.519}
    ]
  };
  // Relative to dry asphalt. Drive describes how much acceleration reaches the ground.
  const surfaces={
    village:{name:'平整柏油',grip:1,drive:1,tip:'长直道适合高极速赛车'},
    forest:{name:'林间土路',grip:.95,drive:.96,tip:'出弯加速稍慢，优先考虑起步加速度'},
    desert:{name:'松软沙地',grip:.92,drive:.88,tip:'沙地起步慢，高抓地力能减少动力损失'},
    glacier:{name:'光滑冰面',grip:.86,drive:.96,tip:'冰面侧滑更多，高抓地力更容易回正'},
    mine:{name:'粗糙石面',grip:1.06,drive:.97,tip:'回正快，连续弯适合灵活转向'},
    castle:{name:'光滑砖面',grip:.94,drive:1,tip:'弯道易侧滑，小漂移角更好控制'}
  };
  for(const track of window.KartTracks){
    track.music=playlists[track.id];
    track.surface=surfaces[track.id];
    track.rivalCount=3+track.difficulty;
  }
  // Local reverse challenges share the forward scene. Keep row zero at the
  // finish and swap the left/right bounds as the driving direction changes.
  for(const id of ['village','forest','desert','glacier','mine']){
    const base=window.KartTracks.find(track=>track.id===id);
    const n=base.rows.length;
    const rows=base.rows.map((_,i)=>{
      const [x,y,z,left,right]=base.rows[(n-i)%n];
      return [x,y,z,right,left];
    });
    const reverse={...base,id:id+'-reverse',baseId:id,rows,name:base.name+'·反向',
      english:base.english+' · REVERSE',kicker:'反向挑战'};
    if(base.pickups){
      const length=rows.reduce((sum,[x,,z],i)=>{
        const next=rows[(i+1)%n];
        return sum+Math.hypot(next[0]-x,next[2]-z);
      },0);
      reverse.pickups=base.pickups.map(([s,lane])=>[length-s,-lane]);
    }
    if(base.basin){
      // Approach the ice ramps from behind on a narrower line. The forward
      // shoreline has concave pockets that trap karts coming the other way.
      delete reverse.basin;
      for(let i=base.basin.start;i<=base.basin.end;i++){
        const row=rows[n-i];
        row[3]=Math.min(row[3],18);
        row[4]=Math.min(row[4],18);
      }
    }
    window.KartTracks.push(reverse);
  }
})();
