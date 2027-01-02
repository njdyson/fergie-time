/** Kick-off to full time, one tenth of a second at a time. */
import { BODY } from './body.ts';
import { chance, gauss, makeRng, rand } from './rng.ts';
import { Act, type MatchSetup, type MatchState, type MP, type Side, type Tactic, type TeamSheet, type TeamState } from './types.ts';
import { CY, DT, H, W, active, c01, clamp, from, fx, hyp, nearestOpp, pressureOn, threat, upfield } from './pitch.ts';
import { digging, ef, learn, settle, sizeUp, takeUp } from './mind.ts';
import { integrate, newBall, predict } from './ball.ts';
import { decide, type Option } from './onball.ts';
import { strikeClear, strikePass, strikeShot } from './kick.ts';
import { duels, freeTouches, keeperMoment } from './contact.ts';
import { homeSpot, thinkAttack } from './offball.ts';
import { assignChase, holdBack, steer, thinkDefend } from './defend.ts';
import { checkOut, dangerous, runRestart, setRestart } from './rules.ts';
import { applySubs, manage, meetFor, remember, toPlayer } from './manager.ts';
import { bodies, move, refreshLegs, roomAt, turn } from './move.ts';
import { emit } from './log.ts';

const HALF = 45 * 60;

function team(sheet: TeamSheet, side: Side): TeamState {
  return {
    id: sheet.id, name: sheet.name, side, tactic: structuredClone(sheet.tactic), bench: sheet.bench, subs: 0, pendingSubs: [],
    auto: sheet.autoManage, bold: sheet.managerBoldness, takers: sheet.takers ?? [], lineX: 30, nextManage: 600, poss: 0, sharp: new Array<number>(11).fill(0), push: 0, used: [],
  };
}

export function createMatch(m: MatchSetup): MatchState {
  const P: MP[] = [];
  for (const [side, sheet] of [[0, m.home], [1, m.away]] as const) {
    sheet.xi.forEach((q, i) => P.push(toPlayer(q, side * 11 + i, side, i, sheet.tactic.slots[i]!.pos)));
  }
  const S: MatchState = {
    v: 1, tick: 0, clock: 0, half: 1, phase: 'play', resumeAt: 0, rng: makeRng(m.seed), dir: [1, -1], score: [0, 0],
    P, ball: newBall(), teams: [team(m.home, 0), team(m.away, 1)], poss: 0, turnover: 0, still: { x: 0, y: 0, t: 0 }, restart: null,
    ref: m.referee, crowd: m.crowd, stoppage: 0, added: -1, path: { from: 0, n: 0, x: [], y: [], z: [] },
    events: [], thoughts: [], danger: [0, 0], passChain: 0, benched: [], shotFrom: null,
  };
  for (let i = 0; i < 11; i++) for (let j = 11; j < 22; j++) { meetFor(P[i]!, P[j]!); meetFor(P[j]!, P[i]!); }
  // the crowd lifts them out of the tunnel
  for (let i = 0; i < 11; i++) P[i]!.conf = clamp(P[i]!.conf + 0.25 * m.crowd, -1, 1);
  // and the coach journey stays in the legs
  for (let i = 11; i < 22; i++) P[i]!.energy *= 1 - 0.03 * m.crowd;
  if (rand(S.rng) < 0.5) S.dir = [-1, 1];
  startHalf(S, rand(S.rng) < 0.5 ? 0 : 1);
  return S;
}

function startHalf(S: MatchState, side: Side): void {
  S.clock = 0; S.added = -1; S.stoppage = 40;
  setRestart(S, 'kickoff', side, W / 2, CY, 1);
  S.restart!.ready = S.tick + 5;
  for (const p of S.P) { if (p.off) continue; p.x = p.tx; p.y = p.ty; p.vx = 0; p.vy = 0; p.face = S.dir[p.side] > 0 ? 0 : Math.PI; }
  emit(S, 'kickoff', null, null, S.half, '', -1, -1, side);
}

export function minuteOf(S: MatchState): number {
  return (S.half === 2 ? 45 : 0) + S.clock / 60;
}

