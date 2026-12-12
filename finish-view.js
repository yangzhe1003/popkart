(() => {
  'use strict';

  const lapNumber = new Intl.NumberFormat('zh-CN', {numberingSystem:'hanidec'});
  const escape = value => String(value).replace(/[&<>"']/g, char => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[char]);

  function driverPicture(race, best) {
    const win = race.done && (race.rivals.length ? race.rank === 1 : best);
    const base = `assets/finish/${escape(race.driver.id)}-${win ? 'win' : 'finish'}`;
    return `<picture><source media="(prefers-reduced-motion: reduce)" srcset="${base}-still.webp">
      <img class="finish-driver" alt="" src="${base}.webp"></picture>`;
  }

  function standings(race, formatTime) {
    // Rivals cross first in the physics step when timestamps tie.
    const racers = [...race.rivals, race].sort((a,b) =>
      (a.finish || Infinity) - (b.finish || Infinity) || (!a.finish && !b.finish ? b.distance - a.distance : 0));
    const leader = racers[0].finish;
    return racers.map(({driver,kart,finish},i) => {
      const mine = racers[i] === race;
      const time = finish ? formatTime(finish) : race.remaining > 0 ? '比赛中' : '未完成';
      const gap = finish && i ? '+' + formatTime(finish - leader).replace(/^00:/,'') : '—';
      return `<tr${mine ? ' class="mine"' : ''}>
        <td>${finish ? i+1 : '—'}</td>
        <th scope="row"><img alt="" src="${escape(driver.preview)}">${escape(driver.name)}${mine ? '<small>我</small>' : ''}</th>
        <td>${escape(kart.name)}</td><td>${time}</td><td>${gap}</td>
      </tr>`;
    }).join('');
  }

  function render({race, best, formatTime, modeName}) {
    const ranked = race.rivals.length > 0;
    const fastest = Math.min(...race.laps);
    const result = !race.done ? '未完成' : ranked ? `第 <b>${race.rank}</b> 名` : formatTime(race.elapsed);
    const splits = race.laps.map((lap,i) =>
      `<div>第${lapNumber.format(i+1)}圈<b>${formatTime(lap)}</b>${lap === fastest ? '<small>最快</small>' : ''}</div>`).join('');
    return `<header class="finish-heading">
        <h2 id="results-title">比赛成绩</h2><span>RACE RESULTS</span>
        <p>${escape(race.track.name)} · ${escape(modeName)}</p>
      </header>
      <div class="finish-layout">
        <div class="finish-stage">
          <div class="finish-place">${result}</div>
          <div class="finish-stage-art" aria-hidden="true">
            <div class="finish-platform"></div>
            <img class="finish-kart" alt="" src="${escape(race.kart.preview)}">
            ${driverPicture(race, best)}
          </div>
        </div>
        <div class="finish-board">
          ${ranked ? `<table aria-label="比赛排名">
            <thead><tr><th>名次</th><th>车手</th><th>赛车</th><th>完赛用时</th><th>距首位</th></tr></thead>
            <tbody aria-live="polite">${standings(race,formatTime)}</tbody>
          </table>` : `<div class="finish-solo">${escape(race.driver.name)} · ${escape(race.kart.name)}<p>最快单圈 <b>${formatTime(fastest)}</b></p></div>`}
          <div class="finish-splits">${splits || '已完成 0 圈'}
            ${best ? '<span><svg aria-hidden="true"><use href="#i-cup"/></svg>个人最佳</span>' : ''}
          </div>
        </div>
      </div>`;
  }
  function update(screen,race,formatTime) {
    screen.querySelector('tbody').innerHTML = standings(race,formatTime);
  }
  function replay(screen) {
    const image = screen.querySelector('.finish-driver');
    if (!image || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    image.decode().then(() => {
      // Reusing a cached, one-shot WebP can otherwise leave it on its final frame.
      if (image.isConnected && image.currentSrc === image.src) image.src = image.src;
    }).catch(() => {});
  }
  window.KartFinishView = {render, replay, update};
})();
