/** What one man weighed up each time he had the ball, read off the film. */
import type { Thought } from '../engine/types.ts';
import { manAt, type Passage } from './film.ts';

/** One spell on the ball, told by the last thing he decided in it. */
export interface Choice { /** when he made up his mind, on the tape of the passage */ t: number; did: string; /** what else he had in mind just then, the one he liked best first */ over: string[]; pressed: boolean }

const TO: Record<string, string> = { short: 'pass to', long: 'long ball to', switch: 'switch to', through: 'through ball for', cross: 'cross for', headerPass: 'header to', throw: 'throw to', takeOn: 'taking on' };
const ALONE: Record<string, string> = { short: 'pass', long: 'long ball', switch: 'switch of play', through: 'through ball', cross: 'cross', headerPass: 'header', throw: 'throw', takeOn: 'taking his man on', clear: 'clearing it', shot: 'shot', header: 'header at goal', carry: 'running with it', hold: 'holding on to it' };
/** he still has the ball after these */
const KEEPS = new Set(['hold', 'carry', 'takeOn']);
/** longer than this between two thoughts, in ticks, and he has had the ball twice */
const APART = 25;
const last = (n: string): string => n.replace(/^\S+\.\s*/, '');

export function choicesOf(p: Passage, i: number): Choice[] {
  const spells: Thought[] = [];
  let was: Thought | null = null;
  for (const th of p.tape.thoughts) {
    if (th.t < p.a || th.t > p.b || th.p !== i) continue;
    if (was && th.t - was.t <= APART && was.id === th.id && KEEPS.has(was.options[0]!.kind)) spells[spells.length - 1] = th; else spells.push(th);
    was = th;
  }
  return spells.map((th) => {
    const say = (o: Thought['options'][number]): string => { const name = o.who >= 0 ? last(manAt(p, th.t, o.who)[1]) : ''; return name && TO[o.kind] ? `${TO[o.kind]} ${name}` : ALONE[o.kind] ?? o.kind; };
    const did = say(th.options[0]!);
    return { t: th.t, did, over: [...new Set(th.options.slice(1).filter((o) => o.kind !== 'hold').map(say))].filter((x) => x !== did).slice(0, 3), pressed: th.pressure > 1 };
  });
}
