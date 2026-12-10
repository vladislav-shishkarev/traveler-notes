((global) => {
  'use strict';

  const { Templates, Renderer, Storage, Dom } = global.TracksGame;
  const { el } = Dom;

  function initLanding() {
    const form = document.getElementById('player-form');
    const nameInput = document.getElementById('player-name-input');
    const nameError = document.getElementById('name-error');
    const recentWrap = document.getElementById('recent-players-wrap');
    const recentList = document.getElementById('recent-players-list');
    const previewCard = document.getElementById('landing-preview-card');
    const previewSvg = document.getElementById('landing-preview-svg');
    const previewName = document.getElementById('landing-preview-name');

    const active = Storage.getActivePlayer();
    if (active?.name) nameInput.value = active.name;

    const clearValidation = () => {
      nameInput.classList.remove('input-invalid');
      nameError.textContent = '';
    };

    const recentNames = Storage.getRecentPlayerNames(8);
    if (recentNames.length > 0) {
      recentWrap.classList.remove('hidden');
      recentList.innerHTML = '';
      for (const playerName of recentNames) {
        const chip = el('button', 'player-chip', playerName);
        chip.type = 'button';
        chip.addEventListener('click', () => {
          nameInput.value = playerName;
          clearValidation();
          nameInput.focus();
        });
        recentList.appendChild(chip);
      }
    }

    nameInput.addEventListener('input', clearValidation);

    const launchGame = (startLevel = 1) => {
      const raw = nameInput.value.trim();
      if (raw.length < 2 || raw.length > 20) {
        nameError.textContent =
          raw.length < 2
            ? 'Введите имя длиной от 2 до 20 символов.'
            : 'Имя не должно превышать 20 символов.';
        nameInput.classList.add('input-invalid');
        nameInput.focus();
        return;
      }
      Storage.setActivePlayer(raw);
      global.location.href = Storage.buildGameUrl(raw, startLevel);
    };

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      launchGame(1);
    });

    document.querySelectorAll('[data-start-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        launchGame(Number(btn.dataset.startLevel) || 1);
      });
    });

    // Анимированное превью эталонов 10×10
    let previewIdx = 0;
    const renderPreview = (idx) => {
      const tpl = Templates[idx % Templates.length];
      previewSvg.innerHTML = '';
      previewSvg.appendChild(Renderer.createTemplateSvg(tpl));
      previewName.textContent = `${tpl.icon} ${tpl.name}`;
      previewSvg.style.transform = 'rotate(0deg)';
    };

    renderPreview(previewIdx);
    const nextPreview = () => {
      previewIdx = (previewIdx + 1) % Templates.length;
      renderPreview(previewIdx);
    };

    let previewTimer = setInterval(nextPreview, 2400);
    if (previewCard) {
      previewCard.style.cursor = 'pointer';
      previewCard.title = 'Нажмите, чтобы переключить след';
      previewCard.addEventListener('click', () => {
        clearInterval(previewTimer);
        nextPreview();
        previewTimer = setInterval(nextPreview, 2400);
      });
    }
  }

  document.addEventListener('DOMContentLoaded', initLanding);
})(window);
