/**
 * Commentary. It never invents: every line is triggered by something the engine
 * did, and it leans on what is known about the man who did it.
 */
import type { MatchEvent, MatchSetup, Side, Squaddie } from '../engine/types.ts';
import { minuteLabel, type Report } from '../world/report.ts';
import { W } from '../engine/pitch.ts';

export interface Words { t: number; label: string; side: Side | -1; kind: 'goal' | 'chance' | 'card' | 'sub' | 'big' | 'talk' | 'colour'; text: string; id: string }

const hash = (a: number, b: number): number => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const pickAt = (t: number, k: number, xs: string[]): string => xs[hash(t, k) % xs.length]!;
const last = (n: string): string => n.replace(/^\S+\.\s*/, '');
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export function commentate(events: readonly MatchEvent[], setup: MatchSetup, half: number, flow: readonly number[], report: Report | null): Words[] {
  const out: Words[] = [];
  const men = new Map<string, Squaddie>(), side = new Map<string, Side>();
  for (const [s, t] of [[0, setup.home], [1, setup.away]] as const) for (const q of [...t.xi, ...t.bench]) { men.set(q.id, q); side.set(q.id, s); }
  const club = [setup.home.name, setup.away.name] as const;
  const n = (id: string): string => last(men.get(id)?.name ?? 'someone');
  const say = (e: MatchEvent, kind: Words['kind'], text: string): void => { out.push({ t: e.t, label: minuteLabel(e.t, half).label, side: e.side, kind, text: cap(text), id: e.id }); };
  const score: [number, number] = [0, 0];
  const beaten = new Map<string, number>(), won = new Map<string, number>(), shotsBy = new Map<string, number>(), goalsBy = new Map<string, number>(), robbed = new Map<string, number>();
  const metres = (e: MatchEvent): number => Math.round(Math.min(Math.hypot(W - e.x, 34 - e.y), Math.hypot(e.x, 34 - e.y)));
  let lastColour = -900;
  const aim: Record<number, number> = {};

  for (let i = 0; i < events.length; i++) {
    const e = events[i]!, m = men.get(e.id), min = minuteLabel(e.t, half).min;
    const next = (k: string, within = 45): MatchEvent | undefined => { for (let j = i + 1; j < events.length && events[j]!.t < e.t + within; j++) { if (events[j]!.kind === k) return events[j]; if (events[j]!.kind === 'shot') return undefined; } return undefined; };
    switch (e.kind) {
      case 'kickoff':
        if (e.v === 1 && e.t < 5) say(e, 'big', pickAt(e.t, 1, [`We are under way at ${club[0]}.`, `${club[0]} against ${club[1]}. Off we go.`]));
        else if (e.v === 2 && Math.abs(e.t - half) < 40) say(e, 'big', 'The second half begins.');
        break;
      case 'shot': {
        shotsBy.set(e.id, (shotsBy.get(e.id) ?? 0) + 1);
        const g = next('goal'), sv = next('save'), ms = next('miss'), bl = next('block'), po = next('post');
        const d = metres(e), k = shotsBy.get(e.id)!, ego = m?.mind.ego ?? 0.5, w = n(e.id), by = e.qid ? n(e.qid) : '';
        const how = e.note;
        if (how === 'pen') { if (!g) say(e, 'big', sv ? `${w} steps up. Saved! ${n(sv.id)} guesses right.` : `${w} steps up, and puts it ${ms?.note === 'over' ? 'over the bar' : 'wide'}. What a waste.`); break; }
        if (g) break;
        const lead = how === 'header' ? pickAt(e.t, 2, [`${w} gets his head to ${by ? `${by}'s delivery` : 'it'}`, `${w} rises to meet it`])
          : how === 'fk' ? `${w} goes for goal from the free kick`
            : how === 'far' ? pickAt(e.t, 2, ego > 0.66 ? [`${w} never needs asking twice. He lets fly from ${d} metres`, `${w} looks up, ignores everyone and shoots from ${d} metres`] : [`${w} tries his luck from ${d} metres`, `${w} hits one from ${d} metres`])
              : by ? pickAt(e.t, 2, [`${by} finds ${w} in the box`, `${w} is in, played through by ${by}`, `${by} picks out ${w}`]) : pickAt(e.t, 2, [`${w} works a yard in the box`, `${w} pulls the trigger`]);
        if (e.v < 0.05 && !po && watchless(e.t)) break;
        const end = po ? `${po.note === 'bar' ? 'the bar' : 'the post'} saves ${club[1 - e.side]}!`
          : sv ? (e.v > 0.25 ? pickAt(e.t, 3, [`and ${n(sv.id)} makes a superb save!`, `but ${n(sv.id)} somehow keeps it out!`]) : pickAt(e.t, 3, [`${n(sv.id)} is behind it.`, `${n(sv.id)} saves.`]))
            : bl ? `${n(bl.id)} throws himself in the way.`
              : ms ? (e.v > 0.3 ? pickAt(e.t, 3, ['and he misses. He has to score there.', `and it goes ${ms.note === 'over' ? 'over' : 'wide'}. He cannot believe it.`]) : ms.note === 'over' ? 'over the bar.' : 'wide.') : 'and it is scrambled away.';
        const glue = /^(and|but) /.test(end) ? ' ' : '. ';
        say(e, 'chance', `${lead}${glue}${glue === '. ' ? cap(end) : end}${k >= 5 && k % 2 === 1 ? ` That is his ${ord(k)} attempt.` : ''}`);
        break;
      }
      case 'goal': {
        score[e.side]++;
        const w = n(e.id), k = (goalsBy.get(e.id) ?? 0) + 1; goalsBy.set(e.id, k);
        const s = [...events.slice(0, i)].reverse().find((x) => x.kind === 'shot' && x.id === e.id);
        const by = e.qid ? n(e.qid) : '', lead = score[e.side] - score[1 - e.side]!, late = min >= 86;
        const how = s?.note === 'pen' ? `${w} sends the keeper the wrong way from the spot` : e.note === 'header' ? `${w} heads it in${by ? ` from ${by}` : ''}` : s?.note === 'fk' ? `${w} puts the free kick in the net` : s?.note === 'far' ? `${w} scores from ${metres(s)} metres${by ? `, after ${by} laid it off` : ''}` : by ? pickAt(e.t, 1, [`${by} picks him out and ${w} finishes`, `${w} scores, set up by ${by}`, `Lovely ball from ${by}, and ${w} does the rest`]) : pickAt(e.t, 1, [`${w} buries it`, `${w} makes no mistake`]);
        const so = lead === 0 ? pickAt(e.t, 2, ['We are level.', 'All square.']) : lead === 1 && score[1 - e.side]! > 0 ? `${club[e.side]} lead again.`.replace('again', score[e.side] > 1 && wasBehind(events, i, e.side) ? 'for the first time' : 'again') : lead === 1 ? `${club[e.side]} lead.` : lead < 0 ? 'A way back?' : pickAt(e.t, 2, ['Daylight.', `${score[e.side]}-${score[1 - e.side]!}.`]);
        say(e, 'goal', `${late ? pickAt(e.t, 4, ['Late, late drama! ', 'Would you believe it? ']) : 'Goal! '}${how}. ${so}${k === 3 ? ' That is his hat-trick.' : k === 2 ? ' His second.' : ''}`);
        break;
      }
      case 'ownGoal': score[e.side]++; say(e, 'goal', `Oh no. ${n(e.id)} turns it into his own net.`); break;
      case 'penalty': say(e, 'big', `Penalty to ${club[e.side]}! ${e.qid ? `${n(e.qid)} brings down ${n(e.id)}.` : ''}`); break;
      case 'yellow': say(e, 'card', yellowWhy(e, n(e.id), m?.mind.temper ?? 0.5)); break;
      case 'red': say(e, 'card', e.v === 1 ? `${n(e.id)} is off! A second yellow.` : `Red card! ${n(e.id)} is sent off.`); break;
      case 'sub': say(e, 'sub', `${n(e.id)} replaces ${n(e.qid)}${e.v > 0.45 ? ', who cannot carry on' : ''}.`); break;
      case 'injury': if (e.v > 0.4) say(e, 'card', e.note === 'pulls up' ? `${n(e.id)} pulls up holding his leg.` : `${n(e.id)} is down and in some pain.`); break;
      case 'tactic':
        if (e.note.startsWith('talk:')) say(e, 'talk', { encourage: 'You shout encouragement from the touchline.', demand: 'You let them know exactly what you think.', calm: 'You tell them to settle down.', praise: 'You tell them you like what you see.' }[e.note.slice(5)] ?? '');
        else if (e.note === 'new instructions') say(e, 'talk', `New instructions for ${club[e.side]}.`);
        else if (e.note.startsWith('targets')) { if (e.t - (aim[e.side] ?? -9999) < 9000) break; aim[e.side] = e.t; say(e, 'colour', `${club[e.side]} are going down the ${e.note.replace('targets the ', '')}. They have seen something there.`); }
        else say(e, 'colour', e.note === 'pushes on' ? `${club[e.side]} are pushing men forward.` : `${club[e.side]} drop off to protect what they have.`);
        break;
      case 'takeOn': {
        const key = `${e.id}|${e.qid}`, c = (beaten.get(key) ?? 0) + 1; beaten.set(key, c);
        if (c === 3) say(e, 'colour', pickAt(e.t, 1, [`${n(e.id)} goes past ${n(e.qid)} for the third time. ${n(e.qid)} has no answer.`, `${n(e.qid)} is having an awful time with ${n(e.id)}.`]));
        else if (c === 5) say(e, 'colour', `Again ${n(e.id)} skips by ${n(e.qid)}. Somebody has to help him out.`);
        else if (c === 1 && e.t - lastColour > 1500 && (m?.mind.dribble ?? 0) > 0.66) { lastColour = e.t; say(e, 'colour', `${n(e.id)} runs at ${n(e.qid)} and leaves him behind.`); }
        break;
      }
      case 'tackle': {
        const c = (won.get(e.id) ?? 0) + 1; won.set(e.id, c);
        const r = (robbed.get(e.qid) ?? 0) + 1; robbed.set(e.qid, r);
        if (c === 6) say(e, 'colour', `Another one won by ${n(e.id)}. He is everywhere.`);
        else if (r === 6) say(e, 'colour', `${n(e.qid)} loses it again. It is not his night.`);
        break;
      }
      case 'added': say(e, 'big', `${e.v} ${e.v === 1 ? 'minute' : 'minutes'} added on${e.t > half ? (e.v >= 6 ? '. The fourth official is not popular.' : '.') : '.'}`); break;
      case 'halfTime': say(e, 'big', `Half-time. ${club[0]} ${score[0]}, ${club[1]} ${score[1]}.`); break;
      case 'fullTime': say(e, 'big', `Full-time. ${club[0]} ${score[0]}, ${club[1]} ${score[1]}.`); break;
      default: break;
    }
  }
  // the ebb and flow, read off the balance of threat
  let lastSwing = 0, lastMin = -20;
  for (let i = 4; i < flow.length; i++) {
    const v = (flow[i]! + flow[i - 1]! + flow[i - 2]! + flow[i - 3]!) / 4;
    const s = v > 0.12 ? 1 : v < -0.12 ? -1 : 0;
    if (s !== 0 && s !== lastSwing && i - lastMin > 9) {
      const t = i * 600 + 599, c = club[s > 0 ? 0 : 1];
      out.push({ t, label: minuteLabel(t, half).label, side: s > 0 ? 0 : 1, kind: 'colour', id: '', text: pickAt(t, 7, [`${c} are camped in the other half.`, `All ${c} at the moment.`, `${c} have taken hold of this.`]) });
      lastSwing = s; lastMin = i;
    }
  }
  if (report?.pens) out.push({ t: report.ticks + 1, label: 'Pens', side: -1, kind: 'big', id: '', text: `${club[report.pens[0] > report.pens[1] ? 0 : 1]} win the shoot-out ${Math.max(...report.pens)}-${Math.min(...report.pens)}.` });
  return out.sort((a, b) => a.t - b.t);
}
const watchless = (t: number): boolean => hash(t, 9) % 3 !== 0;
const ord = (n: number): string => ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'][n] ?? `${n}th`;
function wasBehind(ev: readonly MatchEvent[], upto: number, side: Side): boolean {
  const s = [0, 0]; let led = false;
  for (let i = 0; i < upto; i++) { const e = ev[i]!; if (e.kind === 'goal' || e.kind === 'ownGoal') s[e.side]!++; if (s[side]! > s[1 - side]!) led = true; }
  return !led;
}
function yellowWhy(e: MatchEvent, who: string, temper: number): string {
  if (e.note && !/^(foul|box)$/.test(e.note)) return `${who} is booked for ${e.note}.`;
  return temper > 0.68 ? `${who} goes in the book. That temper again.` : pickAt(e.t, 1, [`${who} goes into the book.`, `Yellow card for ${who}. He was late.`]);
}
