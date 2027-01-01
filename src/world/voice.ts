/** What a player remembers, as a fact, and how he would put it himself. The built-in lines, for anybody without a key. */
import { feelings, lean, MEANS, onHisMind, type About, type Happening, type Memory } from './character.ts';
import { lot, type Player } from './player.ts';
import { aJob } from './places.ts';
import type { Pos } from '../engine/types.ts';

const times = (n: number): string => ['', 'once', 'twice', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? 'more than ten';
/** What happened, for the list on his page. */
export function fact(m: Memory): string {
  const x = m.x ?? '', n = m.n ?? 0;
  const say: Record<Happening, string> = {
    left: x.startsWith('the ') ? `Left out of ${x}` : `Dropped for the match against ${x}`, frozen: `Not used for ${times(n)} matches`, place: `Played as ${aJob((x || 'CM') as Pos)} for ${times(n)} matches running`, early: `Taken off early against ${x}`,
    back: 'Back in the side', fit: 'Back after a long injury', debut: `Given his debut against ${x}`, first: `His first goal for us, against ${x}`, hat: `A hat-trick against ${x}`, star: `Man of the match against ${x}`, red: `Sent off against ${x}`,
    losing: 'Four defeats in a row', winning: 'Five wins in a row', trophy: `Won the ${x}`, up: 'Promoted', down: 'Relegated', deal: 'Signed a new contract', waiting: 'No new contract offered, and his is running out',
    listed: 'Put up for sale', blocked: `His move to ${x} was turned down`, rival: `${x} signed for his position`, friend: `His friend ${x} left`,
  };
  return say[m.k];
}
/** The same as a sentence from the staff. */
export const meant = (m: Memory): string => ({
  left: `He did not expect to be ${m.x?.startsWith('the ') ? `left out of ${m.x}` : 'dropped'}.`, frozen: `He has not been used for ${times(m.n ?? 5)} matches.`, place: `He does not like being ${aJob((m.x || 'CM') as Pos)}.`, early: 'He did not like being taken off so early.',
  waiting: 'His contract is running out and nobody has offered him a new one.',
} as Partial<Record<Happening, string>>)[m.k] ?? `${fact(m)}.`;

/** In his words: when it hurt, when he let it pass, and when it pleased him. Two of each where it comes up most. */
const LINES: Record<Happening, { bad?: string[]; mild?: string[]; good?: string[] }> = {
  left: { bad: ['I did not deserve to be dropped, and I have not forgotten it.', 'I played every week and then I was out. Nobody has given me a good reason.'], mild: ['I was not pleased to be left out, but the manager picks the team.', 'Being dropped stings. I will have to win my place back.'] },
  frozen: { bad: ['I train all week and then I watch. I did not come here for that.', 'I might as well not be here on a matchday.'], mild: ['I want to play, but I can wait for my chance.', 'I keep working. My turn will come.'] },
  place: { bad: ['That is not my position, and everybody knows it.', 'Every week I look at the team sheet and I am in the wrong place.'], mild: ['It is not my position, but I will do the job I am given.'], good: ['It is not my position, but I am learning a lot and enjoying it.', 'I see the game differently from there. If it helps us win, good.'] },
  early: { bad: ['Taken off before the hour. I was furious.'], mild: ['I would have liked longer out there.'] },
  back: { good: ['It feels good to be back in the side.', 'I waited for that chance and I mean to keep it.'] },
  fit: { good: ['After all that time out, just playing is a joy.'] },
  debut: { good: ['The manager gave me my first match. I will not forget that.'] },
  first: { good: ['I can still see my first goal for this club.'] },
  hat: { good: ['Three goals in one match. I still have the ball at home.'] },
  star: { good: ['I am playing well and I know it.'] },
  red: { bad: ['I let everybody down when I was sent off.'], mild: ['The red card is done. I have moved on.'] },
  losing: { bad: ['I cannot stand losing like this. Something has to change.'], mild: ['It is a bad run, but we will come out of it.'] },
  winning: { good: ['You can feel it in the dressing room. We think we can beat anybody.'] },
  trophy: { good: ['We won something together. Nobody can take that away.'] },
  up: { good: ['Going up with this club is the best thing I have done.'] },
  down: { bad: ['I did not sign up to play in the division below.'], mild: ['We went down together and I want to help put it right.'] },
  deal: { good: ['They showed they wanted me, and I was happy to sign.'] },
  waiting: { bad: ['My contract is nearly up and nobody has said a word. That tells me plenty.'], mild: ['I would like to know where I stand with my contract.'] },
  listed: { bad: ['They put me up for sale. After that, what am I supposed to think?'], mild: ['I am up for sale. That is football, and a move might suit me.'] },
  blocked: { bad: ['That was my chance of a bigger club and I was not allowed to take it.'], mild: ['I would have liked to hear what they had to say.'], good: ['They turned the offer down because they want me here. I like that.'] },
  rival: { bad: ['They have bought somebody for my place. Nobody told me why.'], mild: ['There is a new man for my place. I will have to be better than him.'], good: ['A new man in my position will push me, and I like that.'] },
  friend: { bad: ['My best mate here was let go. The place is not the same.'], mild: ['I miss having him around, but that is the job.'] },
};
/** How one memory sounds from him. */
export function aside(p: Player, m: Memory): string {
  const of = LINES[m.k], set = ((m.v <= -0.3 ? of.bad : m.v >= 0.15 ? of.good : undefined) ?? of.mild ?? of.bad ?? of.good)!;
  return set[Math.floor(lot(p, `line${m.k}`) * set.length)]!;
}

/** His view of things, in a sentence or two. */
export function outlook(p: Player, now: { season: number; md: number }): string[] {
  const top = onHisMind(p, now), one = top[0], two = top.find((m) => m !== one && MEANS[m.k].about !== MEANS[one!.k].about);
  if (one) return [aside(p, one), ...(two ? [aside(p, two)] : [])];
  if (p.unhappy) return ['I think it is time for me to move on.'];
  if (p.content < 0.4) return [lean(p, 'patience') < 0 ? 'I am not playing the football I came here for, and I will not wait for ever.' : 'I would like to be playing more than I am.'];
  return [p.content > 0.68 ? 'I am happy here. I come in every morning and enjoy it.' : lean(p, 'ambition') > 0.3 ? 'No complaints. I want to see how far I can go.' : 'No complaints. I get on with my work.'];
}

const FEELS: Record<About, [string, string, string, string]> = {
  boss: ['He has lost faith in you', 'He has his doubts about you', 'He trusts you', 'He would do anything for you'],
  role: ['He hates the part he has been given', 'He is not happy with his part in the side', 'He likes his part in the side', 'He loves the part he plays'],
  club: ['He has had enough of how things are going here', 'He is worried about how things are going here', 'He likes how things are going here', 'He loves being at this club'],
};
/** What he feels strongly enough for anybody to notice. */
export function feelsAbout(p: Player, now: { season: number; md: number }): Array<{ text: string; tone: 'good' | 'warn' | 'bad' }> {
  const f = feelings(p, now);
  return (Object.keys(FEELS) as About[]).filter((a) => Math.abs(f[a]) >= 0.18).sort((a, b) => Math.abs(f[b]) - Math.abs(f[a])).map((a) => ({ text: FEELS[a][f[a] < -0.6 ? 0 : f[a] < 0 ? 1 : f[a] < 0.6 ? 2 : 3], tone: f[a] < -0.6 ? 'bad' : f[a] < 0 ? 'warn' : 'good' }));
}
