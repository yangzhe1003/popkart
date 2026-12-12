(() => {
  'use strict';

  const lapNames = ['第一圈', '第二圈'];
  const escape = value => String(value).replace(/[&<>"']/g, char => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[char]);

  function driverPicture(race, best) {
    const win = race.rivals.length ? race.rank === 1 : best;
    const base = `assets/finish/${escape(race.driver.id)}-${win ? 'win' : 'finish'}`;
    return `<picture><source media="(prefers-reduced-motion: reduce)" srcset="${base}-still.webp">
      <img class="finish-driver" alt="" src="${base}.webp"></picture>`;
  }

  function render({race, kart, best, formatTime, modeName}) {
    const ranked = race.rivals.length > 0;
    const medal = !race.done ? 'finish' : ranked ? ['gold', 'silver', 'bronze'][race.rank - 1] || 'finish' : 'clock';
    const fastest = Math.min(...race.laps);
    const bestMark = best ? '<span class="finish-record"><svg aria-hidden="true"><use href="#i-cup"/></svg>个人最佳</span>' : '';
    const result = !race.done
      ? '<div class="finish-clock"><strong>未完成</strong><span>已超过完赛时限</span></div>'
      : ranked
      ? `<div class="finish-placement"><span>第</span><strong>${race.rank}</strong><span>名</span><small> / ${race.rivals.length + 1} 人</small></div>`
      : `<div class="finish-clock"><span>完赛用时${bestMark}</span><strong>${formatTime(race.elapsed)}</strong></div>`;
    const splits = race.laps.map((lap, i) => {
      const name = lapNames[i] || `第 ${i + 1} 圈`;
      return `<div class="finish-lap" style="--split:${i}"><dt>${name}</dt><dd>${ranked && lap === fastest ? '<small>最快</small>' : ''}<b>${formatTime(lap)}</b></dd></div>`;
    }).join('');
    return `<div class="finish-sheet" data-medal="${medal}">
      <section class="finish-stage" aria-label="完赛成绩">
        <div class="finish-stage-art" aria-hidden="true">
          <div class="finish-platform"></div>
          <img class="finish-kart" alt="" src="${escape(kart.preview)}">
          ${driverPicture(race, best)}
        </div>
        <div class="finish-stage-copy">
          <div class="finish-mode">${escape(modeName)}</div>
          <h3>${escape(race.track.name)}</h3>
          ${result}
          <p class="finish-team"><b>${escape(race.driver.name)}</b><span>·</span>${escape(kart.name)}</p>
        </div>
      </section>
      <div class="finish-ledger">
        <div class="finish-main-time"><div>${!race.done ? '已完成圈数' : ranked ? '完赛用时' : '最快单圈'}${ranked ? bestMark : ''}</div><strong>${race.done ? formatTime(ranked ? race.elapsed : fastest) : race.laps.length + ' / 2'}</strong></div>
        <dl class="finish-splits">${splits}</dl>
      </div>
    </div>`;
  }
  function replay(popup) {
    const image = popup.querySelector('.finish-driver');
    if (!image || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    image.decode().then(() => {
      // Reusing a cached, one-shot WebP can otherwise leave it on its final frame.
      if (popup.open && image.isConnected && image.currentSrc === image.src) image.src = image.src;
    }).catch(() => {});
  }
  window.KartFinishView = {render, replay};
})();