/** The manager's voice from the touchline. Takes effect at once; the legs take longer. */
export function setTactic(S: MatchState, side: Side, t: Tactic): void {
  const T = S.teams[side];
  const old = T.tactic;
  T.tactic = structuredClone(t);
  for (let i = from(side), e = i + 11; i < e; i++) {
    const p = S.P[i]!;
    const want = T.tactic.slots[p.slot]!.pos;
    if (want !== p.pos && old !== T.tactic) takeUp(p, want);
  }
  emit(S, 'tactic', null, null, 0, 'new instructions', -1, -1, side);
}

function act(S: MatchState, p: MP, o: Option, press: number, first: boolean): void {
  const R = S.rng;
  p.kickAt = S.tick;
  switch (o.kind) {
    case 'carry': {
      if (p.act !== Act.CARRY) p.st.carries++;
      p.act = Act.CARRY; p.tx = o.x; p.ty = o.y;
      p.urg = clamp(0.62 + 0.3 * p.md.directness + 0.25 * Math.min(1, press) - (p.md.composure - 0.5) * 0.2, 0.45, 1);
      // nobody jogs when he is through
      if (o.sort === 'drive') p.urg = 1;
      p.think = S.tick + 4 + Math.round(rand(R) * 3);
      return;
    }
    case 'takeOn':
      p.act = Act.TAKE_ON; p.who = o.who; p.tx = o.x; p.ty = o.y; p.urg = 1; p.think = S.tick + 13;
      return;
    case 'hold': {
      p.act = Act.HOLD;
      const n = nearestOpp(S, p);
      if (n.i >= 0 && n.d < 5) {
        const q = S.P[n.i]!;
        p.tx = clamp(p.x + (p.x - q.x) / (n.d || 1) * 1.6, 1, W - 1); p.ty = clamp(p.y + (p.y - q.y) / (n.d || 1) * 1.6, 1, H - 1); p.urg = 0.35;
      } else { p.tx = p.x; p.ty = p.y; p.urg = 0.2; }
      p.think = S.tick + 3 + Math.round(rand(R) * 5 * (1.3 - p.md.tempo));
      return;
    }
    case 'clear': strikeClear(S, p, o.x, o.y, false); return;
    default: {
      const wind = first ? 0 : o.kind === 'shot' ? 1 + (rand(R) < 0.5 ? 1 : 0) : o.air ? 2 : 1;
      // he kept it and still has it
      if (p.act === Act.CARRY) learn(p, 'carry', true, 0.85, 1);
      else if (p.act === Act.HOLD && press > 0.25) learn(p, 'hold', true, 0.85, 0.8);
      p.kick = { kind: o.kind, x: o.x, y: o.y, z: o.air ? 1 : 0, who: o.who, p: o.p, first };
      p.kickAt = S.tick + wind;
      p.act = Act.KICK;
      p.think = S.tick + 8;
      if (wind === 0) release(S, p);
    }
  }
}

function release(S: MatchState, p: MP): void {
  const k = p.kick!;
  p.kick = null;
  if (k.kind === 'shot') strikeShot(S, p, false, k.first);
  else strikePass(S, p, k.kind, k.x, k.y, k.who, k.z === 1, k.p, k.first);
}

function onBall(S: MatchState, p: MP): void {
  const b = S.ball;
  if (p.kick) { if (S.tick >= p.kickAt) release(S, p); return; }
  const held = S.tick - p.gotAt;
  if (held === 1 && !b.hands && p.pos !== 'GK') {
    // play it round the corner?
    const press = pressureOn(S, p);
    const t = S.teams[p.side].tactic.tempo;
    const want = c01(0.02 + 0.3 * (p.md.tempo - 0.3) + 0.3 * (t - 0.3) + 0.3 * Math.min(1, press)) * (0.35 + 0.75 * p.sk.technique);
    if (chance(S.rng, want)) {
      const c = decide(S, p, true);
      if (c.opt.kind !== 'hold') { act(S, p, c.opt, c.press, true); return; }
    }
  }
  const n = nearestOpp(S, p);
  const ready = !digging(S, p);
  const startled = ready && n.d < 1.9 && S.tick - p.kickAt >= 4 && p.act !== Act.TAKE_ON && !b.hands && S.P[n.i]!.busy <= S.tick;
  if ((S.tick >= p.think && ready) || startled) {
    const c = decide(S, p, false);
    act(S, p, c.opt, c.press, false);
  }
}

