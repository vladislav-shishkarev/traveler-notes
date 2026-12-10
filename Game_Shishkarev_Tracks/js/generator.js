((global) => {
  'use strict';

  const TracksGame = (global.TracksGame = global.TracksGame || {});
  const GRID_SIZE = TracksGame.GRID_SIZE || 10;
  const Matrix = TracksGame.Matrix;
  const MAX_ATTEMPTS = 60;

  const LEVEL_NOISE_CONFIG = {
    1: { delMin: 2, delMax: 3, blackMin: 4, blackMax: 6, colorMin: 0, colorMax: 0, thetaMin: 0.65, validAngles: [0], fakeAngles: [0] },
    2: { delMin: 2, delMax: 4, blackMin: 4, blackMax: 6, colorMin: 5, colorMax: 8, thetaMin: 0.58, validAngles: [0, 90, 180, 270], fakeAngles: [0, 90, 180, 270] },
    3: { delMin: 3, delMax: 4, blackMin: 5, blackMax: 7, colorMin: 6, colorMax: 9, thetaMin: 0.58, validAngles: [90, 180, 270], fakeAngles: [0, 90, 180, 270] }
  };

  const randInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
  const pickRandom = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function shuffleInPlace(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  const createEmptyGrid = (fillValue) =>
    Array.from({ length: GRID_SIZE }, () => new Array(GRID_SIZE).fill(fillValue));

  /** Извлекает две бинарные проекции следа: dark (только чёрные) и all (чёрные + цветной шум) */
  function extractProjections(types) {
    const dark = createEmptyGrid(0);
    const all = createEmptyGrid(0);
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (types[r][c] === 1) dark[r][c] = all[r][c] = 1;
        else if (types[r][c] === 2) all[r][c] = 1;
      }
    }
    return { dark, all };
  }

  /** Искажает матрицу: частичное стирание (до 15%), чёрный шум и цветной шум */
  function distortBinaryMatrix(baseMatrix, delCount, blackAddCount, colorAddCount) {
    const types = createEmptyGrid(0);
    const colors = createEmptyGrid(-1);
    const blackCells = [];
    const emptyCells = [];

    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (baseMatrix[r][c] === 1) {
          types[r][c] = 1;
          blackCells.push([r, c]);
        } else {
          emptyCells.push([r, c]);
        }
      }
    }

    const actualDel = Math.min(delCount, Math.floor(blackCells.length * 0.15));
    shuffleInPlace(blackCells);
    for (let i = 0; i < actualDel; i++) {
      const [r, c] = blackCells[i];
      types[r][c] = 0;
    }

    shuffleInPlace(emptyCells);
    let idx = 0;
    const actualBlack = Math.min(blackAddCount, emptyCells.length);
    for (let i = 0; i < actualBlack; i++) {
      const [r, c] = emptyCells[idx++];
      types[r][c] = 1;
    }

    const actualColor = Math.min(colorAddCount, emptyCells.length - idx);
    for (let i = 0; i < actualColor; i++) {
      const [r, c] = emptyCells[idx++];
      types[r][c] = 2;
      colors[r][c] = randInt(0, 3);
    }

    return { types, colors };
  }

  /** Кластерный генератор связного случайного следа (2–4 пятна площадью 20–30 пикселей) */
  function generateClusterBaseMatrix() {
    const mat = createEmptyGrid(0);
    const targetArea = randInt(20, 30);
    const blobCount = randInt(2, 4);
    const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const seeds = [];
    let filled = 0;

    for (let s = 0; s < blobCount; s++) {
      const sr = randInt(1, 8);
      const sc = randInt(1, 8);
      seeds.push([sr, sc]);
      if (mat[sr][sc] === 0) {
        mat[sr][sc] = 1;
        filled++;
      }
    }

    let guard = 0;
    while (filled < targetArea && guard++ < 400) {
      const blobIdx = randInt(0, seeds.length - 1);
      const [cr, cc] = seeds[blobIdx];
      const [dr, dc] = dirs[randInt(0, 3)];
      const nr = cr + dr;
      const nc = cc + dc;
      if (nr >= 1 && nr <= 8 && nc >= 1 && nc <= 8) {
        seeds[blobIdx] = [nr, nc];
        if (mat[nr][nc] === 0) {
          mat[nr][nc] = 1;
          filled++;
        }
      }
    }
    return mat;
  }

  /** Единая функция поиска максимального сходства со списком эталонов (с опцией исключения своего id) */
  function bestSimilarityInList(projMatrix, templates, excludeId = null) {
    let similarity = 0;
    let name = '';
    for (const tpl of templates) {
      if (excludeId && tpl.id === excludeId) continue;
      const sim = Matrix.maxRotatedJaccard(projMatrix, tpl);
      if (sim > similarity) {
        similarity = sim;
        name = tpl.shortName || tpl.name;
      }
    }
    return { similarity, name };
  }

  function initNoiseBudget(cfg) {
    return {
      del: randInt(cfg.delMin, cfg.delMax),
      black: randInt(cfg.blackMin, cfg.blackMax),
      color: cfg.colorMax > 0 ? randInt(cfg.colorMin, cfg.colorMax) : 0
    };
  }

  function relaxNoiseBudget(budget, attempt, hasColor) {
    if (attempt >= 35 && (attempt - 35) % 10 === 0) {
      budget.del = Math.max(1, budget.del - 1);
      budget.black = Math.max(2, budget.black - 1);
      if (hasColor) budget.color = Math.max(2, budget.color - 1);
    }
  }

  function buildTrackRecord(meta, angles, distorted, metrics, passedFilter) {
    return {
      ...meta,
      initialRotation: pickRandom(angles),
      types: distorted.types,
      colors: distorted.colors,
      metrics,
      passedFilter
    };
  }

  /** Генерация ВЕРНОГО следа с проверкой однозначности по Жаккару */
  function generateValidTrack(targetTemplate, level) {
    const cfg = LEVEL_NOISE_CONFIG[level] || LEVEL_NOISE_CONFIG[1];
    const budget = initNoiseBudget(cfg);
    const meta = {
      isTarget: true,
      targetId: targetTemplate.id,
      targetName: targetTemplate.name,
      targetShortName: targetTemplate.shortName,
      sourceType: 'target',
      sourceName: targetTemplate.shortName
    };

    let bestCandidate = null;
    let bestScore = -Infinity;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      relaxNoiseBudget(budget, attempt, cfg.colorMax > 0);

      const distorted = distortBinaryMatrix(targetTemplate.matrix, budget.del, budget.black, budget.color);
      const proj = extractProjections(distorted.types);

      const ownDark = Matrix.jaccardBinary(proj.dark, targetTemplate.matrix);
      const ownAll = Matrix.jaccardBinary(proj.all, targetTemplate.matrix);
      const otherDark = bestSimilarityInList(proj.dark, TracksGame.Templates, targetTemplate.id);
      const otherAll = bestSimilarityInList(proj.all, TracksGame.Templates, targetTemplate.id);

      let selfRotMax = 0;
      for (let r = 1; r < 4; r++) {
        const sim = Matrix.jaccardBinary(Matrix.rotateMatrix(proj.dark, r * 90), targetTemplate.matrix);
        if (sim > selfRotMax) selfRotMax = sim;
      }

      const passed =
        ownDark >= cfg.thetaMin &&
        ownAll >= 0.46 &&
        otherDark.similarity <= 0.45 &&
        ownDark - otherDark.similarity >= 0.2 &&
        ownAll - otherAll.similarity >= 0.12 &&
        (level !== 3 || ownDark - selfRotMax >= 0.16);

      const metrics = {
        ownSimilarity: ownDark,
        ownSimilarityAll: ownAll,
        bestOtherSimilarity: otherDark.similarity,
        bestOtherSimilarityAll: otherAll.similarity,
        bestOtherName: otherDark.name,
        selfRotMaxSimilarity: selfRotMax,
        attempts: attempt
      };

      const quality = ownDark - otherDark.similarity - (level === 3 ? selfRotMax * 0.5 : 0);
      if (quality > bestScore) {
        bestScore = quality;
        bestCandidate = { distorted, metrics };
      }

      if (passed) return buildTrackRecord(meta, cfg.validAngles, distorted, metrics, true);
    }

    return buildTrackRecord(meta, cfg.validAngles, bestCandidate.distorted, bestCandidate.metrics, false);
  }

  /** Генерация ЛОЖНОГО следа (чужой эталон или связный кластер) с фильтром отличия от активных эталонов */
  function generateFakeTrack(activeTargets, level, forcedSourceType) {
    const cfg = LEVEL_NOISE_CONFIG[level] || LEVEL_NOISE_CONFIG[1];
    const activeIds = new Set(activeTargets.map((t) => t.id));
    const inactive = TracksGame.Templates.filter((t) => !activeIds.has(t.id));
    const preferredType = forcedSourceType || (Math.random() < 0.5 && inactive.length > 0 ? 'other_template' : 'cluster');
    const budget = initNoiseBudget(cfg);

    let bestCandidate = null;
    let bestPenalty = Infinity;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      relaxNoiseBudget(budget, attempt, cfg.colorMax > 0);

      const useTemplate = preferredType === 'other_template' && inactive.length > 0;
      const foreignTpl = useTemplate ? pickRandom(inactive) : null;
      const sourceType = useTemplate ? 'other_template' : 'cluster';
      const sourceName = useTemplate ? (foreignTpl.shortName || foreignTpl.name) : 'кластер';
      const baseMatrix = useTemplate ? foreignTpl.matrix : generateClusterBaseMatrix();

      const distorted = useTemplate
        ? distortBinaryMatrix(baseMatrix, budget.del, budget.black, budget.color)
        : distortBinaryMatrix(baseMatrix, 0, Math.max(1, Math.floor(budget.black * 0.5)), budget.color);

      const proj = extractProjections(distorted.types);
      const activeDark = bestSimilarityInList(proj.dark, activeTargets);
      const activeAll = bestSimilarityInList(proj.all, activeTargets);
      const passed = activeDark.similarity <= 0.4 && activeAll.similarity <= 0.38;

      const metrics = {
        ownSimilarity: 0,
        ownSimilarityAll: 0,
        bestOtherSimilarity: activeDark.similarity,
        bestOtherSimilarityAll: activeAll.similarity,
        bestOtherName: activeDark.name,
        bestActiveSimilarity: activeDark.similarity,
        bestActiveSimilarityAll: activeAll.similarity,
        bestActiveName: activeDark.name,
        attempts: attempt
      };

      const meta = { isTarget: false, targetId: null, targetName: null, targetShortName: null, sourceType, sourceName };
      const penalty = Math.max(activeDark.similarity, activeAll.similarity);
      if (penalty < bestPenalty) {
        bestPenalty = penalty;
        bestCandidate = { meta, distorted, metrics };
      }

      if (passed) return buildTrackRecord(meta, cfg.fakeAngles, distorted, metrics, true);
    }

    return buildTrackRecord(bestCandidate.meta, cfg.fakeAngles, bestCandidate.distorted, bestCandidate.metrics, false);
  }

  /** Генерирует полный набор карточек и активных эталонов для раунда (1..4) */
  function generateRound(level, roundNumber, usedTargetIds) {
    const all = shuffleInPlace(TracksGame.Templates.slice());
    const pool = [
      ...all.filter((t) => !usedTargetIds?.[t.id]),
      ...all.filter((t) => usedTargetIds?.[t.id])
    ];

    let activeTargets = [];
    const cards = [];
    let fakeCount = 4;

    if (level === 1) {
      activeTargets = [pool[0]];
      for (let i = 0; i < 3; i++) cards.push(generateValidTrack(activeTargets[0], 1));
    } else if (level === 2) {
      const targetCount = roundNumber <= 2 ? 2 : 3;
      const validTotal = targetCount === 2 ? 4 : 5;
      activeTargets = pool.slice(0, targetCount);
      for (let i = 0; i < validTotal; i++) cards.push(generateValidTrack(activeTargets[i % targetCount], 2));
      fakeCount = 2;
    } else {
      activeTargets = [pool[0]];
      for (let i = 0; i < 2; i++) cards.push(generateValidTrack(activeTargets[0], 3));
    }

    const fakeOffset = randInt(0, 1);
    for (let f = 0; f < fakeCount; f++) {
      const fakeType = (f + fakeOffset) % 2 === 0 ? 'other_template' : 'cluster';
      cards.push(generateFakeTrack(activeTargets, level, fakeType));
    }

    shuffleInPlace(cards);
    cards.forEach((card, i) => {
      card.uid = `card_L${level}_R${roundNumber}_${i}_${randInt(100, 999)}`;
    });

    return { level, roundNumber, activeTargets, cards };
  }

  TracksGame.Generator = {
    LEVEL_NOISE_CONFIG,
    rotateMatrix90: Matrix.rotateMatrix90,
    rotateMatrix: Matrix.rotateMatrix,
    jaccardBinary: Matrix.jaccardBinary,
    maxRotatedJaccard: Matrix.maxRotatedJaccard,
    extractProjections,
    distortBinaryMatrix,
    generateClusterBaseMatrix,
    generateValidTrack,
    generateFakeTrack,
    generateRound
  };
})(typeof window !== 'undefined' ? window : globalThis);
