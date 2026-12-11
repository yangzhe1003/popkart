(() => {
  'use strict';

  function mount({drivers, selected, onSelect}) {
    const dialog = document.getElementById('driver-dialog');
    const list = document.getElementById('driver-list');
    const trigger = document.getElementById('driver-select');
    const name = document.getElementById('current-driver-name');
    const avatar = document.getElementById('current-driver-avatar');
    const equip = document.getElementById('driver-equip');
    let active = Math.max(0, drivers.findIndex(driver => driver.id === selected));
    let preview = active;

    const cards = drivers.map(driver => {
      const card = document.createElement('button');
      const image = document.createElement('img');
      const label = document.createElement('b');
      const status = document.createElement('small');
      card.type = 'button';
      card.className = 'driver-card';
      card.dataset.driver = driver.id;
      card.setAttribute('role', 'radio');
      image.alt = '';
      image.src = driver.preview;
      label.textContent = driver.name;
      status.textContent = '出场中';
      card.append(image, label, status);
      return card;
    });
    list.replaceChildren(...cards);

    function updateHeader() {
      const driver = drivers[active];
      name.textContent = driver.name;
      avatar.src = driver.preview;
      trigger.dataset.driverId = driver.id;
      trigger.setAttribute('aria-label', '更换角色，当前为' + driver.name);
    }

    function choose(index) {
      preview = index;
      cards.forEach((card, i) => {
        card.tabIndex = i === index ? 0 : -1;
        card.setAttribute('aria-checked', String(i === index));
        card.querySelector('small').hidden = i !== active;
      });
      equip.textContent = index === active ? '返回大厅' : '确认出场';
    }

    function open() {
      if (dialog.open) return;
      choose(active);
      dialog.showModal();
      cards[active].focus();
    }

    trigger.onclick = open;
    document.getElementById('driver-close').onclick =
      document.getElementById('driver-cancel').onclick = () => dialog.close();
    dialog.onclose = () => trigger.focus({preventScroll:true});
    dialog.onclick = event => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    };
    equip.onclick = () => {
      if (preview !== active) {
        active = preview;
        updateHeader();
        onSelect(drivers[active]);
      }
      dialog.close();
    };

    cards.forEach((card, index) => {
      card.onclick = () => choose(index);
      card.onkeydown = event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          equip.click();
          return;
        }
        const columns = getComputedStyle(list).gridTemplateColumns.split(' ').length;
        const rowStep = columns >= cards.length ? 1 : columns;
        let next;
        switch (event.key) {
          case 'ArrowLeft': next = index - 1; break;
          case 'ArrowRight': next = index + 1; break;
          case 'ArrowUp': next = index - rowStep; break;
          case 'ArrowDown': next = index + rowStep; break;
          case 'Home': next = 0; break;
          case 'End': next = cards.length - 1; break;
          default: return;
        }
        event.preventDefault();
        next = (next + cards.length) % cards.length;
        choose(next);
        cards[next].focus();
      };
    });
    updateHeader();
    return {open};
  }

  window.KartDriverPicker = {mount};
})();