/** Slower than this, in metres a second, and a shot is just a ball running loose. */
const SPENT = 4;
/** A shot belongs to the keeper and the men in its way only while it is flying. Once it has run out of pace anybody can have it. */
function spent(S: MatchState): void {
  const b = S.ball;
  if ((b.kind !== 'shot' && b.kind !== 'header') || b.z > 0.5 || hyp(b.vx, b.vy) > SPENT) return;
  b.kind = ''; b.sp = -1; b.target = -1; b.offs = 0;
  S.path.n = 0;
}

/** How long the ball may stay within a metre, in seconds, before the referee has had enough. Nothing in the game should ever take this long. */
const STUCK = 30;
function unstick(S: MatchState): void {
  const b = S.ball, was = S.still;
  if (S.phase !== 'play' || !(hyp(b.x - was.x, b.y - was.y) <= 1)) { was.x = b.x; was.y = b.y; was.t = S.tick; return; }
  if (S.tick - was.t < STUCK * 10) return;
  // whoever is defending that end gets it, and everybody starts again
  const side: Side = (S.dir[0] > 0) === (b.x < W / 2) ? 0 : 1, deep = fx(S, side, b.x) < 17;
  if (deep) setRestart(S, 'goalKick', side, S.dir[side] > 0 ? 5.5 : W - 5.5, CY + (b.y < CY ? -5 : 5), 10);
  else setRestart(S, 'freeKick', side, b.x, b.y, 10);
}

