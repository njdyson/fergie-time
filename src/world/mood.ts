/** How one of mine feels about things, in words. It goes by what he knows: his minutes, his form and his contract. */
import type { Player } from './player.ts';
import { willNotTalk } from './market.ts';
import type { World } from './types.ts';
import { feelsAbout } from './voice.ts';
import { seasonTotal } from './week.ts';

export interface Mood { head: string; tone: 'good' | 'warn' | 'bad' | ''; say: string[] }
/** Matches before his share of the minutes means anything. */
const SOON = 3;

export function moodOf(w: World, p: Player): Mood {
  const ours = w.fixtures.filter((f) => f.score && (f.home === w.me || f.away === w.me)).length, t = seasonTotal(p, w.season), share = ours ? t.mins / (90 * ours) : 1, say: string[] = [];
  // he can also be put out by a run of defeats, or by a move that was turned down
  const sits = ours >= SOON && share < 0.6;
  const [head, tone]: [string, Mood['tone']] = p.unhappy ? ['He wants to leave', 'bad'] : p.content < 0.35 ? [sits ? 'He wants more first team football' : 'He is not happy at the club', 'warn'] : p.content < 0.48 ? [sits ? 'He would like to play more' : 'He has been happier', 'warn'] : feelsAbout(p, w).some((x) => x.tone === 'bad') ? ['He is not himself at the moment', 'warn'] : p.content < 0.7 ? ['He is settled at the club', ''] : ['He is happy at the club', 'good'];
  if (p.unhappy) say.push(willNotTalk(p) ? 'He has had enough. Only regular football is likely to change his mind now.' : 'He has not closed the door. Regular football or a new contract could still change his mind.');
  say.push(...feelsAbout(p, w).map((x) => `${x.text}.`));
  if (ours) say.push(t.apps ? `He has played in ${t.apps} of our ${ours} ${ours === 1 ? 'match' : 'matches'} this season, ${Math.round(100 * Math.min(1, share))}% of the minutes.` : `He has not played in any of our ${ours === 1 ? 'matches' : `${ours} matches`} this season.`);
  if (p.injury > 0) say.push('He is injured, so he does not expect to play yet.');
  if (p.morale > 0.25) say.push('He is full of confidence.'); else if (p.morale < -0.2) say.push('His confidence is low.');
  if (p.contract <= 1) say.push('His contract ends this summer, and then he can leave for nothing.');
  if (p.listed) say.push('He knows he is up for sale.');
  return { head, tone, say };
}
