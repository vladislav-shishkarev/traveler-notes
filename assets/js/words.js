(() => {
  'use strict';

  const form = document.querySelector('#word-form');
  const input = document.querySelector('#word-input');
  const pool = document.querySelector('#word-pool');
  const workspace = document.querySelector('#word-workspace');
  const output = document.querySelector('#word-output');
  const clearButton = document.querySelector('#word-clear');
  const resetButton = document.querySelector('#word-reset');
  const status = document.querySelector('#word-status');
  const mapView = document.querySelector('#word-map');
  const zones = [pool, workspace];
  const alphabet = new Intl.Collator('ru', { sensitivity: 'variant' });
  let items = [];
  let drag = null;
  let scrollFrame = 0;
  let topLayer = 1;
  let ignoreClickUntil = 0;

  function showStatus(message) {
    status.textContent = message;
  }

  function clearOutput() {
    const hint = document.createElement('span');
    hint.className = 'word-output-empty';
    hint.textContent = 'Здесь появятся выбранные слова';
    output.replaceChildren(hint);
    clearButton.disabled = true;
  }

  function addWord(item) {
    if (clearButton.disabled) output.replaceChildren();
    const word = document.createElement('span');
    word.textContent = item.value;
    word.style.color = item.ink;
    output.append(word);
    clearButton.disabled = false;
    showStatus(`В запись добавлено: ${item.value}`);
  }

  function updatePlaceholders() {
    zones.forEach(zone => {
      zone.querySelector('.word-placeholder').hidden = Boolean(zone.querySelector('.word-chip'));
    });
  }

  function setPosition(chip, x, y) {
    const zone = chip.parentElement;
    const maxX = Math.max(12, zone.clientWidth - chip.offsetWidth - 12);
    const availableHeight = zone === pool ? Math.max(zone.clientHeight, zone.scrollHeight) : zone.clientHeight;
    const maxY = Math.max(12, availableHeight - chip.offsetHeight - 12);
    chip.style.left = `${Math.min(maxX, Math.max(12, x))}px`;
    chip.style.top = `${Math.min(maxY, Math.max(12, y))}px`;
  }

  function layoutPool() {
    let y = 12;
    items.forEach(item => {
      if (item.element.parentElement !== pool) return;
      pool.append(item.element);
      item.element.style.left = '12px';
      item.element.style.top = `${y}px`;
      y += item.element.offsetHeight + 10;
    });
  }

  function returnToPool(item) {
    pool.append(item.element);
    item.element.style.zIndex = '';
    layoutPool();
    updatePlaceholders();
    showStatus(`${item.key} · ${item.value} возвращено на место по сортировке.`);
  }

  function findFreePosition(chip) {
    const others = [...workspace.querySelectorAll('.word-chip')].filter(other => other !== chip);
    for (let y = 12; y + chip.offsetHeight <= workspace.clientHeight - 12; y += chip.offsetHeight + 10) {
      for (let x = 12; x + chip.offsetWidth <= workspace.clientWidth - 12; x += chip.offsetWidth + 10) {
        const occupied = others.some(other =>
          x < other.offsetLeft + other.offsetWidth + 6 &&
          x + chip.offsetWidth + 6 > other.offsetLeft &&
          y < other.offsetTop + other.offsetHeight + 6 &&
          y + chip.offsetHeight + 6 > other.offsetTop
        );
        if (!occupied) return { x, y };
      }
    }
    return { x: 12, y: 12 };
  }

  function moveToWorkspace(item, position) {
    workspace.append(item.element);
    const point = position || findFreePosition(item.element);
    setPosition(item.element, point.x, point.y);
    item.element.style.zIndex = String(++topLayer);
    layoutPool();
    updatePlaceholders();
    showStatus(`${item.key} · ${item.value} перенесено в поле 3. Нажми, чтобы добавить в запись.`);
  }

  function dropZoneAt(x, y) {
    const element = document.elementFromPoint(x, y);
    return element ? element.closest('.word-zone') : null;
  }

  function highlightDropZone() {
    const zone = dropZoneAt(drag.x, drag.y);
    zones.forEach(candidate => candidate.classList.toggle('is-drop-target', candidate === zone));
  }

  function scrollWhileDragging() {
    if (!drag || !drag.moved) return;
    const edge = 65;
    if (dropZoneAt(drag.x, drag.y) === pool && pool.scrollHeight > pool.clientHeight) {
      const rect = pool.getBoundingClientRect();
      const top = Math.max(0, rect.top);
      const bottom = Math.min(window.innerHeight, rect.bottom);
      let poolSpeed = 0;
      if (drag.y < top + edge) poolSpeed = -Math.ceil((top + edge - drag.y) / 5);
      else if (drag.y > bottom - edge) poolSpeed = Math.ceil((drag.y - bottom + edge) / 5);
      if (poolSpeed) pool.scrollBy({ top: poolSpeed, behavior: 'instant' });
    }
    let speed = 0;
    if (drag.y < edge) speed = -Math.ceil((edge - drag.y) / 5);
    if (drag.y > window.innerHeight - edge) speed = Math.ceil((drag.y - window.innerHeight + edge) / 5);
    if (speed) {
      window.scrollBy({ top: speed, behavior: 'instant' });
      highlightDropZone();
    }
    scrollFrame = requestAnimationFrame(scrollWhileDragging);
  }

  function finishDrag() {
    if (!drag) return;
    const chip = drag.item.element;
    if (chip.hasPointerCapture(drag.pointerId)) chip.releasePointerCapture(drag.pointerId);
    chip.classList.remove('is-dragging');
    if (drag.ghost) drag.ghost.remove();
    zones.forEach(zone => zone.classList.remove('is-drop-target'));
    cancelAnimationFrame(scrollFrame);
    drag = null;
  }

  function startDrag(event, item) {
    if (event.button !== 0 || !event.isPrimary || drag) return;
    const rect = item.element.getBoundingClientRect();
    drag = {
      item,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      moved: false,
      ghost: null
    };
    item.element.setPointerCapture(event.pointerId);
  }

  function moveDrag(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (!drag.moved && Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < 6) return;
    event.preventDefault();
    if (!drag.moved) {
      const chip = drag.item.element;
      const rect = chip.getBoundingClientRect();
      drag.moved = true;
      drag.ghost = chip.cloneNode(true);
      drag.ghost.classList.add('word-ghost');
      drag.ghost.tabIndex = -1;
      drag.ghost.style.width = `${rect.width}px`;
      drag.ghost.style.height = `${rect.height}px`;
      drag.ghost.style.background = getComputedStyle(chip).backgroundColor;
      drag.ghost.style.zIndex = '1000';
      document.body.append(drag.ghost);
      chip.classList.add('is-dragging');
      scrollFrame = requestAnimationFrame(scrollWhileDragging);
    }
    drag.ghost.style.left = `${drag.x - drag.offsetX}px`;
    drag.ghost.style.top = `${drag.y - drag.offsetY}px`;
    highlightDropZone();
  }

  function endDrag(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (drag.moved) {
      ignoreClickUntil = performance.now() + 150;
      const zone = dropZoneAt(event.clientX, event.clientY);
      const item = drag.item;
      if (zones.includes(zone)) {
        const rect = zone.getBoundingClientRect();
        const point = {
          x: event.clientX - rect.left - zone.clientLeft + zone.scrollLeft - drag.offsetX,
          y: event.clientY - rect.top - zone.clientTop + zone.scrollTop - drag.offsetY
        };
        if (zone === pool && item.element.parentElement === workspace) {
          returnToPool(item);
        } else if (zone === workspace && item.element.parentElement === pool) {
          moveToWorkspace(item, point);
        } else {
          setPosition(item.element, point.x, point.y);
          item.element.style.zIndex = String(++topLayer);
          showStatus(`${item.key} · ${item.value}: положение изменено.`);
        }
      } else {
        showStatus('Карточка осталась на месте. Отпусти её внутри поля 2 или 3.');
      }
    }
    finishDrag();
  }

  function onCardKey(event, item) {
    const chip = item.element;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (event.repeat) return;
      if (chip.parentElement === pool) moveToWorkspace(item);
      else addWord(item);
      chip.focus({ preventScroll: true });
    } else if (event.key === 'Backspace' && chip.parentElement === workspace) {
      event.preventDefault();
      returnToPool(item);
      chip.focus({ preventScroll: true });
    } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      const step = event.shiftKey ? 30 : 10;
      const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
      const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
      setPosition(chip, chip.offsetLeft + dx, chip.offsetTop + dy);
      chip.style.zIndex = String(++topLayer);
    }
  }

  function createCard(item) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'word-chip';
    chip.dataset.key = item.key;
    chip.style.setProperty('--word-color', item.color);
    const key = document.createElement('strong');
    key.textContent = item.key;
    chip.append(key, document.createTextNode(item.value));
    chip.addEventListener('pointerdown', event => startDrag(event, item));
    chip.addEventListener('click', () => {
      if (performance.now() < ignoreClickUntil) return;
      if (chip.parentElement === workspace) addWord(item);
    });
    chip.addEventListener('keydown', event => onCardKey(event, item));
    chip.addEventListener('contextmenu', event => event.preventDefault());
    item.element = chip;
    pool.append(chip);
  }

  function clearScreen() {
    finishDrag();
    zones.forEach(zone => zone.querySelectorAll('.word-chip').forEach(chip => chip.remove()));
    items = [];
    topLayer = 1;
    ignoreClickUntil = 0;
    pool.scrollTop = 0;
    clearOutput();
    mapView.textContent = 'Пока пусто';
    updatePlaceholders();
  }

  function parseWords(event) {
    event.preventDefault();
    if (input.value.length > input.maxLength) {
      showStatus(`Максимальная длина строки — ${input.maxLength} символов.`);
      input.focus();
      return;
    }
    const parts = input.value.split(/[-–—]/u).map(value => value.trim()).filter(Boolean);
    if (!parts.length) {
      showStatus('Введи хотя бы одно слово или число между разделителями.');
      input.focus();
      return;
    }
    clearScreen();
    const groups = { a: [], b: [], n: [] };
    parts.forEach(value => {
      if (/^\d+(?:[.,]\d+)?$/u.test(value) && Number.isFinite(Number(value.replace(',', '.')))) {
        groups.n.push(value);
      } else {
        const firstLetter = [...value].find(letter => letter.toLowerCase() !== letter.toUpperCase());
        const group = firstLetter && firstLetter === firstLetter.toUpperCase() ? 'b' : 'a';
        groups[group].push(value);
      }
    });
    groups.a.sort(alphabet.compare);
    groups.b.sort(alphabet.compare);
    groups.n.sort((a, b) => Number(a.replace(',', '.')) - Number(b.replace(',', '.')));
    const associativeArray = Object.create(null);
    items = [];
    Object.entries(groups).forEach(([prefix, values]) => {
      values.forEach((value, index) => {
        const key = `${prefix}${index + 1}`;
        const hue = Math.floor(Math.random() * 360);
        associativeArray[key] = value;
        items.push({ key, value, color: `hsl(${hue} 72% 82%)`, ink: `hsl(${hue} 55% 30%)` });
      });
    });
    items.forEach(createCard);
    layoutPool();
    updatePlaceholders();
    mapView.textContent = JSON.stringify(associativeArray, null, 2);
    showStatus(`Разобрано элементов: ${items.length}. Перенеси любую карточку в поле 3.`);
  }

  form.addEventListener('submit', parseWords);
  resetButton.addEventListener('click', () => {
    clearScreen();
    input.value = '';
    showStatus('Все поля очищены. Введи новую строку и нажми «Разобрать».');
    input.focus();
  });
  clearButton.addEventListener('click', () => {
    clearOutput();
    showStatus('Запись очищена. Карточки остались на своих местах.');
  });
  document.addEventListener('pointermove', moveDrag, { passive: false });
  document.addEventListener('pointerup', endDrag);
  document.addEventListener('pointercancel', finishDrag);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && drag) {
      ignoreClickUntil = performance.now() + 150;
      finishDrag();
      showStatus('Перетаскивание отменено.');
    }
  });
  window.addEventListener('blur', finishDrag);
})();
