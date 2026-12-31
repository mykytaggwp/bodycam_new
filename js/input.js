// ВВОД: клавиатура по физическим кодам (работает в любой раскладке), мышь с захватом указателя.
const wait = ms => new Promise(r => setTimeout(r, ms));
export class Input {
  constructor(el) {
    this.el = el; this.keys = new Set(); this.pressed = new Set(); this.released = new Set(); this.dx = this.dy = 0; this.mouse = [false, false, false]; this.clicked = [false, false, false]; this.enabled = false;
    this.locked = false; this.free = false;      // free: браузер не дал захватить мышь, играем с обычным курсором
    this.raw = true; this.avg = 0; this.jump = null; this.skip = 0;
    addEventListener('keydown', e => { if (!this.enabled) return; if (e.code !== 'F11' && e.code !== 'F12' && e.code !== 'F5') e.preventDefault(); if (e.code === 'Escape' && !this.locked) { this.onUnlock?.(); return; } if (!e.repeat) { this.keys.add(e.code); this.pressed.add(e.code); } }, { capture: true });
    addEventListener('keyup', e => { if (this.keys.delete(e.code)) this.released.add(e.code); }, { capture: true });
    addEventListener('blur', () => { this.clear(); if (this.enabled && !this.locked) this.onUnlock?.(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.enabled) this.onUnlock?.(); });
    el.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousedown', e => { if (!this.enabled) return; e.preventDefault(); if (this.free && !this.locked) { this.lock(1); if (e.button === 0) return; } if (e.button < 3) { this.mouse[e.button] = true; this.clicked[e.button] = true; } });
    addEventListener('mouseup', e => { if (e.button < 3) this.mouse[e.button] = false; });
    addEventListener('mousemove', e => this._move(e.movementX, e.movementY));
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked; this.locked = document.pointerLockElement === el; this.avg = 0; this.jump = null; this.skip = performance.now() + 60; if (this.locked) this._free(false); else if (was && this.enabled) this.onUnlock?.();
    });
  }
  // Камера поворачивается только от движения мыши. Одиночные скачки (их даёт сам браузер при захвате указателя) отбрасываются
  _move(x, y) {
    if (!this.enabled || !(this.locked || this.free) || performance.now() < this.skip) return; const m = Math.hypot(x, y);
    if (m > 130 + this.avg * 4) { const j = this.jump; this.jump = [x, y]; if (!j || j[0] * x + j[1] * y < .5 * m * Math.hypot(j[0], j[1])) return; } else this.jump = null;
    this.avg += (m - this.avg) * .3; this.dx += x; this.dy += y;
  }
  _free(v) { if (this.free === v) return; this.free = v; this.onFree?.(v); }
  // Захват мыши. Сразу после Esc браузер секунду отказывает, поэтому пробуем несколько раз
  async lock(tries = 6) {
    if (this.locking) return this.locked; this.locking = true;
    for (let i = 0; i < tries && document.pointerLockElement !== this.el; i++) {
      if (i) await wait(330); let bad = null; const ev = new Promise(r => { const f = () => { document.removeEventListener('pointerlockchange', f); document.removeEventListener('pointerlockerror', f); r(); }; document.addEventListener('pointerlockchange', f); document.addEventListener('pointerlockerror', f); setTimeout(f, 700); });
      try { const p = this.el.requestPointerLock(this.raw ? { unadjustedMovement: true } : undefined); if (p?.then) await p.catch(e => { bad = e; }); else await ev; } catch (e) { bad = e; }
      if (bad?.name === 'NotSupportedError') { this.raw = false; i--; }
    }
    this.locking = false; this.locked = document.pointerLockElement === this.el; this._free(!this.locked); return this.locked;
  }
  unlock() { this._free(false); if (document.pointerLockElement) document.exitPointerLock(); }
  clear() { this.keys.clear(); this.pressed.clear(); this.released.clear(); this.mouse = [false, false, false]; this.clicked = [false, false, false]; this.dx = this.dy = 0; }
  down(...c) { return c.some(k => this.keys.has(k)); }
  hit(c) { return this.pressed.has(c); }
  up(c) { return this.released.has(c); }
  end() { this.pressed.clear(); this.released.clear(); this.clicked = [false, false, false]; this.dx = this.dy = 0; }
}
