// Keyboard, mouse and touch input. Emits intent through callbacks so the
// game logic in main.js stays the single owner of state changes.

export function createInput(canvas, handlers) {
  const keys = new Set();
  let touchStart = null;

  const GAME_KEYS = new Set([
    'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ',
    'w', 'a', 's', 'd', 'shift',
  ]);

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (GAME_KEYS.has(key)) event.preventDefault();
    if (!event.repeat) handlers.onKey(key, event);
    keys.add(key);
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.key.toLowerCase());
  });
  window.addEventListener('blur', () => keys.clear());

  function toGameCoords(event) {
    const rect = canvas.getBoundingClientRect();
    const clientX = event.touches ? event.touches[0].clientX : event.clientX;
    const clientY = event.touches ? event.touches[0].clientY : event.clientY;
    return {
      x: (clientX - rect.left) * (canvas.width / rect.width),
      y: (clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  canvas.addEventListener('pointerdown', (event) => {
    const point = toGameCoords(event);
    touchStart = { ...point, at: performance.now() };
    handlers.onPointerDown(point);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!touchStart) return;
    const point = toGameCoords(event);
    handlers.onPointerDrag(point, touchStart);
  });
  canvas.addEventListener('pointerup', (event) => {
    const point = toGameCoords(event);
    handlers.onPointerUp(point, touchStart);
    touchStart = null;
  });
  canvas.addEventListener('touchmove', (event) => event.preventDefault(),
    { passive: false });

  return {
    axis() {
      let x = 0, y = 0;
      if (keys.has('a') || keys.has('arrowleft')) x -= 1;
      if (keys.has('d') || keys.has('arrowright')) x += 1;
      if (keys.has('w') || keys.has('arrowup')) y -= 1;
      if (keys.has('s') || keys.has('arrowdown')) y += 1;
      if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
      return { x, y };
    },
    dashing() { return keys.has('shift'); },
    clear() { keys.clear(); },
  };
}
