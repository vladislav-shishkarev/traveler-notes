((global) => {
  'use strict';

  const TracksGame = (global.TracksGame = global.TracksGame || {});

  const KEYS = {
    ACTIVE_PLAYER: 'tracks_active_player',
    LAST_RESULT: 'tracks_last_result',
    LEADERBOARD: 'tracks_leaderboard'
  };

  const MAX_LEADERBOARD_ENTRIES = 50;
  const memoryFallback = {};

  function safeReadJson(key, fallback) {
    try {
      const raw = global.localStorage.getItem(key);
      if (raw) return JSON.parse(raw);
    } catch (_) {
      // Резервное чтение из памяти, если localStorage недоступен
    }
    return Object.prototype.hasOwnProperty.call(memoryFallback, key) ? memoryFallback[key] : fallback;
  }

  function safeWriteJson(key, value) {
    memoryFallback[key] = value;
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) {
      return false;
    }
  }

  function safeRemove(key) {
    delete memoryFallback[key];
    try {
      global.localStorage.removeItem(key);
    } catch (_) {}
  }

  function setActivePlayer(name) {
    const cleanName = String(name || '').trim().slice(0, 20);
    if (!cleanName) return null;
    const payload = { name: cleanName, startedAt: new Date().toISOString() };
    safeWriteJson(KEYS.ACTIVE_PLAYER, payload);
    return payload;
  }

  function getActivePlayer() {
    const data = safeReadJson(KEYS.ACTIVE_PLAYER, null);
    return data && typeof data.name === 'string' && data.name.trim() ? data : null;
  }

  function sortLeaderboard(list) {
    return list.slice().sort((a, b) =>
      (b.score || 0) - (a.score || 0) ||
      (a.totalTimeSec || 0) - (b.totalTimeSec || 0) ||
      (a.penalties || 0) - (b.penalties || 0)
    );
  }

  function getLeaderboard() {
    const list = safeReadJson(KEYS.LEADERBOARD, []);
    return Array.isArray(list) ? sortLeaderboard(list) : [];
  }

  function normalizeRecord(data) {
    const rawPassed = Number(data.levelsPassed);
    const levelsPassed = Number.isFinite(rawPassed)
      ? Math.min(3, Math.max(0, Math.round(rawPassed)))
      : data.completedAll
      ? 3
      : null;

    return {
      id: data.id || String(Date.now()),
      playerName: String(data.playerName || 'Следопыт').trim().slice(0, 20),
      score: Math.max(0, Math.round(data.score || 0)),
      penalties: Math.max(0, Math.round(data.penalties || 0)),
      maxLevelReached: Math.min(3, Math.max(1, data.maxLevelReached || 1)),
      levelsPassed,
      completedAll: Boolean(data.completedAll),
      roundsWon: Math.max(0, Math.round(data.roundsWon || 0)),
      roundsTotal: Math.max(1, Math.round(data.roundsTotal || 12)),
      totalTimeSec: Math.max(1, Math.round(data.totalTimeSec || 1)),
      date: data.date || new Date().toISOString()
    };
  }

  function saveGameResult(resultData) {
    const record = normalizeRecord(resultData);
    safeWriteJson(KEYS.LAST_RESULT, record);

    const board = getLeaderboard();
    if (!board.some((item) => item && item.id === record.id)) {
      board.push(record);
    }
    safeWriteJson(KEYS.LEADERBOARD, sortLeaderboard(board).slice(0, MAX_LEADERBOARD_ENTRIES));
    return record;
  }

  const getLastResult = () => safeReadJson(KEYS.LAST_RESULT, null);

  function getRecentPlayerNames(limit = 8) {
    const seen = new Set();
    const names = [];
    const addName = (raw) => {
      const nm = String(raw || '').trim();
      const key = nm.toLowerCase();
      if (nm && !seen.has(key) && names.length < limit) {
        seen.add(key);
        names.push(nm);
      }
    };

    const active = getActivePlayer();
    if (active) addName(active.name);

    const board = safeReadJson(KEYS.LEADERBOARD, []);
    if (Array.isArray(board)) {
      board
        .slice()
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
        .forEach((rec) => addName(rec?.playerName));
    }
    return names;
  }

  function clearHistory() {
    safeRemove(KEYS.LEADERBOARD);
    safeRemove(KEYS.LAST_RESULT);
    return true;
  }

  // Построение ссылок и синхронизация URL (в том числе для Firefox при запуске по file://)
  function normalizeLevel(val) {
    const n = Number(val);
    return Number.isInteger(n) && n >= 1 && n <= 3 ? n : 1;
  }

  const buildPageUrl = (page, playerName) => {
    const clean = String(playerName || '').trim().slice(0, 20);
    return clean ? `${page}?player=${encodeURIComponent(clean)}` : page;
  };

  function buildGameUrl(name, level) {
    const params = new URLSearchParams();
    const clean = String(name || '').trim().slice(0, 20);
    if (clean) params.set('player', clean);
    const lvl = Number(level);
    if (Number.isInteger(lvl) && lvl >= 1 && lvl <= 3) params.set('level', String(lvl));
    const qs = params.toString();
    return qs ? `game.html?${qs}` : 'game.html';
  }

  const buildLandingUrl = (name) => buildPageUrl('index.html', name);

  function getRequestedLevel() {
    if (!global.location) return 1;
    try {
      const params = new URLSearchParams(global.location.search || '');
      return normalizeLevel(params.get('level'));
    } catch (_) {
      return 1;
    }
  }

  function buildRatingUrl(record) {
    if (!record) return 'rating.html';
    try {
      return `rating.html#r=${encodeURIComponent(JSON.stringify(record))}`;
    } catch (_) {
      return 'rating.html';
    }
  }

  function hydrateFromUrl() {
    if (!global.location) return;
    try {
      const params = new URLSearchParams(global.location.search || '');
      const player = params.get('player');
      if (player && player.trim().length >= 2) setActivePlayer(player);

      const hash = global.location.hash || '';
      if (hash.startsWith('#r=')) {
        const parsed = JSON.parse(decodeURIComponent(hash.slice(3)));
        if (parsed && typeof parsed === 'object' && parsed.playerName) {
          const saved = saveGameResult(parsed);
          setActivePlayer(saved.playerName);
          global.history?.replaceState?.(null, '', (global.location.pathname || 'rating.html') + (global.location.search || ''));
        }
      }
    } catch (_) {}
  }

  function exportLeaderboardJson() {
    const leaderboard = getLeaderboard();
    const payload = {
      app: 'Game_Shishkarev_Tracks',
      exportedAt: new Date().toISOString(),
      totalRecords: leaderboard.length,
      leaderboard
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'tracks_rating.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function formatDuration(totalSec, useCeil = false) {
    const roundFn = useCeil ? Math.ceil : Math.round;
    const sec = Math.max(0, roundFn(totalSec || 0));
    const mins = String(Math.floor(sec / 60)).padStart(2, '0');
    const rem = String(sec % 60).padStart(2, '0');
    return `${mins}:${rem}`;
  }

  function formatDate(isoString) {
    if (!isoString) return '—';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '—';
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  hydrateFromUrl();

  TracksGame.Storage = {
    KEYS,
    setActivePlayer,
    getActivePlayer,
    getLeaderboard,
    saveGameResult,
    getLastResult,
    getRecentPlayerNames,
    clearHistory,
    buildGameUrl,
    buildRatingUrl,
    buildLandingUrl,
    getRequestedLevel,
    hydrateFromUrl,
    exportLeaderboardJson,
    formatDuration,
    formatDate
  };
})(typeof window !== 'undefined' ? window : globalThis);
