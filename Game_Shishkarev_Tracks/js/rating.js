((global) => {
  'use strict';

  const { Storage, Dom } = global.TracksGame;
  const { el } = Dom;

  function renderLastResult(lastResult) {
    const section = document.getElementById('last-result-section');
    if (!lastResult) {
      section.classList.add('hidden');
      return;
    }

    section.classList.remove('hidden');
    const pill = document.getElementById('result-status-pill');
    const heading = document.getElementById('result-heading');

    if (lastResult.completedAll) {
      pill.textContent = '🏆 Все 3 уровня пройдены!';
      pill.classList.remove('is-partial');
      heading.textContent = 'Блестящая работа, мастер-следопыт!';
    } else {
      pill.textContent = '🗺️ Экспедиция завершена';
      pill.classList.add('is-partial');
      heading.textContent = 'Хорошая попытка — поляна ждёт реванша!';
    }

    const passedCount =
      typeof lastResult.levelsPassed === 'number'
        ? lastResult.levelsPassed
        : lastResult.completedAll
        ? 3
        : null;

    document.getElementById('result-player-line').textContent =
      `Игрок: ${lastResult.playerName} • ${Storage.formatDate(lastResult.date)}`;
    document.getElementById('result-score').textContent = String(lastResult.score || 0);
    document.getElementById('result-penalties').textContent = `-${lastResult.penalties || 0}`;
    document.getElementById('result-level').textContent = `${lastResult.maxLevelReached || 1} / 3`;
    document.getElementById('result-levels-passed').textContent =
      passedCount !== null ? `${passedCount} / 3` : '—';
    document.getElementById('result-rounds').textContent = `${lastResult.roundsWon || 0} / ${lastResult.roundsTotal || 12}`;
    document.getElementById('result-time').textContent = Storage.formatDuration(lastResult.totalTimeSec || 0);
  }

  function renderLeaderboard(lastResult) {
    const board = Storage.getLeaderboard();
    const tbody = document.getElementById('leaderboard-body');
    const table = document.getElementById('leaderboard-table');
    const emptyBox = document.getElementById('empty-leaderboard');
    const exportBtn = document.getElementById('export-json-btn');
    const clearBtn = document.getElementById('clear-history-btn');

    document.getElementById('leaderboard-count-text').textContent = `Сохранено записей: ${board.length}`;
    tbody.innerHTML = '';

    const isEmpty = board.length === 0;
    table.classList.toggle('hidden', isEmpty);
    emptyBox.classList.toggle('hidden', !isEmpty);
    exportBtn.disabled = isEmpty;
    clearBtn.disabled = isEmpty;
    if (isEmpty) return;

    const medals = ['🥇 1', '🥈 2', '🥉 3'];
    board.forEach((rec, i) => {
      const rankLabel = medals[i] || String(i + 1);
      const levelLabel = `Ур. ${rec.maxLevelReached || 1}/3${rec.completedAll ? ' ✓' : ''}`;
      const passedCount =
        typeof rec.levelsPassed === 'number'
          ? rec.levelsPassed
          : rec.completedAll
          ? 3
          : null;
      const passedLabel = passedCount !== null ? `${passedCount}/3` : '—';
      const cells = [
        el('td', 'rank-medal', rankLabel),
        el('td', '', rec.playerName || '—'),
        el('td', '', levelLabel),
        el('td', '', passedLabel),
        el('td', '', `${rec.roundsWon || 0}/${rec.roundsTotal || 12}`),
        el('td', '', String(rec.score || 0)),
        el('td', rec.penalties ? 'stat-penalty' : '', rec.penalties ? `-${rec.penalties}` : '0'),
        el('td', '', Storage.formatDuration(rec.totalTimeSec || 0)),
        el('td', '', Storage.formatDate(rec.date))
      ];
      const tr = el('tr', lastResult?.id === rec.id ? 'is-current-record' : '', cells);
      tbody.appendChild(tr);
    });
  }

  function initRating() {
    const activePlayer = Storage.getActivePlayer();
    const lastResult = Storage.getLastResult();
    const replayName = activePlayer?.name || lastResult?.playerName || '';

    const playAgainBtn = document.getElementById('play-again-btn');
    playAgainBtn.textContent = replayName ? `🔄 Играть снова (${replayName})` : '🔄 Начать новую игру';
    playAgainBtn.addEventListener('click', () => {
      if (replayName) {
        Storage.setActivePlayer(replayName);
        global.location.href = Storage.buildGameUrl(replayName);
      } else {
        global.location.href = 'index.html';
      }
    });

    const changePlayerBtn = document.getElementById('change-player-btn');
    if (changePlayerBtn && replayName) {
      changePlayerBtn.setAttribute('href', Storage.buildLandingUrl(replayName));
    }

    document.getElementById('export-json-btn').addEventListener('click', () => Storage.exportLeaderboardJson());

    document.getElementById('clear-history-btn').addEventListener('click', () => {
      if (!global.confirm('Очистить всю таблицу рекордов и итог последней игры?')) return;
      Storage.clearHistory();
      renderLastResult(null);
      renderLeaderboard(null);
    });

    renderLastResult(lastResult);
    renderLeaderboard(lastResult);
  }

  document.addEventListener('DOMContentLoaded', initRating);
})(window);
