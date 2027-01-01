/**
 * Keeps the picture moving. How much detail a device can manage is found out
 * by watching it: down a step when it falls behind, back up again when it has
 * time to spare. The first things to go are ones nobody looks at straight on.
 * The players are left alone until there is nothing else to take away.
 */
export interface Detail {
  /** the most dots to draw, in millions; the picture is enlarged from there */
  dots: number;
  /** grass blades, and a blur behind a close-up */
  frills: boolean;
  /** hair strand by strand, and men who shade each other */
  fine: boolean;
  /** slower than this many milliseconds a picture, and it goes down a step */
  limit: number;
}
/** Sharpness is worth more than sixty pictures a second once it gets to the lower steps. */
export const STEPS: readonly Detail[] = [
  { dots: 4, frills: true, fine: true, limit: 18.5 },
  { dots: 2.6, frills: true, fine: true, limit: 18.5 },
  { dots: 1.8, frills: true, fine: true, limit: 18.5 },
  { dots: 1.25, frills: true, fine: true, limit: 21 },
  { dots: 1.25, frills: false, fine: true, limit: 23 },
  { dots: 0.9, frills: false, fine: true, limit: 28 },
  { dots: 0.9, frills: false, fine: false, limit: 34 },
  { dots: 0.55, frills: false, fine: false, limit: Infinity },
];
const LOOK = 24, KEY = 'fergie-3d-detail';
const middle = (a: number[]): number => [...a].sort((x, y) => x - y)[a.length >> 1]!;

export class Pace {
  /** which of STEPS it is on */
  step: number;
  /** the usual time between pictures, and how long the graphics chip spent on one where that can be known, in milliseconds */
  ms = 0; chip = 0;
  private gaps: number[] = []; private chips: number[] = []; private settle = 40; private calm = 0; private since = 0; private wait = 4; private room = 0; private rose = false; private long = 0; private stuck = 0; private patience = 6; private kicked = false;
  constructor(step: number) { this.step = Math.max(0, Math.min(STEPS.length - 1, step)); }
  /** Where this device got to last time. */
  static remembered(or: number): number { try { const v = Number(localStorage.getItem(KEY) ?? NaN); return Number.isInteger(v) && v >= 0 && v < STEPS.length ? v : or; } catch { return or; } }

  /** A picture has been drawn, `dt` seconds after the last. `full` is how many dots the page has room for, in millions. True if the detail changed. */
  tick(dt: number, chip: number | null, full: number): boolean {
    if (chip !== null) { this.chips.push(chip); if (this.chips.length > LOOK) this.chips.shift(); this.chip = middle(this.chips); }
    // opening the stadium, or coming back from another window, says nothing about how fast it is
    if (this.settle > 0) { this.settle--; return false; }
    if (dt <= 0) return false;
    // one long wait is a hitch; several running are how fast it goes
    this.long = dt > 0.09 ? this.long + 1 : 0; if (this.long > 0 && this.long < 5) return false;
    this.gaps.push(dt * 1000); this.since += dt; if (this.gaps.length > LOOK) this.gaps.shift();
    if (this.gaps.length < LOOK) return false;
    this.ms = middle(this.gaps);
    // a window of another size is a fresh start
    if (Math.abs(full - this.room) > this.room * 0.15) { this.room = full; this.wait = 4; this.patience = 6; }
    const now = STEPS[this.step]!, next = (d: 1 | -1): number => { let k = this.step + d; while (STEPS[k] && Math.min(full, STEPS[k]!.dots) === Math.min(full, now.dots) && STEPS[k]!.frills === now.frills && STEPS[k]!.fine === now.fine) k += d; return k; };
    if (this.ms > now.limit) {
      const k = next(1); if (!STEPS[k]) return false;
      // it had just gone up: not worth trying again for a good while
      if (this.rose && this.since < 6) this.wait = Math.min(120, this.wait * 4);
      this.rose = false; return this.go(k);
    }
    this.calm = this.ms < 17.6 ? this.calm + dt : 0;
    // A chip set to save power slows down until thirty a second is just what it can manage, and then stays there, however little it is given. Next to nothing to do for a moment gets it back to sixty, and it is built up again from there.
    this.stuck = this.ms > 19 ? this.stuck + dt : 0; const last = STEPS.length - 1;
    if (this.stuck > this.patience) {
      this.patience = Math.min(240, this.patience * 4); this.kicked = this.step !== last; this.rose = false;
      return this.go(this.kicked ? last : last - 1);
    }
    // sixty a second is not given up again for a step that loses it
    if (this.kicked && this.rose && this.ms > 19 && this.since > 0.5) { this.wait = Math.min(120, this.wait * 4); this.rose = this.kicked = false; return this.go(next(1)); }
    if (this.calm > (this.kicked ? 1 : this.wait)) {
      const k = next(-1); if (!STEPS[k]) return false;
      // Only trying it will tell. A chip with little to do slows itself down to save power, so it looks busy when it is not; but one with no time left at all is believed.
      if (this.chips.length >= LOOK && this.chip > 15.5) { this.calm = 0; return false; }
      this.rose = true; return this.go(k);
    }
    return false;
  }
  private go(k: number): boolean { this.step = k; this.gaps = []; this.chips = []; this.calm = 0; this.stuck = 0; this.since = 0; this.settle = 6; try { localStorage.setItem(KEY, String(k)); } catch { /* it will find out again */ } return true; }
}

/** Times the graphics chip, in browsers that allow it. The answer comes a few pictures late. */
export class Chip {
  private gl: WebGL2RenderingContext; private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null; private q: WebGLQuery | null = null; private open = false;
  constructor(gl: WebGL2RenderingContext) { this.gl = gl; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as typeof this.ext; }
  start(): void { if (!this.ext || this.q) return; this.q = this.gl.createQuery(); if (!this.q) return; this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.q); this.open = true; }
  stop(): void { if (this.open) { this.gl.endQuery(this.ext!.TIME_ELAPSED_EXT); this.open = false; } }
  /** Milliseconds, if one has come in. */
  read(): number | null {
    if (!this.q || this.open || !this.gl.getQueryParameter(this.q, this.gl.QUERY_RESULT_AVAILABLE)) return null;
    const ok = !this.gl.getParameter(this.ext!.GPU_DISJOINT_EXT), ns = this.gl.getQueryParameter(this.q, this.gl.QUERY_RESULT) as number; this.gl.deleteQuery(this.q); this.q = null;
    return ok && ns > 0 ? ns / 1e6 : null;
  }
}