export function step(S: MatchState): void {
  if (S.phase === 'end') return;
  S.tick++;
  unstick(S);
  S.clock += DT;
  const b = S.ball, P = S.P, t = S.tick;

  if (S.phase === 'dead') {
    runRestart(S);
    // a restart takes seconds, not thought: everyone just gets into place
  } else {
    if (b.own >= 0) {
      const c = P[b.own]!;
      onBall(S, c);
      if (S.phase === 'play' && b.own === c.idx && !c.kick) duels(S);
      else if (S.phase === 'play' && b.own === c.idx && c.kick) duels(S);
    }
    if (S.phase === 'play' && b.own < 0) {
      const x0 = b.x, y0 = b.y, z0 = b.z;
      if (S.path.n === 0 || t - S.path.from >= S.path.n - 2) predict(S);
      integrate(b);
      spent(S);
      if (!keeperMoment(S) && !checkOut(S, x0, y0, z0)) freeTouches(S, x0, y0, z0);
    }
    if (S.phase === 'play') {
      const def = (1 - S.poss) as Side;
      if (t % 2 === 0) { holdBack(S, 0); holdBack(S, 1); }
      if (b.own < 0 && t % 2 === 0) assignChase(S);
      for (let i = from(def), e = i + 11; i < e; i++) {
        const p = P[i]!;
        if (p.off) continue;
        if (p.pos !== 'GK' && t >= p.think && p.act !== Act.CHASE) thinkDefend(S, p);
        else if (t % 2 === 0) steer(S, p);
      }
      const s = from(S.poss);
      for (let i = s; i < s + 11; i++) {
        const p = P[i]!;
        if (p.off || i === b.own || t < p.think || p.act === Act.CHASE || (p.act === Act.DIVE && b.sp >= 0)) continue;
        thinkAttack(S, p);
      }
      S.teams[S.poss].poss++;
    }
  }

  // legs
  const phaseDead = S.phase === 'dead';
  for (let i = 0; i < 22; i++) {
    const p = P[i]!;
    if (p.off) continue;
    const u = p.urg;
    if (p.down > t) p.urg = 0;
    else if (p.busy > t && i !== b.own && !phaseDead) p.urg *= p.beat > t ? BODY.stranded : 0.45;
    const mine = i === b.own;
    if (mine && p.kick) p.urg *= 0.6;
    // the ball is out in front of him: he has to go and get it before he can take it anywhere else
    const tx = p.tx, ty = p.ty;
    if (mine && !p.kick && !b.hands && !phaseDead && b.toucher === i && b.knock >= 0.5 && t < b.touchAt + b.touchFor) { const l = Math.max(2, hyp(tx - p.x, ty - p.y)); p.tx = p.x + Math.cos(b.touchDir) * l; p.ty = p.y + Math.sin(b.touchDir) * l; }
    ahead = 99;
    if (mine && !p.kick && !b.hands && !phaseDead) p.urg *= 1 - BODY.inTheWay * inTheWay(S, p);
    if (!phaseDead && p.act === Act.CHASE && b.own < 0 && hyp(b.vx, b.vy) > 1 && (b.vx * (p.tx - p.x) + b.vy * (p.ty - p.y)) > 0) {
      // the ball is going his way: he runs on to it, he does not stop and wait for it
      const k = Math.min(1, (p.vmax * 0.85) / hyp(b.vx, b.vy));
      move(p, false, b.vx * k, b.vy * k);
    } else if (!phaseDead && p.who >= 0 && (p.act === Act.PRESS || p.act === Act.COVER || p.act === Act.MARK)) move(p, mine, p.gx, p.gy); else move(p, mine, 0, 0, mine ? (p.away > t ? Math.max(0.9, roomAt(ahead)) : roomAt(ahead)) : 0);
    p.tx = tx; p.ty = ty;
    p.urg = u;
    const v = hyp(p.vx, p.vy);
    if (mine) {
      if (p.act === Act.HOLD || p.act === Act.KICK) {
        const to = p.kick ? Math.atan2(p.kick.y - p.y, p.kick.x - p.x) : upfield(S, p);
        turn(p, to, 0.42);
      } else turn(p, v > 0.6 ? Math.atan2(p.vy, p.vx) : upfield(S, p), 0.7);
    } else if (v > 3.2) turn(p, Math.atan2(p.vy, p.vx), 0.8);
    else turn(p, Math.atan2(b.y - p.y, b.x - p.x), 0.6);
  }
  bodies(S);
  if (b.own >= 0 && !phaseDead) {
    const c = P[b.own]!;
    const g = b.hands ? 0.3 : stride(S, c);
    const way = b.hands || b.knock < 0.5 ? c.face : b.touchDir;
    b.x = clamp(c.x + Math.cos(way) * g, 0.05, W - 0.05); b.y = clamp(c.y + Math.sin(way) * g, 0.05, H - 0.05); b.z = b.hands ? 1 : 0;
    c.st.carryDist += hyp(c.vx, c.vy) * DT;
    if (c.x < 0 || c.x > W || c.y < -0.1 || c.y > H + 0.1) { c.x = clamp(c.x, 0.1, W - 0.1); c.y = clamp(c.y, 0.1, H - 0.1); }
  }

  if (t % 600 === 1) { sizeUp(S, 0); sizeUp(S, 1); }
  if (t % 10 === 0) {
    for (const p of P) {
      if (p.off) continue;
      settle(p);
      refreshLegs(p);
      if (S.phase === 'play') { p.st.sumX += fx(S, p.side, p.x); p.st.sumY += S.dir[p.side] > 0 ? p.y : H - p.y; p.st.nPos++; }
      if (S.phase === 'play' && chance(S.rng, 0.0000018 * (1 + 5 * (1 - p.energy)) * (hyp(p.vx, p.vy) > 6 ? 6 : 1))) knock(S, p);
    }
    const now = S.phase === 'play' ? threat(S, S.poss, b.x, b.y) : 0;
    S.danger[S.poss] += (now - S.danger[S.poss]) * 0.1;
    S.danger[(1 - S.poss) as Side] *= 0.9;
    for (const side of [0, 1] as const) {
      const T = S.teams[side];
      if (T.auto && t >= T.nextManage) { T.nextManage = t + 600; manage(S, side); }
    }
  }

  whistle(S);
}

