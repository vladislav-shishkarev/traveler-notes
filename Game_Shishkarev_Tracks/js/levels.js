((global) => {
  'use strict';

  const TracksGame = (global.TracksGame = global.TracksGame || {});
  const { el, flashClass, spawnFloatText } = TracksGame.Dom;
  const Physics = TracksGame.Physics;
  const Sound = TracksGame.Sound;

  const WHEEL_COOLDOWN_MS = 140;
  const WRONG_ANGLE_COOLDOWN_MS = 500;

  const LEVEL_CONFIGS = {
    1: {
      level: 1,
      title: 'Уровень 1: Поиск',
      shortTag: 'Уровень 1: Поиск',
      roundTime: 25,
      speed: 22,
      pointsCorrect: 100,
      timeBonusPerSec: 5,
      penaltyWrong: 50,
      timeoutPenalty: 50,
      hint: 'Кликайте по 3 верным следам, совпадающим с эталоном. Клавиша H — Лупа, F2 — Инспектор Жаккара.',
      briefDescription:
        'На поляне плавно дрейфуют 7 следов. Найдите и кликните 3 верных следа, соответствующих эталону, не попадаясь на ложные отпечатки.',
      briefRules: [
        '4 раунда по 25 секунд (нужно пройти минимум 3 из 4)',
        'Верный след: +100 очков • Бонус за время: +5 за сек',
        'Ошибка: -50 очков (лимит — 5 ошибок на уровень)'
      ]
    },
    2: {
      level: 2,
      title: 'Уровень 2: Сортировка',
      shortTag: 'Уровень 2: Сортировка',
      roundTime: 24,
      speed: 48,
      pointsCorrect: 200,
      timeBonusPerSec: 10,
      penaltyWrong: 100,
      timeoutPenalty: 100,
      hint: 'Перетаскивайте следы на нужный эталон или в корзину «Ложный след». Правый клик — быстрая отправка фальшивки в корзину!',
      briefDescription:
        'Следы теперь повёрнуты и замаскированы цветными помехами! Рассортируйте все карточки перетаскиванием по эталонам, а фальшивки отправьте в корзину (или правым кликом).',
      briefRules: [
        '4 раунда по 24 секунды • 2–3 эталона + корзина фальшивок',
        'Верная сортировка: +200 очков • Бонус за время: +10 за сек',
        'Ошибка: -100 очков, карточка отскакивает обратно на поляну'
      ]
    },
    3: {
      level: 3,
      title: 'Уровень 3: Ориентация',
      shortTag: 'Уровень 3: Ориентация',
      roundTime: 18,
      speed: 78,
      pointsCorrect: 300,
      timeBonusPerSec: 15,
      penaltyWrong: 150,
      penaltyWrongAngle: 75,
      timeoutPenalty: 150,
      hint: 'Наведите курсор на след (выбор) → ←/→, A/D или колесо мыши (поворот на 90°) → Пробел / Enter / двойной клик (подтверждение).',
      briefDescription:
        'Все верные следы повёрнуты! Разверните 2 нужных следа точно как на эталоне и подтвердите каждый из них.',
      briefRules: [
        '🎯 Выбор квадрата: просто наведите курсор на нужный след (вокруг появится фиолетовая рамка и он замедлится)',
        '🔄 Поворот на 90°: стрелки ← / → или клавиши A / D (также работает колесо мыши и кнопки слева)',
        '✅ Подтверждение: клавиша Пробел (Space), Enter или двойной клик по следу',
        '⏱ 4 раунда по 18 секунд • Верно: +300 (+15/сек) • Неверный угол: -75 (жизнь не снимается) • Фальшивка: -150'
      ]
    }
  };

  function cardCenter(cardObj) {
    const half = Physics.getCardSizePx() / 2;
    return { fx: cardObj.x + half, fy: cardObj.y + half };
  }

  function removeCardAnimated(cardObj, cls, delayMs = 360) {
    cardObj.entityEl.classList.add(cls);
    setTimeout(() => cardObj.entityEl.remove(), delayMs);
  }

  function markCardWrongAndRemove(ctx, cardObj, penalty) {
    const { fx, fy } = cardCenter(cardObj);
    Sound?.playWrong();
    cardObj.cardEl.appendChild(el('div', 'track-wrong-cross', '✕'));
    removeCardAnimated(cardObj, 'is-wrong-fade', 480);
    ctx.applyScore(-penalty);
    spawnFloatText(ctx.dom.arena, fx, fy, `-${penalty}`, 'negative');
    ctx.registerError();
  }

  /* ---------- Уровень 1: Поиск кликом ---------- */

  function handleLevel1Click(ctx, cardObj) {
    const { state, dom } = ctx;
    if (state.paused || cardObj.resolved) return;

    const cfg = LEVEL_CONFIGS[1];
    const { fx, fy } = cardCenter(cardObj);
    cardObj.resolved = true;

    if (cardObj.data.isTarget) {
      removeCardAnimated(cardObj, 'is-correct');
      ctx.applyScore(cfg.pointsCorrect);
      spawnFloatText(dom.arena, fx, fy, `+${cfg.pointsCorrect}`, 'positive');
      state.foundCount += 1;
      ctx.updateHud();
      if (state.foundCount >= state.targetTotalInRound) {
        ctx.completeRoundWin();
      } else {
        Sound?.playCorrect();
      }
    } else {
      markCardWrongAndRemove(ctx, cardObj, cfg.penaltyWrong);
    }
  }

  /* ---------- Уровень 2: Кастомный Drag & Drop + ПКМ ---------- */

  function clearDropHovers(dom) {
    dom.targetSlots.querySelectorAll('.drop-zone').forEach((z) => z.classList.remove('drop-hover'));
  }

  function findHoveredDropSlot(dom, px, py, cx, cy) {
    const zones = Array.from(dom.targetSlots.querySelectorAll('.drop-zone')).map((zone) => ({
      zone,
      rect: zone.getBoundingClientRect()
    }));
    const inside = (rect, x, y, pad) =>
      x >= rect.left - pad && x <= rect.right + pad && y >= rect.top - pad && y <= rect.bottom + pad;
    const pickClosest = (x, y, pad) => {
      let best = null;
      let bestDist = Infinity;
      for (const item of zones) {
        if (!inside(item.rect, x, y, pad)) continue;
        const zx = item.rect.left + item.rect.width / 2;
        const zy = item.rect.top + item.rect.height / 2;
        const d = Math.hypot(x - zx, y - zy);
        if (d < bestDist) {
          bestDist = d;
          best = item.zone;
        }
      }
      return best;
    };

    return (
      pickClosest(px, py, 0) ||
      pickClosest(cx, cy, 0) ||
      pickClosest(px, py, 8) ||
      pickClosest(cx, cy, 8)
    );
  }

  function cleanupDrag(ctx) {
    const drag = ctx.state.activeDrag;
    if (!drag) return;
    ctx.state.activeDrag = null;
    clearDropHovers(ctx.dom);

    const { cardObj } = drag;
    if (cardObj?.entityEl) {
      cardObj.dragging = false;
      cardObj.entityEl.classList.remove('is-dragging');
      cardObj.entityEl.style.position = '';
      if (cardObj.entityEl.parentNode !== ctx.dom.arena && !cardObj.resolved) {
        ctx.dom.arena.appendChild(cardObj.entityEl);
      }
    }
  }

  function attachLevel2Handlers(ctx, cardObj) {
    const { state, dom } = ctx;
    const { cardEl } = cardObj;
    const cfg = LEVEL_CONFIGS[2];

    // Быстрый сброс ложного следа правым кликом
    cardEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (state.paused || cardObj.resolved || cardObj.dragging) return;

      const { fx, fy } = cardCenter(cardObj);
      const trashSlot = dom.targetSlots.querySelector('[data-slot-type="trash"]');

      if (!cardObj.data.isTarget) {
        cardObj.resolved = true;
        removeCardAnimated(cardObj, 'is-correct');
        flashClass(trashSlot, 'slot-success', 440, ['slot-error']);
        ctx.applyScore(cfg.pointsCorrect);
        spawnFloatText(dom.arena, fx, fy, `+${cfg.pointsCorrect}`, 'positive');
        state.remainingToSort -= 1;
        ctx.updateHud();
        if (state.remainingToSort <= 0) {
          ctx.completeRoundWin();
        } else {
          Sound?.playCorrect();
        }
      } else {
        Sound?.playWrong();
        flashClass(trashSlot, 'slot-error', 440, ['slot-success']);
        flashClass(cardObj.entityEl, 'is-wrong', 420);
        ctx.applyScore(-cfg.penaltyWrong);
        spawnFloatText(dom.arena, fx, fy, `-${cfg.penaltyWrong}`, 'negative');
        ctx.showBanner('Это настоящий след! Перетащите его на эталон.', 'banner-error', 1500);
        ctx.registerError();
      }
    });

    // Перетаскивание на Pointer Events
    cardEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || state.paused || cardObj.resolved || state.activeDrag) return;
      e.preventDefault();

      const rect = cardObj.entityEl.getBoundingClientRect();
      cardObj.dragging = true;
      state.activeDrag = {
        pointerId: e.pointerId,
        cardObj,
        offsetX: e.clientX - rect.left,
        offsetY: e.clientY - rect.top,
        origX: cardObj.x,
        origY: cardObj.y,
        curViewX: rect.left,
        curViewY: rect.top
      };

      document.body.appendChild(cardObj.entityEl);
      cardObj.entityEl.style.position = 'fixed';
      cardObj.entityEl.style.transform = `translate3d(${rect.left.toFixed(1)}px, ${rect.top.toFixed(1)}px, 0)`;
      cardObj.entityEl.classList.add('is-dragging');
      try { cardEl.setPointerCapture(e.pointerId); } catch (_) {}
    });

    cardEl.addEventListener('pointermove', (e) => {
      const drag = state.activeDrag;
      if (!drag || drag.cardObj !== cardObj || drag.pointerId !== e.pointerId) return;

      const half = Physics.getCardSizePx() / 2;
      drag.curViewX = e.clientX - drag.offsetX;
      drag.curViewY = e.clientY - drag.offsetY;
      cardObj.entityEl.style.transform = `translate3d(${drag.curViewX.toFixed(1)}px, ${drag.curViewY.toFixed(1)}px, 0)`;

      clearDropHovers(dom);
      const slot = findHoveredDropSlot(dom, e.clientX, e.clientY, drag.curViewX + half, drag.curViewY + half);
      if (slot) slot.classList.add('drop-hover');
    });

    const finishDrag = (e, cancelled) => {
      const drag = state.activeDrag;
      if (!drag || drag.cardObj !== cardObj || drag.pointerId !== e.pointerId) return;

      state.activeDrag = null;
      cardObj.dragging = false;
      cardObj.entityEl.classList.remove('is-dragging');
      clearDropHovers(dom);
      try { if (cardEl.hasPointerCapture?.(e.pointerId)) cardEl.releasePointerCapture(e.pointerId); } catch (_) {}

      const half = Physics.getCardSizePx() / 2;
      const dropSlot = cancelled
        ? null
        : findHoveredDropSlot(dom, e.clientX, e.clientY, drag.curViewX + half, drag.curViewY + half);

      if (dropSlot && !state.paused) {
        const { slotType, targetId } = dropSlot.dataset;
        const isMatch =
          (slotType === 'trash' && !cardObj.data.isTarget) ||
          (slotType === 'target' && cardObj.data.isTarget && cardObj.data.targetId === targetId);

        const sRect = dropSlot.getBoundingClientRect();
        const floatX = sRect.left + sRect.width / 2;
        const floatY = sRect.top + sRect.height / 2;

        if (isMatch) {
          cardObj.resolved = true;
          cardObj.entityEl.remove();
          flashClass(dropSlot, 'slot-success', 440, ['slot-error']);
          ctx.applyScore(cfg.pointsCorrect);
          spawnFloatText(null, floatX, floatY, `+${cfg.pointsCorrect}`, 'positive', true);
          state.remainingToSort -= 1;
          ctx.updateHud();
          if (state.remainingToSort <= 0) {
            ctx.completeRoundWin();
          } else {
            Sound?.playCorrect();
          }
        } else {
          Sound?.playWrong();
          flashClass(dropSlot, 'slot-error', 440, ['slot-success']);
          ctx.applyScore(-cfg.penaltyWrong);
          spawnFloatText(null, floatX, floatY, `-${cfg.penaltyWrong}`, 'negative', true);
          Physics.returnCardToArena(dom.arena, cardObj, drag.origX, drag.origY, true);
          ctx.registerError();
        }
        return;
      }

      const arenaRect = dom.arena.getBoundingClientRect();
      Physics.returnCardToArena(dom.arena, cardObj, drag.curViewX - arenaRect.left, drag.curViewY - arenaRect.top, false);
    };

    cardEl.addEventListener('pointerup', (e) => finishDrag(e, false));
    cardEl.addEventListener('pointercancel', (e) => finishDrag(e, true));
  }

  /* ---------- Уровень 3: Вращение на 90° и фиксация ---------- */

  function getSelectedCard(state) {
    if (!state.selectedCardUid) return null;
    return state.cards.find((c) => c.uid === state.selectedCardUid && !c.resolved) || null;
  }

  function selectCard(ctx, uid) {
    ctx.state.selectedCardUid = uid;
    for (const c of ctx.state.cards) {
      const isSel = c.uid === uid && !c.resolved;
      c.entityEl.classList.toggle('is-selected', isSel);
      if (c.angleChipEl) {
        c.angleChipEl.classList.toggle('hidden', !isSel);
        c.angleChipEl.textContent = `${c.logicalDeg}°`;
      }
    }
    ctx.updateRotationUI();
  }

  function rotateCard(ctx, cardObj, deltaDeg) {
    if (!cardObj || cardObj.resolved || ctx.state.paused) return;
    cardObj.visualDeg += deltaDeg;
    cardObj.logicalDeg = ((cardObj.visualDeg % 360) + 360) % 360;
    cardObj.rotatorEl.style.transform = `rotate(${cardObj.visualDeg}deg)`;
    if (cardObj.angleChipEl) cardObj.angleChipEl.textContent = `${cardObj.logicalDeg}°`;
    Sound?.playRotate();
    ctx.updateRotationUI();
  }

  function confirmLevel3Card(ctx, cardObj) {
    const { state, dom } = ctx;
    if (!cardObj || cardObj.resolved || state.paused) return;

    const cfg = LEVEL_CONFIGS[3];
    const { fx, fy } = cardCenter(cardObj);

    if (cardObj.data.isTarget) {
      if (cardObj.logicalDeg === 0) {
        cardObj.resolved = true;
        cardObj.entityEl.classList.remove('is-selected');
        if (state.selectedCardUid === cardObj.uid) state.selectedCardUid = null;
        removeCardAnimated(cardObj, 'is-correct');

        ctx.applyScore(cfg.pointsCorrect);
        spawnFloatText(dom.arena, fx, fy, `+${cfg.pointsCorrect}`, 'positive');
        state.foundCount += 1;
        ctx.updateHud();
        ctx.updateRotationUI();
        if (state.foundCount >= state.targetTotalInRound) {
          ctx.completeRoundWin();
        } else {
          Sound?.playCorrect();
        }
      } else {
        const now = performance.now();
        if (cardObj.lastWrongCheckAt && now - cardObj.lastWrongCheckAt < WRONG_ANGLE_COOLDOWN_MS) return;
        cardObj.lastWrongCheckAt = now;

        Sound?.playWarning();
        flashClass(cardObj.entityEl, 'is-wrong', 400);
        if (cardObj.penalizedAngle !== cardObj.logicalDeg) {
          cardObj.penalizedAngle = cardObj.logicalDeg;
          ctx.applyScore(-cfg.penaltyWrongAngle);
          spawnFloatText(dom.arena, fx, fy, `-${cfg.penaltyWrongAngle}`, 'warning');
        }
        ctx.showBanner('След верный, доверни ориентацию!', 'banner-info', 1600);
      }
    } else {
      cardObj.resolved = true;
      cardObj.entityEl.classList.remove('is-selected');
      if (state.selectedCardUid === cardObj.uid) state.selectedCardUid = null;
      ctx.updateRotationUI();
      markCardWrongAndRemove(ctx, cardObj, cfg.penaltyWrong);
    }
  }

  /* ---------- Привязка событий к карточке по номеру уровня ---------- */

  function attachCardListeners(ctx, cardObj, level) {
    const { state } = ctx;
    const { cardEl } = cardObj;

    cardEl.addEventListener('pointerenter', () => {
      cardObj.hovered = true;
      cardObj.entityEl.classList.add('is-hovered');
      if (level === 3 && !state.paused && !cardObj.resolved) selectCard(ctx, cardObj.uid);
    });

    cardEl.addEventListener('pointerleave', () => {
      cardObj.hovered = false;
      cardObj.entityEl.classList.remove('is-hovered');
    });

    if (level === 1) {
      cardEl.addEventListener('click', () => handleLevel1Click(ctx, cardObj));
      cardEl.addEventListener('keydown', (e) => {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleLevel1Click(ctx, cardObj);
        }
      });
    } else if (level === 2) {
      attachLevel2Handlers(ctx, cardObj);
    } else if (level === 3) {
      cardEl.addEventListener('click', () => {
        if (!state.paused && !cardObj.resolved) selectCard(ctx, cardObj.uid);
      });

      cardEl.addEventListener('dblclick', (e) => {
        e.preventDefault();
        if (!state.paused && !cardObj.resolved) {
          selectCard(ctx, cardObj.uid);
          confirmLevel3Card(ctx, cardObj);
        }
      });

      cardEl.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault();
          const deltaPx = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 100 : e.deltaY;
          if (state.paused || cardObj.resolved || Math.abs(deltaPx) < 8) return;
          const now = performance.now();
          if (now - state.lastWheelTime < WHEEL_COOLDOWN_MS) return;
          state.lastWheelTime = now;
          selectCard(ctx, cardObj.uid);
          rotateCard(ctx, cardObj, deltaPx > 0 ? 90 : -90);
        },
        { passive: false }
      );
    }
  }

  TracksGame.Levels = {
    LEVEL_CONFIGS,
    cleanupDrag,
    getSelectedCard,
    selectCard,
    rotateCard,
    confirmLevel3Card,
    attachCardListeners
  };
})(typeof window !== 'undefined' ? window : globalThis);
