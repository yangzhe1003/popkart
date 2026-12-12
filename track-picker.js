(() => {
  'use strict';
  const svgNS = 'http://www.w3.org/2000/svg';

  function routeThumbnail(rows) {
    const svg = document.createElementNS(svgNS, 'svg');
    const outline = document.createElementNS(svgNS, 'path');
    const start = document.createElementNS(svgNS, 'circle');
    const xs = rows.map(row => row[0]), zs = rows.map(row => row[2]);
    const minX = Math.min(...xs), minZ = Math.min(...zs);
    const width = Math.max(...xs) - minX, height = Math.max(...zs) - minZ;
    const inset = Math.max(width, height) * .09;
    svg.setAttribute('viewBox', [minX-inset, minZ-inset, width+2*inset, height+2*inset].join(' '));
    svg.setAttribute('aria-hidden', 'true');
    outline.setAttribute('d', rows.map(([x,,z], i) => (i ? 'L' : 'M') + x + ' ' + z).join('') + 'Z');
    start.setAttribute('cx', xs[0]);
    start.setAttribute('cy', zs[0]);
    start.setAttribute('r', inset * .75);
    svg.append(outline, start);
    return svg;
  }

  function lengthInKm(rows) {
    let distance = 0;
    for (let i = 0; i < rows.length; i++) {
      const a = rows[i], b = rows[(i+1) % rows.length];
      distance += Math.hypot(b[0]-a[0], b[2]-a[2]);
    }
    return (distance / 1000).toFixed(2) + ' km';
  }

  function init(tracks, initialId, onSelect) {
    tracks = [...tracks].sort((a,b) => a.difficulty - b.difficulty);
    const filters = document.getElementById('track-filters');
    const group = document.getElementById('track-options');
    const hero = document.querySelector('.hero');
    const difficulty = hero.querySelector('.difficulty');
    const buttons = tracks.map(track => {
      const button = document.createElement('button');
      const caption = document.createElement('span');
      button.type = 'button';
      button.className = 'track-option';
      button.dataset.track = track.id;
      button.setAttribute('role', 'radio');
      button.style.setProperty('--track-color', track.color);
      caption.textContent = track.name;
      const level = document.createElement('small');
      level.textContent = track.difficulty + '级';
      button.append(routeThumbnail(track.rows), caption, level);
      return button;
    });
    group.replaceChildren(...buttons);

    let selected = -1;
    function select(index) {
      if (index === selected) return;
      selected = index;
      const track = tracks[index];
      buttons.forEach((button, i) => {
        button.tabIndex = i === selected ? 0 : -1;
        button.setAttribute('aria-checked', String(i === selected));
      });
      const preview = track.baseId || track.id;
      hero.dataset.course = preview;
      if (preview === 'village') hero.style.removeProperty('--track-preview');
      else hero.style.setProperty('--track-preview', 'url("assets/previews/' + preview + '.webp")');
      document.getElementById('track-title').textContent = track.name;
      document.getElementById('track-kicker').textContent = track.kicker;
      document.getElementById('track-distance').textContent = lengthInKm(track.rows);
      hero.querySelector('.track-english').textContent = track.english;
      difficulty.setAttribute('aria-label', '难度 ' + track.difficulty + ' 级，共 5 级');
      difficulty.querySelectorAll('i').forEach((bar, i) => bar.classList.toggle('filled', i < track.difficulty));
      onSelect(track);
    }
    const all = tracks.map((_,i) => i);
    let visible = all;
    const choices = ['全部','1级 入门','2级 简单','3级 进阶','4级 困难','5级 极限'];
    filters.replaceChildren(...choices.flatMap((label,level) => {
      if (level && !tracks.some(track => track.difficulty === level)) return [];
      const filter = document.createElement('button');
      filter.type = 'button';
      filter.textContent = label;
      filter.setAttribute('aria-pressed', String(!level));
      filter.onclick = () => {
        for (const choice of filters.children) choice.setAttribute('aria-pressed', String(choice === filter));
        visible = all.filter(i => !level || tracks[i].difficulty === level);
        buttons.forEach((button,i) => button.hidden = !visible.includes(i));
        if (!visible.includes(selected)) select(visible[0]);
      };
      return filter;
    }));
    buttons.forEach((button, index) => {
      button.onclick = () => select(index);
      button.onkeydown = event => {
        const count = visible.length, current = visible.indexOf(index);
        let next;
        switch (event.key) {
          case 'ArrowLeft': case 'ArrowUp': next = (current + count - 1) % count; break;
          case 'ArrowRight': case 'ArrowDown': next = (current + 1) % count; break;
          case 'Home': next = 0; break;
          case 'End': next = count - 1; break;
          default: return;
        }
        event.preventDefault();
        select(visible[next]);
        buttons[visible[next]].focus();
      };
    });
    select(Math.max(0, tracks.findIndex(track => track.id === initialId)));
  }

  window.KartTrackPicker = {init};
})();