/** How far off the nearest of them is who could stop the man on the ball getting on. */
let ahead = 99;
/** Nobody runs the ball through a man. How much of his way is barred by somebody on his feet and ready for him? */
function inTheWay(S: MatchState, c: MP): number {
  const dx = c.tx - c.x, dy = c.ty - c.y, l = hyp(dx, dy);
  if (l < 0.3) { ahead = 0; return 0; }
  let most = 0;
  for (let i = from((1 - c.side) as Side), e = i + 11; i < e; i++) {
    const q = S.P[i]!;
    if (q.off || q.down > S.tick || q.busy > S.tick) continue;
    const rx = q.x - c.x, ry = q.y - c.y, d = hyp(rx, ry);
    if (d < 0.01) continue;
    const square = (rx * dx + ry * dy) / (l * d);
    // a man at his shoulder hurries him as well
    if (square > 0.3) ahead = Math.min(ahead, d); else if (d < 2.5 && square > -0.3) ahead = Math.min(ahead, d + 4);
    if (d > 2.6) continue;
    if (square > 0.3) most = Math.max(most, c01((2.6 - d) / 1.6) * c01((square - 0.3) / 0.5));
  }
  return most;
}

/**
 * Running with it means knocking it on and catching it up. How far ahead of him is it now? The faster he goes the
 * further it runs, and a poor dribbler's touch runs further still: that is when somebody else can get a foot in.
 */
function stride(S: MatchState, c: MP): number {
  const b = S.ball, v = hyp(c.vx, c.vy), near = 0.5 + 0.035 * v;
  if (S.tick >= b.touchAt + b.touchFor || b.toucher !== c.idx) {
    b.toucher = c.idx; b.touchAt = S.tick; b.touchDir = c.face;
    b.touchFor = Math.round(3 + 0.6 * v);
    b.knock = BODY.heavy * Math.pow(v / 7, 1.5) * (1.45 - 0.55 * ef(c, 'dribbling') - 0.35 * ef(c, 'technique')) * Math.exp(0.35 * gauss(S.rng));
  }
  return near + b.knock * Math.sin((Math.PI * (S.tick - b.touchAt)) / b.touchFor);
}

function knock(S: MatchState, p: MP): void {
  p.hurt = clamp(0.35 + rand(S.rng) * 0.6, 0, 1);
  p.down = S.tick + 40;
  emit(S, 'injury', p, null, p.hurt, 'pulls up');
}

/** Added time is announced, then interpreted. */
function whistle(S: MatchState): void {
  const P = S.P;
  if (S.clock < HALF) return;
  const lead = S.score[0] - S.score[1];
  if (S.added < 0) {
    let secs = S.stoppage * (0.42 + 0.34 * S.ref.generous) + 40 + gauss(S.rng) * 20;
    // a full house behind a losing home side has been known to help
    if (S.half === 2 && lead === -1) secs += 45 * S.crowd * S.ref.generous;
    const mins = clamp(Math.round(secs / 60), S.half === 1 ? 1 : 2, 14);
    S.added = mins * 60;
    emit(S, 'added', null, null, mins);
    return;
  }
  const over = S.clock - HALF - S.added;
  if (over < 0) return;
  const grace = 6 + 34 * S.ref.generous;
  if (dangerous(S) && over < grace) return;
  if (S.restart && S.restart.kind === 'penalty') return;
  if (S.ball.kind === 'shot' && S.ball.sp >= 0) return;
  if (S.half === 1) {
    emit(S, 'halfTime', null);
    S.half = 2;
    S.dir = [(-S.dir[0]) as 1 | -1, (-S.dir[1]) as 1 | -1];
    for (const p of S.P) { p.energy = Math.min(1, p.energy + 0.05); p.wind = 1; p.frus *= 0.5; p.conf *= 0.75; p.down = 0; p.busy = 0; p.beat = 0; p.kick = null; }
    for (const side of [0, 1] as const) if (S.teams[side].auto) manage(S, side);
    applySubs(S);
    startHalf(S, 1);
  } else {
    emit(S, 'fullTime', null);
    for (let i = 0; i < 11; i++) for (let j = 11; j < 22; j++) { remember(P[i]!, P[j]!); remember(P[j]!, P[i]!); }
    S.phase = 'end';
    S.restart = null;
  }
}

export { active, homeSpot };
