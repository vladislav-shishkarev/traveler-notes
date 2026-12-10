((global) => {
  'use strict';

  const TracksGame = (global.TracksGame = global.TracksGame || {});
  const GRID_SIZE = 10;

  /** Поворот матрицы N×N на 90° по часовой стрелке */
  function rotateMatrix90(matrix) {
    const n = matrix.length;
    const rotated = Array.from({ length: n }, () => new Array(n));
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        rotated[c][n - 1 - r] = matrix[r][c];
      }
    }
    return rotated;
  }

  /** Поворот матрицы на 0°, 90°, 180° или 270° по часовой стрелке */
  function rotateMatrix(matrix, deg) {
    const steps = (((deg / 90) % 4) + 4) % 4;
    let cur = matrix;
    for (let i = 0; i < steps; i++) cur = rotateMatrix90(cur);
    return cur;
  }

  /** Коэффициент Жаккара (IoU) для двух бинарных матриц 10×10 */
  function jaccardBinary(matA, matB) {
    let inter = 0;
    let union = 0;
    for (let r = 0; r < GRID_SIZE; r++) {
      const rowA = matA[r];
      const rowB = matB[r];
      for (let c = 0; c < GRID_SIZE; c++) {
        const a = rowA[c] ? 1 : 0;
        const b = rowB[c] ? 1 : 0;
        if (a && b) {
          inter++;
          union++;
        } else if (a || b) {
          union++;
        }
      }
    }
    return union === 0 ? 0 : inter / union;
  }

  /** Максимальное сходство по Жаккару с учётом всех 4 поворотов (0/90/180/270°) */
  function maxRotatedJaccard(matA, templateOrMat) {
    const rotations = templateOrMat?.rotations || [
      templateOrMat,
      rotateMatrix(templateOrMat, 90),
      rotateMatrix(templateOrMat, 180),
      rotateMatrix(templateOrMat, 270)
    ];
    let best = 0;
    for (let i = 0; i < 4; i++) {
      const score = jaccardBinary(matA, rotations[i]);
      if (score > best) best = score;
    }
    return best;
  }

  function parseGrid(gridStrings) {
    let pixelCount = 0;
    const matrix = gridStrings.map((line) =>
      Array.from({ length: GRID_SIZE }, (_, c) => {
        const val = line[c] === '#' ? 1 : 0;
        pixelCount += val;
        return val;
      })
    );
    return { matrix, pixelCount };
  }

  /**
   * 12 вручную нарисованных асимметричных эталонов следов 10×10:
   * - плотность 18..36 чёрных клеток;
   * - асимметрия при поворотах 90/180/270°: J <= 0.55;
   * - попарная различимость эталонов при любых поворотах: J <= 0.48.
   */
  const RAW_TEMPLATES = [
    {
      id: 'wolf_paw', name: 'Волчья лапа', shortName: 'Волк', icon: '🐾',
      grid: [
        '..##......',
        '..##..##..',
        '......##..',
        '.##.......',
        '.#..###..#',
        '...#####.#',
        '..######..',
        '..#####...',
        '...##.##..',
        '..........'
      ]
    },
    {
      id: 'alien_track', name: 'След пришельца', shortName: 'Пришелец', icon: '👽',
      grid: [
        '##.......#',
        '##....#.##',
        '.#...##...',
        '..#..#....',
        '..####....',
        '...###....',
        '....##....',
        '.####.....',
        '.##.......',
        '..........'
      ]
    },
    {
      id: 'robot_boot', name: 'Ботинок робота', shortName: 'Робот', icon: '🤖',
      grid: [
        '...####...',
        '..##..##..',
        '..##..###.',
        '..######..',
        '..........',
        '.###......',
        '.####.#...',
        '.####.....',
        '..........',
        '..........'
      ]
    },
    {
      id: 'bird_track', name: 'Птичий след', shortName: 'Птица', icon: '🦅',
      grid: [
        '....#.....',
        '....##....',
        '.#..#.....',
        '.##.#...#.',
        '..###..##.',
        '....###...',
        '....##....',
        '.....##...',
        '......##..',
        '......##..'
      ]
    },
    {
      id: 'rover_tread', name: 'Гусеница лунохода', shortName: 'Луноход', icon: '🛞',
      grid: [
        '.###......',
        '.#.#..###.',
        '.###..###.',
        '.#.#......',
        '.###......',
        '.#.#......',
        '.###......',
        '.#.#......',
        '.###..##..',
        '......##..'
      ]
    },
    {
      id: 'chipped_horseshoe', name: 'Надколотая подкова', shortName: 'Подкова', icon: '🧲',
      grid: [
        '..#####...',
        '.##...##..',
        '##.....###',
        '##.....###',
        '##......#.',
        '##........',
        '##........',
        '.##.......',
        '..##......',
        '..........'
      ]
    },
    {
      id: 'dino_claw', name: 'Лапа динозавра', shortName: 'Динозавр', icon: '🦖',
      grid: [
        '......##..',
        '..#...##..',
        '..##..#...',
        '...##.#..#',
        '....####.#',
        '.....####.',
        '....#####.',
        '....#####.',
        '.....###..',
        '..........'
      ]
    },
    {
      id: 'cyber_crab', name: 'Клешня кибер-краба', shortName: 'Кибер-краб', icon: '🦀',
      grid: [
        '....#####.',
        '...###..##',
        '..##.....#',
        '.........#',
        '.#......##',
        '###....##.',
        '.###......',
        '..###.....',
        '..##......',
        '.##.......'
      ]
    },
    {
      id: 'webbed_flipper', name: 'Перепончатая ласта', shortName: 'Ласта', icon: '🦆',
      grid: [
        '........#.',
        '.....#.###',
        '....##.##.',
        '..#.##.##.',
        '..######..',
        '...####...',
        '###.##....',
        '##........',
        '..........',
        '..........'
      ]
    },
    {
      id: 'spring_prosthesis', name: 'Пружинный протез', shortName: 'Протез', icon: '⚙️',
      grid: [
        '###.......',
        '###.......',
        '..###.....',
        '....###...',
        '......###.',
        '....###...',
        '..###.....',
        '....###...',
        '......####',
        '.......###'
      ]
    },
    {
      id: 'bear_track', name: 'Медвежий след', shortName: 'Медведь', icon: '🐻',
      grid: [
        '........#.',
        '......#...',
        '....#....#',
        '..#...#...',
        '..........',
        '.######...',
        '.#######..',
        '.#######..',
        '..######..',
        '..........'
      ]
    },
    {
      id: 'tentacle_suckers', name: 'Щупальце с присосками', shortName: 'Щупальце', icon: '🐙',
      grid: [
        '.#####....',
        '##...##...',
        '#..#..##..',
        '.......##.',
        '.....#..##',
        '........##',
        '.....#.##.',
        '......##..',
        '...####...',
        '...##.....'
      ]
    }
  ];

  const TEMPLATES = RAW_TEMPLATES.map((raw) => {
    const { matrix, pixelCount } = parseGrid(raw.grid);
    return {
      ...raw,
      grid: raw.grid.slice(),
      matrix,
      pixelCount,
      rotations: [0, 90, 180, 270].map((deg) => rotateMatrix(matrix, deg))
    };
  });

  const getTemplateById = (id) => TEMPLATES.find((t) => t.id === id) || null;

  /** Самопроверка эталонов на плотность, асимметрию и попарную различимость */
  function validateTemplates(silent = false) {
    const warnings = [];

    for (const tpl of TEMPLATES) {
      if (tpl.pixelCount < 18 || tpl.pixelCount > 36) {
        warnings.push(`Плотность "${tpl.id}" вне диапазона [18..36]: ${tpl.pixelCount}`);
      }
      let maxSelf = 0;
      let worstDeg = 90;
      for (let r = 1; r < 4; r++) {
        const sim = jaccardBinary(tpl.matrix, tpl.rotations[r]);
        if (sim > maxSelf) {
          maxSelf = sim;
          worstDeg = r * 90;
        }
      }
      if (maxSelf > 0.55) {
        warnings.push(`"${tpl.id}" слишком симметричен при ${worstDeg}°: J=${maxSelf.toFixed(3)}`);
      }
    }

    for (let i = 0; i < TEMPLATES.length; i++) {
      for (let j = i + 1; j < TEMPLATES.length; j++) {
        const maxPair = maxRotatedJaccard(TEMPLATES[i].matrix, TEMPLATES[j]);
        if (maxPair > 0.48) {
          warnings.push(`Пара "${TEMPLATES[i].id}" и "${TEMPLATES[j].id}" слишком похожа: J=${maxPair.toFixed(3)}`);
        }
      }
    }

    if (!silent && warnings.length > 0 && typeof console !== 'undefined') {
      warnings.forEach((w) => console.warn(`[TracksGame.validateTemplates] ${w}`));
    }
    return warnings;
  }

  TracksGame.GRID_SIZE = GRID_SIZE;
  TracksGame.Matrix = { rotateMatrix90, rotateMatrix, jaccardBinary, maxRotatedJaccard };
  TracksGame.Templates = TEMPLATES;
  TracksGame.getTemplateById = getTemplateById;
  TracksGame.validateTemplates = validateTemplates;

  validateTemplates(false);
})(typeof window !== 'undefined' ? window : globalThis);
