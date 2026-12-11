((global) => {
  'use strict';

  const TracksGame = (global.TracksGame = global.TracksGame || {});

  let audioCtx = null;

  /**
   * Ленивое создание AudioContext по первому действию пользователя
   * (требование политики автовоспроизведения браузеров).
   */
  function getContext() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    }

    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
    } catch (_) {
      audioCtx = null;
    }
    return audioCtx;
  }

  /**
   * Базовый синтез одного короткого тона с плавной огибающей (без щелчков).
   */
  function playTone({
    freqStart,
    freqEnd = freqStart,
    duration = 0.14,
    type = 'sine',
    volume = 0.14,
    delay = 0
  }) {
    const ctx = getContext();
    if (!ctx) return;

    try {
      const startTime = ctx.currentTime + delay;
      const endTime = startTime + duration;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, startTime);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), endTime);
      }

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(volume, startTime + Math.min(0.012, duration * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(endTime + 0.02);
    } catch (_) {
      // Игнорируем сбои аудио, чтобы не мешать игровому процессу
    }
  }

  // Приятный восходящий «динь» за верный след
  function playCorrect() {
    playTone({ freqStart: 523.25, duration: 0.11, type: 'sine', volume: 0.10, delay: 0 });
    playTone({ freqStart: 783.99, duration: 0.16, type: 'sine', volume: 0.07, delay: 0.07 });
  }

  // Мягкий глухой «бум» при ошибке или истечении времени
  function playWrong() {
    playTone({ freqStart: 210, freqEnd: 115, duration: 0.22, type: 'triangle', volume: 0.16 });
  }

  // Короткое предупреждение (неверный угол на Уровне 3)
  function playWarning() {
    playTone({ freqStart: 340, freqEnd: 260, duration: 0.14, type: 'triangle', volume: 0.12 });
  }

  // Тихий щелчок при повороте карточки на 90° 
  function playRotate() {
    playTone({ freqStart: 440, freqEnd: 540, duration: 0.045, type: 'sine', volume: 0.07 });
  }

  // Короткое победное арпеджио при прохождении раунда 
  function playRoundWin() {
    playTone({ freqStart: 523.25, duration: 0.12, type: 'sine', volume: 0.08, delay: 0 });
    playTone({ freqStart: 659.25, duration: 0.12, type: 'sine', volume: 0.08, delay: 0.08 });
    playTone({ freqStart: 783.99, duration: 0.22, type: 'sine', volume: 0.09, delay: 0.16 });
  }

  // Мягкий сигнал при активации Лупы
  function playLoupe() {
    playTone({ freqStart: 440, freqEnd: 660, duration: 0.18, type: 'sine', volume: 0.11 });
  }

  TracksGame.Sound = {
    playCorrect,
    playWrong,
    playWarning,
    playRotate,
    playRoundWin,
    playLoupe
  };
})(typeof window !== 'undefined' ? window : globalThis);
