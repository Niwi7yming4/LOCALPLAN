/* LOCALPLAN — drag-to-extrude facility height in 2.5D / 3D.
 * Height (h) stretches the object upward from its fixed baseY.
 * The legacy 3D vertical tool still moves baseY without changing h.
 */
(function () {
  'use strict';
  const ns = 'http://www.w3.org/2000/svg';
  const minHeight = 0.1, maxHeight = 10;
  const $scene = document.getElementById('scene');
  let active = null;
  const clip = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const round = n => Number(n.toFixed(2));
  const editable = u => u && !u.locked && !(typeof SIM !== 'undefined' && SIM.active) &&
    u.model !== 'standing_person';
  function currentUnit() { return s.units.find(u => u.id === selected); }
  function projectTop(u, addition) {
    const y = (u.baseY || 0) + u.h + addition;
    return view === 'iso' ? projectIso(u.x, u.z, y) : glProject(u.x, y, u.z);
  }
  function risePerMeter(u) {
    const a = projectTop(u, 0), b = projectTop(u, 1);
    return a && b && Number.isFinite(a[1] - b[1]) ? Math.max(4, a[1] - b[1]) : 24;
  }
  function heightFromDrag(startHeight, changeY, perMeter, fine) {
    const step = fine || !snap ? 0.01 : 0.05;
    return round(clip(Math.round((startHeight + changeY / perMeter) / step) * step, minHeight, maxHeight));
  }
  function overlay() {
    if (!['iso', '3d'].includes(view) || (view === '3d' && cam.mode === 'follow')) return;
    if (typeof editAxis !== 'undefined' && view === '3d' && editAxis !== 'vertical') {
      $scene.querySelectorAll('[data-gizmo="vertical"]').forEach(el => el.remove());
    }
    if (typeof editAxis !== 'undefined' && view === '3d' && editAxis === 'vertical') return;
    const u = currentUnit();
    if (!editable(u)) return;
    if (typeof architectureVisible === 'function' && !architectureVisible(u)) return;
    const p = projectTop(u, 0);
    if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return;
    const screenScale = Math.max(0.1, cadScale());
    const k = 1 / screenScale, w = 96 * k, h = 38 * k;
    const vb = $scene.viewBox.baseVal;
    const bx = clip(p[0] + 18 * k, vb.x + 6 * k, vb.x + vb.width - w - 6 * k);
    const by = clip(p[1] - 48 * k, vb.y + 6 * k, vb.y + vb.height - h - 6 * k);
    const accent = '#177b91', label = '高 ' + round(u.h).toFixed(2) + ' m';
    const html = '<g data-extrude="' + esc(u.id) + '" role="slider" tabindex="0" ' +
      'aria-label="向上或向下拖曳以拉伸設備高度" aria-valuemin="0.1" aria-valuemax="10" ' +
      'aria-valuenow="' + round(u.h) + '" aria-valuetext="' + round(u.h) + ' 公尺" ' +
      'style="cursor:ns-resize;touch-action:none;user-select:none">' +
      '<path d="M' + p[0] + ' ' + p[1] + 'L' + (bx + 8*k) + ' ' + (by + h/2) +
      '" fill="none" stroke="' + accent + '" stroke-width="' + (1.8*k) + '" stroke-dasharray="' +
      (4*k) + ' ' + (3*k) + '" pointer-events="none"/>' +
      '<rect x="' + bx + '" y="' + by + '" width="' + w + '" height="' + h +
      '" rx="' + (7*k) + '" fill="' + accent + '" stroke="#fff" stroke-width="' + (1.3*k) + '"/>' +
      '<path d="M' + (bx+15*k) + ' ' + (by+13*k) + 'v' + (12*k) +
      'm' + (-4*k) + ' ' + (-8*k) + 'l' + (4*k) + ' ' + (-4*k) + 'l' + (4*k) + ' ' + (4*k) +
      '" fill="none" stroke="white" stroke-width="' + (2*k) + '" stroke-linecap="round" stroke-linejoin="round" pointer-events="none"/>' +
      '<text x="' + (bx+32*k) + '" y="' + (by+24*k) + '" font-size="' + (13*k) +
      '" font-weight="700" fill="white" pointer-events="none">' + label + '</text></g>';
    $scene.insertAdjacentHTML('beforeend', html);
  }
  const previousRenderScene = renderScene;
  renderScene = function () {
    previousRenderScene();
    overlay();
  };
  function finish(cancelled) {
    const a = active;
    if (!a) return;
    active = null;
    const u = s.units.find(x => x.id === a.unit);
    if (cancelled && a.changed && u) {
      u.h = a.initialHeight;
      if (history.length === a.undoAt + 1) history.pop();
    }
    try {
      if ($scene.hasPointerCapture(a.pointerId)) $scene.releasePointerCapture(a.pointerId);
    } catch (_) { /* The pointer may have left the document. */ }
    $scene.style.cursor = '';
    render();
    if (!cancelled && a.changed && u) toast('高度調為 ' + round(u.h).toFixed(2) + ' m');
  }
  window.addEventListener('pointerdown', e => {
    if (active) {
      if (e.target?.closest?.('#scene')) { e.preventDefault(); e.stopImmediatePropagation(); }
      return;
    }
    const handle = e.target?.closest?.('[data-extrude]');
    if (!handle || e.button !== 0 || !['iso','3d'].includes(view)) return;
    const u = s.units.find(x => x.id === handle.dataset.extrude);
    if (!editable(u)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const p = cadPoint(e);
    active = {
      pointerId: e.pointerId, unit: u.id, fromY: p.y, initialHeight: u.h,
      perMeter: risePerMeter(u), undoAt: history.length, changed: false
    };
    try { $scene.setPointerCapture(e.pointerId); } catch (_) { /* Pointer capture may not be supported. */ }
    $scene.style.cursor = 'ns-resize';
  }, true);
  window.addEventListener('pointermove', e => {
    const a = active;
    if (!a || e.pointerId !== a.pointerId) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const u = s.units.find(x => x.id === a.unit);
    if (!editable(u)) return finish(true);
    const p = cadPoint(e);
    const h = heightFromDrag(a.initialHeight, a.fromY - p.y, a.perMeter, e.shiftKey);
    if (Math.abs(h - u.h) < 0.001) return;
    if (!a.changed) { saveUndo(); a.changed = true; }
    u.h = h;
    const input = document.getElementById('h');
    if (input) input.value = String(h);
    renderScene();
  }, true);
  window.addEventListener('pointerup', e => {
    if (!active || e.pointerId !== active.pointerId) return;
    e.preventDefault(); e.stopImmediatePropagation();
    finish(false);
  }, true);
  window.addEventListener('pointercancel', e => {
    if (!active || e.pointerId !== active.pointerId) return;
    e.preventDefault(); e.stopImmediatePropagation();
    finish(true);
  }, true);
  document.addEventListener('keydown', e => {
    if (active && e.key === 'Escape') {
      e.preventDefault(); e.stopImmediatePropagation(); finish(true); return;
    }
    const target = e.target?.closest?.('[data-extrude]');
    if (!target || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    const u = s.units.find(x => x.id === target.dataset.extrude);
    if (!editable(u)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const step = e.shiftKey || !snap ? 0.01 : 0.05;
    const h = round(clip(u.h + (e.key === 'ArrowUp' ? step : -step), minHeight, maxHeight));
    if (Math.abs(h - u.h) < 0.001) return;
    saveUndo(); u.h = h; render();
    $scene.querySelector('[data-extrude]')?.focus();
  }, true);
  window.LOCALPLAN_EXTRUDE = { heightFromDrag, isDragging: () => !!active };
})();
