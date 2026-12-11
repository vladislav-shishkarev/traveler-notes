((global) => {
  'use strict';

  const TracksGame = global.TracksGame;
  const { Generator, Renderer, Storage, Physics, Levels, Dom } = TracksGame;
  const { el } = Dom;
  const { LEVEL_CONFIGS } = Levels;

  const MAX_ERRORS_PER_LEVEL = 5;
  const ROUNDS_PER_LEVEL = 4;
  const MIN_ROUNDS_TO_PASS = 3;
  const LOUPE_DURATION_SEC = 2.5;

  const createEmptyLevelStat = () => ({ score: 0, penalties: 0, roundsWon: 0, timeSec: 0 });

  const dom = {};
  const state = {
    playerName: '',
    currentLevel: 1,
    maxLevelReached: 1,
    passedLevels: new Set(),
    levelStats: {
      1: createEmptyLevelStat(),
      2: createEmptyLevelStat(),
      3: createEmptyLevelStat()
    },
    currentRound: 1,
    score: 0,
    penaltiesTotal: 0,
    totalRoundsWon: 0,
    totalTimeElapsedSec: 0,

    levelRoundsWon: 0,
    levelErrors: 0,
    levelActive: false,
    roundStatuses: ['pending', 'pending', 'pending', 'pending'],
    usedTargetIds: {},
    loupeCharges: 1,
    loupeRemaining: 0,

    roundData: null,
    roundTimeRemaining: 25,
    lastDisplayedSec: -1,
    cards: [],
    selectedCardUid: null,
    foundCount: 0,
    targetTotalInRound: 0,
    remainingToSort: 0,

    paused: true,
    roundTransitionTimer: null,
    bannerTimer: null,
    lastFrameTime: 0,
    animElapsed: 0,
    lastWheelTime: 0,
    inspectorEnabled: false,
    activeDrag: null
  };

  function cacheDom() {
    const ids = {
      hudHomeLink: 'hud-home-link',
      hudPlayerName: 'hud-player-name',
      hudLevelSwitcher: 'hud-level-switcher',
      hudStage: 'hud-stage',
      hudLives: 'hud-lives',
      hudTimer: 'hud-timer',
      hudScore: 'hud-score',
      hudPenalties: 'hud-penalties',
      loupeBtn: 'loupe-btn',
      loupeCount: 'loupe-count',
      finishLevelBtn: 'finish-level-btn',
      levelTitleTag: 'level-title-tag',
      roundProgressText: 'round-progress-text',
      targetSlots: 'target-slots',
      rotationControls: 'rotation-controls',
      rotationSelectedLabel: 'rotation-selected-label',
      btnRotateLeft: 'btn-rotate-left',
      btnConfirmTrack: 'btn-confirm-track',
      btnRotateRight: 'btn-rotate-right',
      roundsTracker: 'rounds-tracker',
      arena: 'game-arena',
      arenaBanner: 'arena-banner',
      controlsHint: 'controls-hint',
      inspectorCheckbox: 'inspector-checkbox',
      modalBackdrop: 'game-modal-backdrop',
      modalBadge: 'modal-badge',
      modalTitle: 'modal-title',
      modalDescription: 'modal-description',
      modalDetails: 'modal-details',
      modalActions: 'modal-actions'
    };
    for (const [key, id] of Object.entries(ids)) {
      dom[key] = document.getElementById(id);
    }
  }

  function makeBtn(label, variantCls, onClick) {
    const btn = el('button', `btn ${variantCls}`, label);
    btn.type = 'button';
    btn.addEventListener('click', onClick);
    return btn;
  }

  function clearPendingTimers() {
    clearTimeout(state.roundTransitionTimer);
    clearTimeout(state.bannerTimer);
    state.roundTransitionTimer = null;
    state.bannerTimer = null;
  }

  function showBanner(text, variant = 'banner-info', durationMs = 0) {
    clearTimeout(state.bannerTimer);
    state.bannerTimer = null;
    dom.arenaBanner.textContent = text;
    dom.arenaBanner.className = `arena-banner ${variant}`;
    if (durationMs > 0) {
      state.bannerTimer = setTimeout(() => dom.arenaBanner.classList.add('hidden'), durationMs);
    }
  }

  function hideBanner() {
    clearTimeout(state.bannerTimer);
    state.bannerTimer = null;
    dom.arenaBanner.classList.add('hidden');
  }

  /* =========================================================
     Обновление интерфейса (HUD, эталоны, Лупа, Инспектор)
     ========================================================= */

  function updateLevelSwitcher() {
    if (!dom.hudLevelSwitcher) return;
    dom.hudLevelSwitcher.querySelectorAll('.hud-level-btn').forEach((btn) => {
      const lvl = Number(btn.dataset.level);
      const isActive = lvl === state.currentLevel;
      const isPassed = state.passedLevels.has(lvl);
      btn.classList.toggle('is-active', isActive);
      btn.classList.toggle('is-passed', isPassed);
      btn.disabled = isPassed;
      btn.setAttribute('aria-pressed', String(isActive));
      btn.title = `${LEVEL_CONFIGS[lvl].title}${isPassed ? ' (уже пройден)' : ''}`;
    });
  }

  function updateHud() {
    dom.hudPlayerName.textContent = `👤 ${state.playerName}`;
    dom.hudStage.textContent = `Раунд ${state.currentRound}/${ROUNDS_PER_LEVEL}`;
    updateLevelSwitcher();
    dom.hudScore.textContent = `Очки: ${state.score}`;
    dom.hudPenalties.textContent = `Штрафы: ${state.penaltiesTotal}`;

    const remainingLives = Math.max(0, MAX_ERRORS_PER_LEVEL - state.levelErrors);
    dom.hudLives.innerHTML = '';
    for (let i = 0; i < MAX_ERRORS_PER_LEVEL; i++) {
      dom.hudLives.appendChild(el('span', i >= remainingLives ? 'life-icon lost' : 'life-icon', '❤️'));
    }

    dom.loupeCount.textContent = String(state.loupeCharges);
    dom.loupeBtn.disabled = state.loupeCharges <= 0 || state.paused || state.loupeRemaining > 0;
    dom.loupeBtn.classList.toggle('is-active', state.loupeRemaining > 0);

    const secInt = Math.max(0, Math.ceil(state.roundTimeRemaining));
    dom.hudTimer.textContent = Storage.formatDuration(state.roundTimeRemaining, true);
    dom.hudTimer.classList.toggle('urgent', secInt <= 5 && secInt > 0 && !state.paused);
    state.lastDisplayedSec = secInt;

    if (!state.roundData) {
      dom.roundProgressText.textContent = `Подготовка уровня ${state.currentLevel}…`;
    } else if (state.currentLevel === 1) {
      dom.roundProgressText.textContent = `Найдено следов: ${state.foundCount} из ${state.targetTotalInRound}`;
    } else if (state.currentLevel === 2) {
      dom.roundProgressText.textContent = `Осталось разобрать: ${state.remainingToSort}`;
    } else {
      dom.roundProgressText.textContent = `Восстановлено следов: ${state.foundCount} из ${state.targetTotalInRound}`;
    }

    dom.roundsTracker.innerHTML = '';
    state.roundStatuses.forEach((st, r) => {
      const label = st === 'won' ? `✓ Р${r + 1}` : st === 'lost' ? `✕ Р${r + 1}` : `Р${r + 1}`;
      const mod = st === 'won' ? ' won' : st === 'lost' ? ' lost' : r === state.currentRound - 1 ? ' current' : '';
      dom.roundsTracker.appendChild(el('div', `round-dot${mod}`, label));
    });
  }

  function updateRotationUI() {
    if (state.currentLevel !== 3) return;
    const cardObj = Levels.getSelectedCard(state);
    const hasSel = Boolean(cardObj && !cardObj.resolved);
    dom.btnRotateLeft.disabled = !hasSel || state.paused;
    dom.btnRotateRight.disabled = !hasSel || state.paused;
    dom.btnConfirmTrack.disabled = !hasSel || state.paused;
    dom.rotationSelectedLabel.textContent = hasSel
      ? `Выбрана карточка • угол поворота: ${cardObj.logicalDeg}°`
      : 'Наведите курсор на след (или кликните)';
  }

  function renderReferencePanel(roundData) {
    const cfg = LEVEL_CONFIGS[roundData.level];
    const isLevel2 = roundData.level === 2;
    dom.levelTitleTag.textContent = cfg.shortTag;
    dom.controlsHint.textContent = cfg.hint;
    dom.targetSlots.innerHTML = '';

    const subText =
      roundData.level === 1
        ? 'Найдите 3 таких следа'
        : isLevel2
        ? 'Перетащите сюда совпадения'
        : 'Эталон (ориентация 0°)';

    for (const tpl of roundData.activeTargets) {
      const slot = el('div', isLevel2 ? 'target-slot compact drop-zone' : 'target-slot', [
        el('div', 'target-slot-svg-wrap', [Renderer.createTemplateSvg(tpl)]),
        el('div', 'target-slot-info', [
          el('div', 'target-slot-name', `${tpl.icon} ${tpl.name}`),
          el('div', 'target-slot-sub', subText)
        ])
      ]);
      slot.dataset.slotType = 'target';
      slot.dataset.targetId = tpl.id;
      dom.targetSlots.appendChild(slot);
    }

    if (isLevel2) {
      const trashSlot = el('div', 'target-slot compact drop-zone trash-slot', [
        el('div', 'trash-icon-box', '🗑'),
        el('div', 'target-slot-info', [
          el('div', 'target-slot-name', 'Ложный след'),
          el('div', 'target-slot-sub', 'Перетащите или ПКМ по карте')
        ])
      ]);
      trashSlot.dataset.slotType = 'trash';
      dom.targetSlots.appendChild(trashSlot);
    }

    dom.rotationControls.classList.toggle('hidden', roundData.level !== 3);
    updateRotationUI();
  }

  function recomputeTotals() {
    let score = 0;
    let penalties = 0;
    let roundsWon = 0;
    let timeSec = 0;
    for (const lvl of [1, 2, 3]) {
      const st = state.levelStats[lvl];
      score += st.score;
      penalties += st.penalties;
      roundsWon += st.roundsWon;
      timeSec += st.timeSec;
    }
    state.score = Math.max(0, score);
    state.penaltiesTotal = penalties;
    state.totalRoundsWon = roundsWon;
    state.totalTimeElapsedSec = timeSec;
  }

  function applyScore(delta) {
    const cur = state.levelStats[state.currentLevel];
    if (delta > 0) {
      cur.score += delta;
    } else if (delta < 0) {
      const pen = Math.abs(delta);
      const drop = Math.min(state.score, pen);
      cur.score -= drop;
      cur.penalties += pen;
    }
    recomputeTotals();
    updateHud();
  }

  function registerError() {
    state.levelErrors += 1;
    updateHud();
    if (state.levelErrors >= MAX_ERRORS_PER_LEVEL) {
      failLevel('Исчерпан лимит ошибок (5 из 5).');
    }
  }

  function deactivateLoupe() {
    state.loupeRemaining = 0;
    dom.arena.classList.remove('loupe-active');
    dom.loupeBtn.classList.remove('is-active');
  }

  function activateLoupe() {
    if (state.paused || state.loupeCharges <= 0 || state.loupeRemaining > 0) return;
    state.loupeCharges -= 1;
    state.loupeRemaining = LOUPE_DURATION_SEC;
    dom.arena.classList.add('loupe-active');
    TracksGame.Sound?.playLoupe();
    showBanner('🔍 Лупа следопыта активна! Помехи приглушены, скорость снижена.', 'banner-info', 2300);
    updateHud();
  }

  function toggleInspector(forceVal) {
    state.inspectorEnabled = typeof forceVal === 'boolean' ? forceVal : !state.inspectorEnabled;
    dom.inspectorCheckbox.checked = state.inspectorEnabled;
    dom.arena.classList.toggle('inspector-on', state.inspectorEnabled);
  }

  function clearArenaCards() {
    Levels.cleanupDrag(ctx);
    state.cards.forEach((c) => c.entityEl?.remove());
    state.cards = [];
    state.selectedCardUid = null;
    deactivateLoupe();
  }

  /* =========================================================
     Управление раундами, уровнями и модалками
     ========================================================= */

  const showModal = () => dom.modalBackdrop.classList.remove('hidden');
  const hideModal = () => dom.modalBackdrop.classList.add('hidden');

  function renderModalRows(rows) {
    dom.modalDetails.innerHTML = '';
    for (const [label, value] of rows) {
      dom.modalDetails.appendChild(el('div', 'detail-row', [el('span', '', label), el('strong', '', value)]));
    }
  }

  function createModalLevelNav(labelText, activeLevel, onSelectLevel) {
    const btns = [1, 2, 3].map((lvl) => {
      const isActive = lvl === activeLevel;
      const isPassed = state.passedLevels.has(lvl);
      const text = `Ур. ${lvl}${isPassed ? ' ✓' : ''}`;
      const cls = `btn btn-secondary modal-level-pill${isActive ? ' is-active' : ''}${isPassed ? ' is-passed' : ''}`;
      const btn = el('button', cls, text);
      btn.type = 'button';
      btn.disabled = isActive || isPassed;
      btn.title = `${LEVEL_CONFIGS[lvl].title}${isPassed ? ' (уже пройден)' : ''}`;
      btn.addEventListener('click', () => onSelectLevel(lvl));
      return btn;
    });
    return el('div', 'modal-level-nav', [
      el('span', 'modal-level-nav-label', labelText),
      el('div', 'modal-level-nav-btns', btns)
    ]);
  }

  function hasOtherOpenLevels(excludeLevel) {
    return [1, 2, 3].some((lvl) => lvl !== excludeLevel && !state.passedLevels.has(lvl));
  }

  function clearUnpassedLevelStats() {
    for (const lvl of [1, 2, 3]) {
      if (!state.passedLevels.has(lvl)) {
        state.levelStats[lvl] = createEmptyLevelStat();
      }
    }
    recomputeTotals();
  }

  function jumpToLevel(levelNumber) {
    if (state.roundTransitionTimer) return;
    const lvl = Number(levelNumber);
    if (!LEVEL_CONFIGS[lvl] || state.passedLevels.has(lvl)) return;
    if (lvl === state.currentLevel && dom.modalBackdrop.classList.contains('hidden')) return;
    showLevelBriefing(lvl);
  }

  function beginLevel(levelNumber) {
    if (state.passedLevels.has(levelNumber)) return;
    clearPendingTimers();
    hideBanner();
    state.currentLevel = levelNumber;
    state.maxLevelReached = Math.max(state.maxLevelReached, levelNumber);
    state.currentRound = 1;
    state.roundData = null;
    state.levelRoundsWon = 0;
    state.levelErrors = 0;
    state.levelActive = true;
    state.roundStatuses = ['pending', 'pending', 'pending', 'pending'];
    state.usedTargetIds = {};
    state.loupeCharges = 1;
    clearUnpassedLevelStats();
    clearArenaCards();
    startRound(1);
  }

  function showLevelBriefing(levelNumber) {
    if (state.passedLevels.has(levelNumber)) return;
    clearPendingTimers();
    state.paused = true;
    Levels.cleanupDrag(ctx);

    const cfg = LEVEL_CONFIGS[levelNumber];

    dom.modalBadge.className = 'modal-badge';
    dom.modalBadge.textContent = `Уровень ${levelNumber} из 3`;
    dom.modalTitle.textContent = cfg.title;
    dom.modalDescription.textContent = cfg.briefDescription;

    dom.modalDetails.innerHTML = '';
    for (const rule of cfg.briefRules) {
      dom.modalDetails.appendChild(el('div', '', /^[🎯🔄✅⏱]/.test(rule) ? rule : `• ${rule}`));
    }
    if (hasOtherOpenLevels(levelNumber)) {
      dom.modalDetails.appendChild(
        createModalLevelNav('Выбрать другой уровень:', levelNumber, (lvl) => showLevelBriefing(lvl))
      );
    }

    dom.modalActions.innerHTML = '';
    const canResumeCurrent =
      state.levelActive &&
      Boolean(state.roundData) &&
      state.roundStatuses[state.currentRound - 1] === 'pending' &&
      state.levelErrors < MAX_ERRORS_PER_LEVEL &&
      !state.passedLevels.has(state.currentLevel) &&
      levelNumber !== state.currentLevel;

    if (canResumeCurrent) {
      dom.modalActions.appendChild(
        makeBtn(`Вернуться в Ур. ${state.currentLevel}`, 'btn-secondary', () => {
          hideModal();
          state.lastFrameTime = performance.now();
          state.paused = false;
          updateHud();
          updateRotationUI();
        })
      );
    } else if (state.passedLevels.size > 0) {
      dom.modalActions.appendChild(
        makeBtn('Завершить и сохранить результат', 'btn-secondary', () => finishGameAndGoToRating(false))
      );
    }

    const startBtn = makeBtn(`Начать уровень ${levelNumber}!`, 'btn-primary', () => {
      hideModal();
      beginLevel(levelNumber);
    });
    dom.modalActions.appendChild(startBtn);

    showModal();
    startBtn.focus();
  }

  function startRound(roundNumber) {
    clearPendingTimers();
    hideBanner();
    clearArenaCards();

    const cfg = LEVEL_CONFIGS[state.currentLevel];
    state.currentRound = roundNumber;
    state.roundTimeRemaining = cfg.roundTime;
    state.lastDisplayedSec = cfg.roundTime;

    const roundData = Generator.generateRound(state.currentLevel, roundNumber, state.usedTargetIds);
    state.roundData = roundData;
    roundData.activeTargets.forEach((t) => { state.usedTargetIds[t.id] = true; });

    state.foundCount = 0;
    state.targetTotalInRound = roundData.cards.filter((c) => c.isTarget).length;
    state.remainingToSort = roundData.cards.length;

    renderReferencePanel(roundData);
    state.cards = Physics.spawnRoundCards(dom.arena, roundData, cfg.speed, (cardObj, lvl) =>
      Levels.attachCardListeners(ctx, cardObj, lvl)
    );

    state.paused = false;
    state.lastFrameTime = performance.now();
    updateHud();
    updateRotationUI();
  }

  function completeRoundWin() {
    state.paused = true;
    Levels.cleanupDrag(ctx);
    const cfg = LEVEL_CONFIGS[state.currentLevel];
    const timeBonus = Math.max(0, Math.ceil(state.roundTimeRemaining)) * cfg.timeBonusPerSec;

    state.roundStatuses[state.currentRound - 1] = 'won';
    state.levelRoundsWon += 1;
    state.levelStats[state.currentLevel].roundsWon += 1;
    recomputeTotals();
    if (timeBonus > 0) applyScore(timeBonus);
    else updateHud();

    TracksGame.Sound?.playRoundWin();
    showBanner(
      `🎉 Раунд ${state.currentRound} пройден!${timeBonus > 0 ? ` Бонус за время: +${timeBonus}` : ''}`,
      'banner-success'
    );
    state.roundTransitionTimer = setTimeout(advanceAfterRound, 650);
  }

  function handleRoundTimeout() {
    state.paused = true;
    Levels.cleanupDrag(ctx);
    const cfg = LEVEL_CONFIGS[state.currentLevel];
    state.roundStatuses[state.currentRound - 1] = 'lost';
    applyScore(-cfg.timeoutPenalty);
    TracksGame.Sound?.playWrong();

    showBanner(`⏰ Время раунда вышло! Штраф -${cfg.timeoutPenalty} очков.`, 'banner-error');

    const remainingRounds = ROUNDS_PER_LEVEL - state.currentRound;
    if (state.levelRoundsWon + remainingRounds < MIN_ROUNDS_TO_PASS) {
      state.roundTransitionTimer = setTimeout(
        () => failLevel('Недостаточно оставшихся раундов для прохождения уровня (нужно 3 из 4).'),
        950
      );
      return;
    }
    state.roundTransitionTimer = setTimeout(advanceAfterRound, 1050);
  }

  function advanceAfterRound() {
    if (state.currentRound < ROUNDS_PER_LEVEL) {
      startRound(state.currentRound + 1);
    } else if (state.levelRoundsWon >= MIN_ROUNDS_TO_PASS) {
      showLevelSummaryModal(true, 'Уровень успешно пройден!');
    } else {
      failLevel('Выполнено меньше 3 раундов из 4.');
    }
  }

  function failLevel(reasonText) {
    clearPendingTimers();
    state.paused = true;
    Levels.cleanupDrag(ctx);
    updateHud();
    showLevelSummaryModal(false, reasonText);
  }

  function handleEarlyFinishClick() {
    if (state.roundTransitionTimer || !dom.modalBackdrop.classList.contains('hidden')) return;
    clearPendingTimers();
    state.paused = true;
    Levels.cleanupDrag(ctx);
    updateHud();

    const passed = state.levelRoundsWon >= MIN_ROUNDS_TO_PASS && state.levelErrors < MAX_ERRORS_PER_LEVEL;
    showLevelSummaryModal(
      passed,
      passed
        ? 'Уровень завершён досрочно: минимальный порог (3 из 4 раундов) уже выполнен!'
        : 'Уровень остановлен досрочно.'
    );
  }

  function finishGameAndGoToRating(completedAll) {
    clearPendingTimers();
    state.paused = true;
    clearUnpassedLevelStats();
    const saved = Storage.saveGameResult({
      playerName: state.playerName,
      score: state.score,
      penalties: state.penaltiesTotal,
      maxLevelReached: Math.max(state.maxLevelReached, state.currentLevel),
      levelsPassed: state.passedLevels.size,
      completedAll: Boolean(completedAll || state.passedLevels.size >= 3),
      roundsWon: state.totalRoundsWon,
      roundsTotal: Math.max(ROUNDS_PER_LEVEL * 3, state.totalRoundsWon),
      totalTimeSec: Math.max(1, Math.round(state.totalTimeElapsedSec))
    });
    global.location.href = Storage.buildRatingUrl(saved);
  }

  function showLevelSummaryModal(passed, reason) {
    state.levelActive = false;
    if (passed) {
      state.passedLevels.add(state.currentLevel);
    } else {
      clearUnpassedLevelStats();
      updateHud();
    }
    updateLevelSwitcher();

    const allPassed = state.passedLevels.size >= 3;
    const nextUnpassed =
      [1, 2, 3].find((lvl) => lvl > state.currentLevel && !state.passedLevels.has(lvl)) ||
      [1, 2, 3].find((lvl) => !state.passedLevels.has(lvl)) ||
      null;

    dom.modalBadge.className = `modal-badge ${passed ? 'badge-win' : 'badge-fail'}`;
    dom.modalBadge.textContent = passed ? `Уровень ${state.currentLevel} пройден!` : `Уровень ${state.currentLevel} не пройден`;
    dom.modalTitle.textContent = passed
      ? (allPassed ? '🏆 Все испытания пройдены!' : nextUnpassed ? `Путь открыт на Уровень ${nextUnpassed}!` : `Уровень ${state.currentLevel} завершён!`)
      : 'Попытка остановлена';
    dom.modalDescription.textContent = reason || '';

    renderModalRows([
      ['Пройдено раундов на уровне', `${state.levelRoundsWon} из ${ROUNDS_PER_LEVEL}`],
      ['Ошибок на уровне', `${state.levelErrors} из ${MAX_ERRORS_PER_LEVEL}`],
      ['Текущие очки', String(state.score)],
      ['Накопленные штрафы', String(state.penaltiesTotal)]
    ]);

    if (!passed) {
      dom.modalDetails.appendChild(
        el('div', 'modal-warning-box', 'Для зачёта уровня нужно пройти минимум 3 раунда из 4 (и не допустить 5 ошибок).')
      );
    }

    if (hasOtherOpenLevels(state.currentLevel)) {
      dom.modalDetails.appendChild(
        createModalLevelNav('Перейти сразу к уровню:', state.currentLevel, (lvl) => {
          showLevelBriefing(lvl);
        })
      );
    }

    dom.modalActions.innerHTML = '';
    if (passed && allPassed) {
      dom.modalActions.appendChild(makeBtn('Завершить игру и перейти к рейтингу →', 'btn-primary', () => finishGameAndGoToRating(true)));
    } else if (passed && nextUnpassed) {
      dom.modalActions.append(
        makeBtn('Завершить и сохранить результат', 'btn-secondary', () => finishGameAndGoToRating(false)),
        makeBtn(`Перейти на Уровень ${nextUnpassed} →`, 'btn-primary', () => {
          showLevelBriefing(nextUnpassed);
        })
      );
    } else if (passed) {
      dom.modalActions.appendChild(makeBtn('Завершить игру и перейти к рейтингу →', 'btn-primary', () => finishGameAndGoToRating(true)));
    } else {
      dom.modalActions.append(
        makeBtn('Закончить игру и сохранить результат', 'btn-secondary', () => finishGameAndGoToRating(false)),
        makeBtn('Переиграть этот уровень', 'btn-primary', () => {
          hideModal();
          beginLevel(state.currentLevel);
        })
      );
    }
    showModal();
  }

  function handleExitToMenuClick(e) {
    e.preventDefault();
    if (state.roundTransitionTimer) return;

    if (!state.roundData && state.score === 0 && state.totalRoundsWon === 0 && state.passedLevels.size === 0) {
      global.location.href = Storage.buildLandingUrl(state.playerName);
      return;
    }

    if (!dom.modalBackdrop.classList.contains('hidden')) {
      if (global.confirm('Выйти в главное меню? Несохранённый прогресс экспедиции будет потерян.')) {
        clearPendingTimers();
        global.location.href = Storage.buildLandingUrl(state.playerName);
      }
      return;
    }

    state.paused = true;
    Levels.cleanupDrag(ctx);
    updateHud();
    updateRotationUI();

    dom.modalBadge.className = 'modal-badge badge-fail';
    dom.modalBadge.textContent = 'Подтверждение выхода';
    dom.modalTitle.textContent = 'Выйти в главное меню?';
    dom.modalDescription.textContent =
      'Если уйти сейчас, текущий прогресс этой экспедиции не сохранится в таблице рекордов.';
    renderModalRows([
      ['Текущий уровень', `${state.currentLevel} из 3 (Раунд ${state.currentRound} из ${ROUNDS_PER_LEVEL})`],
      ['Набранные очки', String(state.score)]
    ]);

    dom.modalActions.innerHTML = '';
    const resumeBtn = makeBtn('Продолжить игру', 'btn-primary', () => {
      hideModal();
      state.lastFrameTime = performance.now();
      state.paused = false;
      updateHud();
      updateRotationUI();
    });
    dom.modalActions.append(
      makeBtn('Выйти без сохранения', 'btn-danger', () => {
        clearPendingTimers();
        global.location.href = Storage.buildLandingUrl(state.playerName);
      }),
      resumeBtn
    );
    showModal();
    resumeBtn.focus();
  }

  /* =========================================================
     Игровой цикл (requestAnimationFrame) и управление
     ========================================================= */

  const ctx = {
    state,
    dom,
    applyScore,
    registerError,
    updateHud,
    updateRotationUI,
    completeRoundWin,
    showBanner
  };

  function gameLoop(now) {
    global.requestAnimationFrame(gameLoop);
    if (!state.lastFrameTime) {
      state.lastFrameTime = now;
      return;
    }
    const rawDt = Math.max(0, (now - state.lastFrameTime) / 1000);
    const physicsDt = Math.min(rawDt, 0.05);
    state.lastFrameTime = now;
    if (state.paused) return;

    const roundDt = Math.min(rawDt, Math.max(0, state.roundTimeRemaining));
    state.animElapsed += physicsDt;
    state.levelStats[state.currentLevel].timeSec += roundDt;
    state.totalTimeElapsedSec += roundDt;

    if (state.loupeRemaining > 0) {
      state.loupeRemaining -= rawDt;
      if (state.loupeRemaining <= 0) {
        deactivateLoupe();
        updateHud();
      }
    }

    state.roundTimeRemaining -= rawDt;
    const secDisplay = Math.max(0, Math.ceil(state.roundTimeRemaining));
    if (secDisplay !== state.lastDisplayedSec) {
      dom.hudTimer.textContent = Storage.formatDuration(state.roundTimeRemaining, true);
      dom.hudTimer.classList.toggle('urgent', secDisplay <= 5 && secDisplay > 0);
      state.lastDisplayedSec = secDisplay;
    }

    if (state.roundTimeRemaining <= 0) {
      state.roundTimeRemaining = 0;
      dom.hudTimer.textContent = '00:00';
      dom.hudTimer.classList.remove('urgent');
      handleRoundTimeout();
      return;
    }

    Physics.stepCards(dom.arena, state.cards, physicsDt, {
      level: state.currentLevel,
      baseSpeed: LEVEL_CONFIGS[state.currentLevel].speed,
      loupeActive: state.loupeRemaining > 0,
      animElapsed: state.animElapsed,
      selectedCardUid: state.selectedCardUid
    });
  }

  function bindGlobalControls() {
    dom.hudHomeLink?.addEventListener('click', handleExitToMenuClick);
    dom.hudLevelSwitcher?.querySelectorAll('.hud-level-btn').forEach((btn) => {
      btn.addEventListener('click', () => jumpToLevel(btn.dataset.level));
    });
    dom.loupeBtn.addEventListener('click', activateLoupe);
    dom.finishLevelBtn.addEventListener('click', handleEarlyFinishClick);
    dom.inspectorCheckbox.addEventListener('change', () => toggleInspector(dom.inspectorCheckbox.checked));

    dom.btnRotateLeft.addEventListener('click', () => Levels.rotateCard(ctx, Levels.getSelectedCard(state), -90));
    dom.btnRotateRight.addEventListener('click', () => Levels.rotateCard(ctx, Levels.getSelectedCard(state), 90));
    dom.btnConfirmTrack.addEventListener('click', () => Levels.confirmLevel3Card(ctx, Levels.getSelectedCard(state)));

    global.addEventListener('keydown', (e) => {
      if (state.paused) return;

      if (e.code === 'F2') {
        e.preventDefault();
        toggleInspector();
        return;
      }

      if (e.code === 'KeyH') {
        e.preventDefault();
        activateLoupe();
      } else if (state.currentLevel === 3) {
        const sel = Levels.getSelectedCard(state);
        if (!sel) return;
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') { e.preventDefault(); Levels.rotateCard(ctx, sel, -90); }
        else if (e.code === 'KeyD' || e.code === 'ArrowRight') { e.preventDefault(); Levels.rotateCard(ctx, sel, 90); }
        else if (e.code === 'Space' || e.code === 'Enter') {
          if (e.repeat) return;
          if (e.target?.closest?.('button, a, input, select, textarea')) return;
          e.preventDefault();
          Levels.confirmLevel3Card(ctx, sel);
        }
      }
    });
  }

  function initGame() {
    const activePlayer = Storage.getActivePlayer();
    if (!activePlayer) {
      global.location.href = 'index.html';
      return;
    }
    cacheDom();
    state.playerName = activePlayer.name;
    const initialLevel = Storage.getRequestedLevel();
    state.currentLevel = initialLevel;
    state.maxLevelReached = initialLevel;
    bindGlobalControls();
    toggleInspector(false);
    TracksGame.GameState = state;
    updateHud();
    global.requestAnimationFrame(gameLoop);
    showLevelBriefing(initialLevel);
  }

  document.addEventListener('DOMContentLoaded', initGame);
})(window);
