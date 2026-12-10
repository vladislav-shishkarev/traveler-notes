((global) => {
  'use strict';

  const TracksGame = (global.TracksGame = global.TracksGame || {});
  const { flashClass } = TracksGame.Dom;
  const Renderer = TracksGame.Renderer;

  function getCardSizePx() {
    const val = parseFloat(global.getComputedStyle(document.documentElement).getPropertyValue('--card-size'));
    return Number.isNaN(val) ? 98 : val;
  }

  /** Спавн карточек раунда в случайных непересекающихся координатах поляны */
  function spawnRoundCards(arenaEl, roundData, speed, onAttachCard) {
    const arenaW = arenaEl.clientWidth > 0 ? arenaEl.clientWidth : 340;
    const arenaH = arenaEl.clientHeight > 0 ? arenaEl.clientHeight : 360;
    const cardSize = getCardSizePx();
    const padX = arenaW < cardSize + 32 ? Math.max(4, Math.floor((arenaW - cardSize) / 2)) : 16;
    const padTop = arenaH < cardSize + 46 ? Math.max(4, Math.floor((arenaH - cardSize) / 2)) : 16;
    const padBottom = arenaH < cardSize + 46 ? padTop : 30;
    const usableW = Math.max(0, arenaW - cardSize - padX * 2);
    const usableH = Math.max(0, arenaH - cardSize - padTop - padBottom);

    const placedCenters = [];
    const cards = [];

    for (const data of roundData.cards) {
      let posX = padX + Math.random() * usableW;
      let posY = padTop + Math.random() * usableH;
      let bestX = posX;
      let bestY = posY;
      let bestMinDist = -1;
      let minDist = cardSize * 1.15;
      let placed = false;

      for (let attempt = 0; attempt < 90; attempt++) {
        if (attempt === 60) minDist = cardSize * 0.95;
        const cx = padX + Math.random() * usableW;
        const cy = padTop + Math.random() * usableH;
        const centerX = cx + cardSize / 2;
        const centerY = cy + cardSize / 2;

        let nearest = Infinity;
        for (const pt of placedCenters) {
          const d = Math.hypot(centerX - pt.x, centerY - pt.y);
          if (d < nearest) nearest = d;
        }
        if (nearest > bestMinDist) {
          bestMinDist = nearest;
          bestX = cx;
          bestY = cy;
        }
        if (nearest >= minDist) {
          posX = cx;
          posY = cy;
          placed = true;
          break;
        }
      }

      if (!placed) {
        posX = bestX;
        posY = bestY;
      }

      placedCenters.push({ x: posX + cardSize / 2, y: posY + cardSize / 2 });

      const angleRad = Math.random() * Math.PI * 2;
      const built = Renderer.createTrackEntity(data, roundData.level);
      const initDeg = data.initialRotation || 0;

      const cardObj = {
        uid: data.uid,
        data,
        ...built,
        x: posX,
        y: posY,
        vx: Math.cos(angleRad) * speed,
        vy: Math.sin(angleRad) * speed,
        phase: Math.random() * Math.PI * 2,
        visualDeg: initDeg,
        logicalDeg: ((initDeg % 360) + 360) % 360,
        hovered: false,
        dragging: false,
        resolved: false
      };

      built.entityEl.style.transform = `translate3d(${posX.toFixed(1)}px, ${posY.toFixed(1)}px, 0)`;
      arenaEl.appendChild(built.entityEl);
      onAttachCard(cardObj, roundData.level);
      cards.push(cardObj);
    }

    return cards;
  }

  /** Возвращает перетаскиваемую карточку обратно внутрь границ арены */
  function returnCardToArena(arenaEl, cardObj, targetX, targetY, withWrongBounce) {
    const cardSize = getCardSizePx();
    const maxX = Math.max(12, arenaEl.clientWidth - cardSize - 12);
    const maxY = Math.max(12, arenaEl.clientHeight - cardSize - 24);
    cardObj.x = Math.max(12, Math.min(maxX, targetX));
    cardObj.y = Math.max(12, Math.min(maxY, targetY));

    cardObj.entityEl.style.position = '';
    arenaEl.appendChild(cardObj.entityEl);
    cardObj.entityEl.style.transform = `translate3d(${cardObj.x.toFixed(1)}px, ${cardObj.y.toFixed(1)}px, 0)`;

    if (withWrongBounce) flashClass(cardObj.entityEl, 'is-wrong', 420);
  }

  /** Один шаг физики: мягкое отталкивание карточек, отражение от бортиков и покачивание */
  function stepCards(arenaEl, cards, dt, opts) {
    const { level, baseSpeed, loupeActive, animElapsed, selectedCardUid } = opts;
    const cardSize = getCardSizePx();
    const padX = 12;
    const padTop = 12;
    const maxX = Math.max(padX, arenaEl.clientWidth - cardSize - padX);
    const maxY = Math.max(padTop, arenaEl.clientHeight - cardSize - 26);
    const loupeFactor = loupeActive ? 0.5 : 1.0;

    const active = cards.filter((c) => !c.resolved && !c.dragging);
    const minSep = cardSize * 1.12;

    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        const a = active[i];
        const b = active[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.01 && dist < minSep) {
          const push = ((minSep - dist) / minSep) * baseSpeed * 10.8 * dt;
          const nx = dx / dist;
          const ny = dy / dist;
          a.vx += nx * push;
          a.vy += ny * push;
          b.vx -= nx * push;
          b.vy -= ny * push;
        }
      }
    }

    for (const card of active) {
      const mag = Math.hypot(card.vx, card.vy);
      if (mag > 0.001) {
        card.vx = (card.vx / mag) * baseSpeed;
        card.vy = (card.vy / mag) * baseSpeed;
      } else {
        card.vx = baseSpeed;
        card.vy = 0;
      }

      const isFocusedL3 = level === 3 && (card.hovered || selectedCardUid === card.uid);
      const speedMult = isFocusedL3 ? loupeFactor / 2.5 : loupeFactor;

      card.x += card.vx * speedMult * dt;
      card.y += card.vy * speedMult * dt;

      if (card.x < padX) { card.x = padX; card.vx = Math.abs(card.vx); }
      else if (card.x > maxX) { card.x = maxX; card.vx = -Math.abs(card.vx); }

      if (card.y < padTop) { card.y = padTop; card.vy = Math.abs(card.vy); }
      else if (card.y > maxY) { card.y = maxY; card.vy = -Math.abs(card.vy); }

      let vDx = 0;
      let vDy = 0;
      if (level === 1) {
        vDy = Math.sin(animElapsed * 2.2 + card.phase) * 3.2;
      } else if (level === 3 && !isFocusedL3) {
        vDx = Math.sin(animElapsed * 22 + card.phase) * 1.1;
        vDy = Math.cos(animElapsed * 19 + card.phase) * 1.1;
      }

      card.entityEl.style.transform =
        `translate3d(${(card.x + vDx).toFixed(1)}px, ${(card.y + vDy).toFixed(1)}px, 0)`;
    }
  }

  TracksGame.Physics = { getCardSizePx, spawnRoundCards, returnCardToArena, stepCards };
})(typeof window !== 'undefined' ? window : globalThis);
