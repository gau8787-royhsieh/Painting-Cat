/**
 * 跨桌機滑鼠與手機觸控的自由拖曳排序引擎（Pointer Events）
 * 支援：
 * 1. 垂直清單（支出分類卡、收入分類卡、支付方式、彈窗內細項列）
 * 2. 自動換行標籤列（分類卡片內的細項 Chips）
 * 3. 即時視覺換位預覽、半透明虛線佔位框、浮動跟隨卡片與邊緣自動捲動
 */

/**
 * 綁定可拖曳排序容器
 * @param {HTMLElement} container - 包含多個可拖曳子項的容器元素
 * @param {Object} options
 * @param {string} options.itemSelector - 可拖曳子項的 CSS 選擇器（必須是 container 的直接子元素）
 * @param {string} [options.handleSelector] - 觸發拖曳的把手選擇器；未指定則整個子項皆可拖動
 * @param {'vertical'|'grid'} [options.layout='vertical'] - 排列方式（垂直清單或自動換行格狀）
 * @param {(fromIndex: number, toIndex: number) => void} options.onReorder - 拖曳放開後回報新舊索引
 */
const containerCleanups = new WeakMap();

export function enableSortable(
  container,
  { itemSelector, handleSelector = null, layout = 'vertical', onReorder }
) {
  if (!container) return;

  // 若同一容器重繪時再次綁定，先移除舊監聽器避免記憶體洩漏與重複觸發
  const prevCleanup = containerCleanups.get(container);
  if (typeof prevCleanup === 'function') {
    prevCleanup();
  }

  const getItems = () =>
    Array.from(container.children).filter((el) => el.matches(itemSelector));

  const onPointerDown = (e) => {
    // 僅接受主按鍵或單指觸控
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    // 避開刪除按鈕、輸入框或標記 data-no-drag 的互動元素
    if (e.target.closest('button, input, textarea, select, [data-no-drag]')) {
      // 若點擊目標正好是明確指定的拖曳把手按鈕，仍允許拖曳
      if (!handleSelector || !e.target.closest(handleSelector)) {
        return;
      }
    }

    const handle = handleSelector ? e.target.closest(handleSelector) : e.target;
    if (!handle || !container.contains(handle)) return;

    const item = handle.closest(itemSelector);
    if (!item || item.parentElement !== container) return;

    const items = getItems();
    const startIndex = items.indexOf(item);
    if (startIndex === -1 || items.length < 2) return;

    const pointerId = e.pointerId;
    const startX = e.clientX;
    const startY = e.clientY;
    const rect = item.getBoundingClientRect();
    const offsetX = startX - rect.left;
    const offsetY = startY - rect.top;

    let dragging = false;
    let ghost = null;
    let currentIndex = startIndex;

    const startDrag = () => {
      dragging = true;
      document.body.classList.add('is-dragging-sortable');

      // 建立浮動跟隨的視覺預覽複本
      ghost = item.cloneNode(true);
      ghost.classList.add('dnd-ghost');
      ghost.style.width = `${rect.width}px`;
      ghost.style.height = `${rect.height}px`;
      ghost.style.left = `${rect.left}px`;
      ghost.style.top = `${rect.top}px`;
      document.body.appendChild(ghost);

      item.classList.add('dnd-placeholder');
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(15);
        } catch (_) {
          // 忽略不支援震動的瀏覽器
        }
      }
    };

    const moveGhost = (clientX, clientY) => {
      if (!ghost) return;
      ghost.style.left = `${clientX - offsetX}px`;
      ghost.style.top = `${clientY - offsetY}px`;
    };

    const findTargetAndSwap = (clientX, clientY) => {
      const currentItems = getItems();
      const draggedIdx = currentItems.indexOf(item);
      if (draggedIdx === -1) return;

      if (layout === 'vertical') {
        for (let i = 0; i < currentItems.length; i++) {
          const sibling = currentItems[i];
          if (sibling === item) continue;
          const r = sibling.getBoundingClientRect();
          const midY = r.top + r.height / 2;
          if (draggedIdx < i && clientY > midY) {
            container.insertBefore(item, sibling.nextSibling);
            currentIndex = i;
            return;
          }
          if (draggedIdx > i && clientY < midY) {
            container.insertBefore(item, sibling);
            currentIndex = i;
            return;
          }
        }
      } else {
        // 格狀／自動換行標籤列：以游標落點矩形或最近中心點判斷換位
        let targetSibling = null;
        let insertAfter = false;

        for (let i = 0; i < currentItems.length; i++) {
          const sibling = currentItems[i];
          if (sibling === item) continue;
          const r = sibling.getBoundingClientRect();
          const withinY = clientY >= r.top - 8 && clientY <= r.bottom + 8;
          const withinX = clientX >= r.left - 8 && clientX <= r.right + 8;
          if (withinY && withinX) {
            targetSibling = sibling;
            insertAfter = clientX > r.left + r.width / 2;
            break;
          }
        }

        if (targetSibling) {
          const targetIdx = currentItems.indexOf(targetSibling);
          if (insertAfter) {
            container.insertBefore(item, targetSibling.nextSibling);
          } else {
            container.insertBefore(item, targetSibling);
          }
          currentIndex = getItems().indexOf(item);
          if (currentIndex === -1) currentIndex = targetIdx;
        }
      }
    };

    const autoScroll = (clientY) => {
      const margin = 64;
      const speed = 10;
      if (clientY < margin) {
        window.scrollBy(0, -speed);
      } else if (clientY > window.innerHeight - margin) {
        window.scrollBy(0, speed);
      }
    };

    const onPointerMove = (moveEvent) => {
      if (moveEvent.pointerId !== pointerId) return;
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;

      if (!dragging) {
        if (Math.hypot(dx, dy) < 5) return;
        startDrag();
      }

      moveEvent.preventDefault();
      moveGhost(moveEvent.clientX, moveEvent.clientY);
      findTargetAndSwap(moveEvent.clientX, moveEvent.clientY);
      autoScroll(moveEvent.clientY);
    };

    const finishDrag = (endEvent) => {
      if (endEvent && endEvent.pointerId !== undefined && endEvent.pointerId !== pointerId) {
        return;
      }
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);

      if (!dragging) return;

      document.body.classList.remove('is-dragging-sortable');
      item.classList.remove('dnd-placeholder');
      if (ghost) {
        ghost.remove();
        ghost = null;
      }

      const finalIndex = getItems().indexOf(item);
      if (finalIndex !== -1 && finalIndex !== startIndex && typeof onReorder === 'function') {
        onReorder(startIndex, finalIndex);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
  };

  container.addEventListener('pointerdown', onPointerDown);
  containerCleanups.set(container, () => {
    container.removeEventListener('pointerdown', onPointerDown);
  });
}
