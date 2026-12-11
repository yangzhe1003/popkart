(() => {
  'use strict';
  function mount({cars, selected, onSelect}) {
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
      speed.textContent = Math.round((car.tuning?.topSpeed ?? 1) * 57 * 3.6) + ' km/h';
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
