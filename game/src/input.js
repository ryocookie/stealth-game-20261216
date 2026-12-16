// Keyboard + mouse input. Keys are tracked in a set so the game loop can
// poll them every frame; one-shot actions (pause, restart, mute) go through
// a small callback registry. Clicking the canvas sets a walk-to target.

export class Input {
  constructor(canvas, viewW, viewH) {
    this.keys = new Set();
    this.clickTarget = null; // {x, y} in canvas pixels, or null
    this.handlers = { pause: [], restart: [], mute: [], confirm: [] };
    this.canvas = canvas;
    this.viewW = viewW;
    this.viewH = viewH;

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(k);
      if (k === 'p' || k === 'escape') this.fire('pause');
      else if (k === 'r') this.fire('restart');
      else if (k === 'm') this.fire('mute');
      else if (k === 'enter' || k === ' ') this.fire('confirm');
      // Any movement key cancels click-to-move.
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        this.clickTarget = null;
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * this.viewW;
      const y = ((e.clientY - rect.top) / rect.height) * this.viewH;
      this.clickTarget = { x, y };
    });
  }

  on(name, fn) { this.handlers[name].push(fn); }
  fire(name) { for (const fn of this.handlers[name]) fn(); }

  // -1..1 movement axes from held keys.
  axes() {
    let x = 0, y = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1;
    return { x, y };
  }

  get sneaking() { return this.keys.has('shift'); }
  clearClick() { this.clickTarget = null; }
}
