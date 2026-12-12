(() => {
  'use strict';
  function mount({cars, getTrack, selected, onSelect}) {
    const dialog = document.getElementById('garage-dialog');
    const list = document.getElementById('garage-list');
    const trigger = document.getElementById('garage');
    const preview = document.getElementById('garage-preview');
    const series = document.getElementById('garage-series');
    const speed = document.getElementById('garage-speed');
    const name = document.getElementById('garage-car-name');
    const trait = document.getElementById('garage-trait');
    const equip = document.getElementById('garage-equip');
    let equipped = Math.max(0, cars.findIndex(car => car.id === selected));
    let browsing = equipped;
    const buttons = cars.map(car => {
      const button = document.createElement('button');
      const image = document.createElement('img');
      const label = document.createElement('b');
      const badge = document.createElement('small');
      button.type = 'button';
      button.className = 'garage-card';
      button.dataset.kart = car.id;
      button.setAttribute('role', 'radio');
      image.alt = '';
      image.dataset.src = car.preview;
      label.textContent = car.name;
      badge.textContent = '已装备';
      button.append(image, label, badge);
      return button;
    });
    list.replaceChildren(...buttons);

    function browse(index) {
      browsing = index;
      const car = cars[index];
      preview.src = car.preview;
      series.textContent = car.series;
      const track = getTrack();
      const tuning = window.KartGarage.performanceOn(car, track);
      speed.textContent = Math.round(tuning.topSpeed * 57 * 3.6) + ' km/h';
      document.getElementById('garage-surface').textContent = track.surface.name;
      document.getElementById('garage-tip').textContent = track.surface.tip;
      const percent = value => Math.round(value * 100) + '%';
      const stats = [
        ['抓地力', percent(tuning.grip), '以棉花糖 C1 在平整柏油上的抓地力为 100%'],
        ['起步加速度', (24 * tuning.acceleration).toFixed(1) + ' m/s²', '当前路面平地起步，不含氮气'],
        ['漂移角上限', tuning.driftAngle.toFixed(1) + '°', '漂移时车头与行进方向的最大夹角'],
        ['转向灵敏度', percent(tuning.steering), '以棉花糖 C1 为 100%'],
        ['漂移损耗', percent(tuning.driftDrag), '相同速度和角度下的损耗系数，越低越好'],
        ['氮气推力', percent(tuning.boost), '以棉花糖 C1 为 100%']
      ];
      document.getElementById('garage-stats').replaceChildren(...stats.map(([label, value, tip]) => {
        const entry = document.createElement('div');
        const term = document.createElement('dt');
        const number = document.createElement('dd');
        entry.title = tip;
        term.textContent = label;
        number.textContent = value;
        entry.append(term, number);
        return entry;
      }));
      name.textContent = car.name;
      trait.textContent = car.trait;
      equip.textContent = browsing === equipped ? '返回大厅' : '使用这辆车';
      buttons.forEach((button, i) => {
        button.tabIndex = i === browsing ? 0 : -1;
        button.setAttribute('aria-checked', String(i === browsing));
        button.classList.toggle('equipped', i === equipped);
        button.querySelector('small').hidden = i !== equipped;
      });
    }
    function open() {
      if (dialog.open) return;
      for (const button of buttons) {
        const image = button.querySelector('img');
        if (!image.hasAttribute('src')) image.src = image.dataset.src;
      }
      browse(equipped);
      dialog.showModal();
      buttons[equipped].focus();
    }
    trigger.onclick = open;
    document.getElementById('garage-close').onclick = () => dialog.close();
    equip.onclick = () => {
      if (browsing !== equipped) {
        equipped = browsing;
        onSelect(cars[equipped]);
      }
      dialog.close();
    };
    dialog.onclose = () => trigger.focus({preventScroll:true});
    dialog.onclick = event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right ||
          event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    };
    buttons.forEach((button, index) => {
      button.onclick = () => browse(index);
      button.onkeydown = event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          equip.click();
          return;
        }
        const columns = getComputedStyle(list).gridTemplateColumns.split(' ').length;
        let next;
        switch (event.key) {
          case 'ArrowRight': next = index + 1; break;
          case 'ArrowLeft': next = index - 1; break;
          case 'ArrowDown': next = index + columns; break;
          case 'ArrowUp': next = index - columns; break;
          case 'Home': next = 0; break;
          case 'End': next = cars.length - 1; break;
          default: return;
        }
        event.preventDefault();
        next = (next + cars.length) % cars.length;
        browse(next);
        buttons[next].focus();
      };
    });
    return {open};
  }
  window.KartPicker = {mount};
})();
