// Pointer + keyboard input, translated into logical 1600x900 coordinates.
// main.js supplies the handlers; this module only listens.
export function createInput(canvas, view, G, handlers) {
  function toLogical(ev) {
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const px = (ev.clientX - rect.left) * ratio;
    const py = (ev.clientY - rect.top) * ratio;
    return {
      x: (px - view.x) / view.scale,
      y: (py - view.y) / view.scale,
    };
  }
  canvas.addEventListener('pointermove', ev => {
    const p = toLogical(ev);
    G.mouse.x = p.x; G.mouse.y = p.y;
  });
  canvas.addEventListener('pointerdown', ev => {
    const p = toLogical(ev);
    G.mouse.x = p.x; G.mouse.y = p.y;
    handlers.click(p.x, p.y);
  });
  window.addEventListener('keydown', ev => {
    if (ev.repeat) return;
    const k = ev.key.toLowerCase();
    if (k === ' ' || k === 'e' || k === 'm' || (k >= '1' && k <= '9') || k === 'enter' || k === 'r' || k === 'escape') {
      ev.preventDefault();
      handlers.key(k);
    }
  });
}
