((global) => {
  'use strict';

  const TracksGame = (global.TracksGame = global.TracksGame || {});
  const SVG_NS = 'http://www.w3.org/2000/svg';

  /**
   * Компактное создание HTML-элемента:
   * - content строкой/числом задаёт textContent;
   * - content массивом добавляет дочерние узлы.
   */
  function el(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (Array.isArray(content)) {
      for (const child of content) {
        if (child !== null && child !== undefined && child !== false) {
          node.append(child);
        }
      }
    } else if (content !== undefined && content !== null) {
      node.textContent = String(content);
    }
    return node;
  }

  /** Создание SVG-элемента с набором атрибутов */
  function svgEl(tag, attrs) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [key, val] of Object.entries(attrs)) {
        node.setAttribute(key, String(val));
      }
    }
    return node;
  }

  /** Перезапуск кратковременного CSS-класса анимации (тряска, вспышка слота) */
  function flashClass(node, className, durationMs = 420, extraClear = []) {
    if (!node) return;
    node.classList.remove(className, ...extraClear);
    void node.offsetWidth;
    node.classList.add(className);
    setTimeout(() => node.classList.remove(className), durationMs);
  }

  /** Всплывающий индикатор очков (+100 / -50) внутри контейнера или поверх экрана */
  function spawnFloatText(container, x, y, text, variant = 'positive', fixed = false) {
    const target = fixed ? document.body : container;
    if (!target) return;
    const badge = el('div', `floating-score ${variant}`, text);
    if (fixed) badge.style.position = 'fixed';
    badge.style.left = `${Math.round(x)}px`;
    badge.style.top = `${Math.round(y)}px`;
    target.appendChild(badge);
    setTimeout(() => badge.remove(), 940);
  }

  TracksGame.Dom = { el, svgEl, flashClass, spawnFloatText };
})(typeof window !== 'undefined' ? window : globalThis);
