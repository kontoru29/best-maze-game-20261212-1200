// Keyboard and mouse. Held directions feed the run each frame; taps
// (flare, chalk, pause, restart) fire once through callbacks.

const KEY_DIRS = {
  ArrowUp: { dx: 0, dy: -1 }, KeyW: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 }, KeyS: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 }, KeyA: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 }, KeyD: { dx: 1, dy: 0 },
};

export function createInput(canvas, handlers) {
  const held = [];
  const input = {
    heldDir() {
      const code = held[held.length - 1];
      return code ? KEY_DIRS[code] : null;
    },
  };

  window.addEventListener("keydown", (event) => {
    if (KEY_DIRS[event.code]) {
      event.preventDefault();
      if (!held.includes(event.code)) held.push(event.code);
      handlers.onDirection(KEY_DIRS[event.code]);
      handlers.onAnyKey();
      return;
    }
    if (event.repeat) return;
    handlers.onAnyKey();
    if (event.code === "Space") { event.preventDefault(); handlers.onFlare(); }
    else if (event.code === "KeyC") handlers.onChalk();
    else if (event.code === "KeyR") handlers.onRestart();
    else if (event.code === "KeyP" || event.code === "Escape") handlers.onPause();
    else if (event.code === "KeyM") handlers.onMute();
    else if (event.code === "Enter") handlers.onConfirm();
    else if (/^Digit[1-5]$/.test(event.code)) handlers.onLevel(Number(event.code.slice(5)) - 1);
  });
  window.addEventListener("keyup", (event) => {
    const at = held.indexOf(event.code);
    if (at >= 0) held.splice(at, 1);
  });
  window.addEventListener("blur", () => { held.length = 0; });

  canvas.addEventListener("pointerdown", (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    handlers.onAnyKey();
    handlers.onTap(x, y, event.shiftKey);
  });
  return input;
}
