// input.js — same-frame keyboard (WASD/arrows/Space/Shift/R/P) & mouse aim/click state.
export function createInput() {
  return {
    keys: new Set(),
    mouseX: 640,
    mouseY: 400,
    mouseDown: false,
    mouseClicked: false, // left-click edge, consumed once per frame
    rightClicked: false, // right-click edge, consumed once per frame
    anyKey: false,
  };
}

export function attachInput(input, canvas, onFirstGesture) {
  const down = (e) => {
    input.keys.add(e.code);
    input.anyKey = true;
    if (onFirstGesture) onFirstGesture();
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  };
  const up = (e) => input.keys.delete(e.code);
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', () => input.keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - rect.left) / rect.width) * 1280;
    input.mouseY = ((e.clientY - rect.top) / rect.height) * 800;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (onFirstGesture) onFirstGesture();
    if (e.button === 0) {
      input.mouseDown = true;
      input.mouseClicked = true;
    } else if (e.button === 2) {
      input.rightClicked = true;
    }
  });
  canvas.addEventListener('mouseup', (e) => {
    if (e.button === 0) input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

export function pressed(input, ...codes) {
  return codes.some((c) => input.keys.has(c));
}

// Movement vector from WASD/arrows, normalized.
export function moveVector(input) {
  let x = 0;
  let y = 0;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) x -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) x += 1;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) y -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) y += 1;
  if (x !== 0 && y !== 0) {
    const inv = 1 / Math.SQRT2;
    x *= inv;
    y *= inv;
  }
  return { x, y };
}

// Consume per-frame click edges after the update reads them.
export function endFrame(input) {
  input.mouseClicked = false;
  input.rightClicked = false;
  input.anyKey = false;
}
