// Keyboard and mouse, polled by the game loop. Held keys live in a set;
// one-shot actions (pause, restart, mute, confirm, decoy) go through a
// tiny callback registry so the loop never polls for edges.
//
// Mouse: left-click (or tap) walks the thief to that spot; right-click
// tosses a decoy coin at the clicked spot instead. Any movement key
// cancels a pending walk-to.

export class Input {
  constructor(canvas, viewW, viewH) {
    this.keys = new Set();
    this.clickTarget = null; // {x, y} canvas pixels to walk to, or null
    this.decoyTarget = null; // {x, y} canvas pixels to throw at, or null
    this.handlers = { pause: [], restart: [], mute: [], confirm: [], decoy: [] };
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
      else if (k === 'q' || k === 'f') this.fire('decoy');
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        this.clickTarget = null;
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * this.viewW;
      const y = ((e.clientY - rect.top) / rect.height) * this.viewH;
      if (e.button === 2) {
        this.decoyTarget = { x, y };
        this.fire('decoy');
      } else {
        this.clickTarget = { x, y };
      }
    });
  }

  on(name, fn) {
    this.handlers[name].push(fn);
  }

  fire(name) {
    for (const fn of this.handlers[name]) fn();
  }

  axes() {
    let x = 0;
    let y = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1;
    return { x, y };
  }

  get sneaking() {
    return this.keys.has('shift');
  }

  clearClick() {
    this.clickTarget = null;
  }

  takeDecoyTarget() {
    const t = this.decoyTarget;
    this.decoyTarget = null;
    return t;
  }
}
