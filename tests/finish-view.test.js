const test = require('node:test');
const assert = require('node:assert/strict');
global.window = global;
require('../drivers.js');
require('../karts.js');
require('../finish-view.js');

function racer(index, finish) {
  return {driver:KartDriverRoster[index], kart:KartGarage.cars[index], finish};
}
function render(race) {
  return KartFinishView.render({race, modeName:'竞速', formatTime:String, best:false});
}
function event() {
  return {...racer(0,95), elapsed:95, done:true, track:{name:'赛道'}, rank:2,
    laps:[48,47], remaining:5, rivals:[racer(1,0),racer(2,90),racer(3,0)]};
}

test('results show later finishers and only mark timeouts at the deadline', () => {
  const race = event();
  const html = render(race);
  assert.match(html,/宝宝.*?90.*?class="mine".*?皮蛋.*?95.*?\+5/s);
  assert.equal(html.match(/比赛中/g).length,2);
  assert.doesNotMatch(html,/未完成/);
  race.rivals[0].finish=97;
  race.remaining=0;
  const body={};
  KartFinishView.update({querySelector:()=>body},race,String);
  assert.match(body.innerHTML,/黑妞.*?97.*?\+7.*?小乖.*?未完成/s);
  assert.doesNotMatch(body.innerHTML,/比赛中/);
});

test('a timed out player has no placement or finish time', () => {
  const race = {...event(), done:false, finish:0, remaining:0, laps:[]};
  const html = render(race);
  assert.match(html,/class="mine">\s*<td>—.*?皮蛋.*?未完成/s);
  assert.doesNotMatch(html,/95|Infinity/);
});

test('time trial shows total and fastest lap without opponent rows', () => {
  const html = render({...event(),rivals:[]});
  assert.match(html,/95.*?最快单圈.*?47/s);
  assert.doesNotMatch(html,/<table/);
});

test('three-lap results label each split and mark the fastest lap', () => {
  const html = render({...event(),laps:[33,32,30]});
  assert.match(html,/第一圈<b>33<\/b>.*第二圈<b>32<\/b>.*第三圈<b>30<\/b><small>最快<\/small>/s);
  assert.doesNotMatch(html,/undefined|第四圈/);
});
