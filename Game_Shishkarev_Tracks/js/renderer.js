((global) => {
  'use strict';

  const TracksGame = (global.TracksGame = global.TracksGame || {});
  const { el, svgEl, spawnFloatText } = TracksGame.Dom;
  const GRID_SIZE = TracksGame.GRID_SIZE || 10;

  const PIXEL_COLOR = '#263238';
  const GRID_LINE_COLOR = '#f1f5f9';
  const BG_COLOR = '#ffffff';
  const NOISE_COLORS = ['#e67e22', '#27ae60', '#8e44ad', '#546e7a'];

  /** Динамически строит <svg viewBox="0 0 10 10"> с белой подложкой, сеткой и пикселями следа */
  function createTrackSvg(types, colors) {
    const svg = svgEl('svg', { viewBox: '0 0 10 10', class: 'track-svg', 'aria-hidden': 'true' });
    svg.appendChild(svgEl('rect', { x: 0, y: 0, width: 10, height: 10, fill: BG_COLOR }));

    const gridGroup = svgEl('g', { stroke: GRID_LINE_COLOR, 'stroke-width': 0.07 });
    for (let i = 1; i < GRID_SIZE; i++) {
      gridGroup.append(
        svgEl('line', { x1: i, y1: 0, x2: i, y2: GRID_SIZE }),
        svgEl('line', { x1: 0, y1: i, x2: GRID_SIZE, y2: i })
      );
    }
    svg.appendChild(gridGroup);

    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const cellType = types[r][c];
        if (cellType === 0) continue;

        const isColor = cellType === 2;
        const colorIdx = colors?.[r]?.[c] ?? 0;
        const attrs = {
          x: (c + 0.05).toFixed(2),
          y: (r + 0.05).toFixed(2),
          width: '0.90',
          height: '0.90',
          fill: isColor ? (NOISE_COLORS[colorIdx % NOISE_COLORS.length] || NOISE_COLORS[0]) : PIXEL_COLOR
        };
        if (isColor) attrs.class = 'noise-color-pixel';
        svg.appendChild(svgEl('rect', attrs));
      }
    }
    return svg;
  }

  const createTemplateSvg = (template) => createTrackSvg(template.matrix, null);

  function formatInspectorText(cardData) {
    const m = cardData.metrics || {};
    if (cardData.isTarget) {
      const ownPct = Math.round((m.ownSimilarity || 0) * 100);
      const otherPct = Math.round((m.bestOtherSimilarity || 0) * 100);
      const label = cardData.targetShortName || cardData.targetName || 'Эталон';
      return `${label} • J=${ownPct}% | чужой max=${otherPct}%`;
    }
    const fakeMax = Math.round((m.bestActiveSimilarity || m.bestOtherSimilarity || 0) * 100);
    const srcLabel = cardData.sourceType === 'cluster' ? 'кластер' : (cardData.sourceName || 'чужой');
    return `Фальшивка (${srcLabel}) • max J=${fakeMax}%`;
  }

  /** Создаёт DOM-карточку следа (.track-entity) для игровой арены */
  function createTrackEntity(cardData, level) {
    const initDeg = cardData.initialRotation || 0;
    const rotatorEl = el('div', 'trace-rotator', [createTrackSvg(cardData.types, cardData.colors)]);
    rotatorEl.style.transform = `rotate(${initDeg}deg)`;

    const angleChipEl = level === 3 ? el('span', 'angle-chip hidden', `${initDeg}°`) : null;
    const cardEl = el('div', 'track-card', [rotatorEl, angleChipEl]);
    cardEl.setAttribute('role', 'button');
    cardEl.setAttribute('tabindex', '0');
    cardEl.setAttribute('aria-label', level === 3 ? 'Карточка следа (можно вращать)' : 'Карточка следа');

    const badgeCls = `inspector-badge ${cardData.isTarget ? 'badge-valid' : 'badge-fake'}`;
    const badgeEl = el('div', badgeCls, formatInspectorText(cardData));

    const entityEl = el('div', level === 2 ? 'track-entity mode-drag' : 'track-entity', [cardEl, badgeEl]);
    entityEl.dataset.uid = cardData.uid;

    return { entityEl, cardEl, rotatorEl, angleChipEl, badgeEl };
  }

  const spawnFloatingScore = (containerEl, x, y, text, variant) =>
    spawnFloatText(containerEl, x, y, text, variant, false);

  TracksGame.Renderer = {
    NOISE_COLORS,
    createTrackSvg,
    createTemplateSvg,
    formatInspectorText,
    createTrackEntity,
    spawnFloatingScore
  };
})(typeof window !== 'undefined' ? window : globalThis);
