/**
 * Reading what the manager asked for, for anyone whose scouts have no key to talk with (src/talk/scout.ts does it when
 * they have) and for when nobody answers. Plain pattern matching: it finds the
 * position, the qualities a scout can judge and the limits, and it says which
 * parts it did not follow, so nobody is sent off on a guess.
 */
import type { Pos } from '../engine/types.ts';
import type { Nation } from './names.ts';
import { LOOKS, traitsFor, type Trait } from './seen.ts';
import type { Group } from './style.ts';

export interface Limits { /** oldest and youngest he may be */
  maxAge?: number; minAge?: number; fee?: number; wage?: number; tall?: number; /** no taller than this */ small?: number; /** from one of these countries */ nations?: Nation[]; foot?: -1 | 1; free?: boolean; sale?: boolean;
  /** good with either foot */ both?: boolean;
  /** his contract is nearly up */ ends?: boolean;
  /** a small part of what we have to spend, whatever that is */ cheap?: boolean;
  /** paid no more than most of our men */ modest?: boolean;
  /** better than the man we have */ better?: boolean;
  /** where he plays now */ league?: 'ours' | 'top' | 'lower';
  /** not a limit but a leaning: prefer men who cost less than others as good */ value?: boolean }
/** One position and what it needs. */
export interface Job { group: Group; pos: Pos[] | null; want: Trait[] }
export interface Wish {
  text: string;
  group: Group | null;
  /** one flank or the other, when he said so */
  pos: Pos[] | null;
  want: Trait[];
  limits: Limits;
  /** other positions that would do as well: "a left back or a left winger" */
  also?: Job[];
}
export interface Reading extends Wish {
  /** the manager named no qualities, so these are the scout's own idea of the job */
  assumed: boolean;
  /** asked for, but nobody can judge it from the stand */
  cannot: string[];
  /** words he made nothing of */
  lost: string[];
}

const PLACES: Array<[RegExp, Group, Pos[]?]> = [
  [/\b(goal ?keepers?|goalies?|keepers?|gk)\b/, 'GK'],
  [/\b(left ?(?:wing ?|full ?)?backs?|lb|lwb|number (?:three|3))\b/, 'FB', ['LB']], [/\b(right ?(?:wing ?|full ?)?backs?|rb|rwb|number (?:two|2))\b/, 'FB', ['RB']],
  [/\b(full(?: |-)?backs?|wing(?: |-)?backs?|fb|overlapping backs?)\b/, 'FB'],
  [/\b(cent(?:re|er|ral)(?: |-)?(?:halfs?|halves|backs?|defenders?)|cb|stoppers?|defenders?|number (?:five|5))\b/, 'CB'],
  [/\b((?:holding|defensive|deep|deep lying|sitting) (?:midfielders?|midfield player|playmakers?|mids?)|dm|cdm|anchor(?: ?man)?|ball(?: |-)winning midfielders?|(?:midfield )?destroyers?|in front of the (?:back (?:four|three|five|line)|defen[cs]e)|number (?:six|6))\b/, 'DM'],
  [/\b((?:attacking|advanced) (?:midfielders?|playmakers?|mids?)|am|cam|number (?:ten|10)|no\.? ?10|playmakers?|in the hole|(?:just )?(?:behind|off) (?:the|our|a) (?:strikers?|front (?:man|two)|forwards?))\b/, 'AM'],
  [/\b(left(?: |-)?wingers?|left mid(?:field(?:er)?)?|lw|lm|number (?:eleven|11))\b/, 'W', ['LW', 'LM']], [/\b(right(?: |-)?wingers?|right mid(?:field(?:er)?)?|rw|rm|number (?:seven|7))\b/, 'W', ['RW', 'RM']],
  [/\b(wingers?|wide (?:men|man|midfielders?|players?|forwards?)|inside forwards?)\b/, 'W'],
  [/\b(strikers?|cent(?:re|er)(?: |-)?forwards?|st|cf|forwards?|target m[ae]n|poachers?|attackers?|up front|front ?m[ae]n|false (?:nine|9)|number (?:nine|9)|no\.? ?9|goal ?scorers?)\b/, 'ST'],
  [/\b(box(?: |-)to(?: |-)box(?: midfielders?| players?)?|cent(?:re|ral|er) (?:midfielders?|midfield|mids?)|cm|midfielders?|(?:in )?(?:the )?middle of the park|number (?:eight|8))\b/, 'CM'],
];
/** Some job titles say what the man must do. */
const JOBS: Array<[RegExp, Trait[]]> = [
  [/\bbox(?: |-)to(?: |-)box\b/, ['upDown', 'lasts']], [/\b(playmakers?|number (?:ten|10)|no\.? ?10)\b/, ['creates']], [/\b(ball(?: |-)winning|stoppers?|anchor(?: ?man)?)\b/, ['wins']],
  [/\btarget m[ae]n\b/, ['air']], [/\bdestroyers?\b/, ['wins']], [/\bfalse (?:nine|9)\b/, ['creates', 'safe']], [/\b(poachers?|goal ?scorers?)\b/, ['chances']], [/\boverlapping\b/, ['upDown']], [/\bwing(?: |-)?backs?\b/, ['upDown']],
];
const ASKS: Array<[RegExp, Trait]> = [
  [/\b((?:good |great |lethal |natural )?finish(?:es|er|ing)?|clinical|deadly|lethal|prolific|accurate shoot(?:er|ing)|(?:puts?|tucks?) (?:them|it|his chances) away|takes? (?:his|their) chances)\b/, 'finishes'],
  [/\b(shot(?: |-)?stopp(?:er|ing)|sav(?:e|es|ing)(?: shots)?|stops? shots|reflexes)\b/, 'stops'],
  [/\b(accurate cross(?:es|er|ing)|cross(?:es)? (?:accurately|well)|good (?:crosses|crosser|crossing|delivery)|quality (?:crosses|crossing|delivery)|deliver(?:y|s|ies)?|picks? out (?:a |his )?(?:man|team-?mates?))\b/, 'delivers'],
  [/\b(up and down|up & down|get(?:s|ting)? (?:up|forward)(?: and (?:get )?back)?|gets? back|bombs? (?:on|forward)|overlaps?|both ways|end to end|marauding|support(?:s|ing)? the attack|track(?:s|ing)? back)\b/, 'upDown'],
  [/\b((?:not|never|doesn'?t|don'?t|won'?t|without) (?:get )?tir(?:e|es|ing|ed)|all (?:game|match|day|afternoon)|(?:full |for )?(?:the )?(?:full |whole )?(?:90|ninety)(?: minutes?)?|stamina|engines?|whole (?:game|match)|last(?:s|ing)? (?:the |a )?(?:full |whole )?(?:90|ninety)(?: minutes?)?|last(?:s|ing)? the (?:game|match|distance|pace)|tireless|endurance|legs|(?:keeps?|never stops?) (?:going|running)|fit(?:ness)?|energy|energetic)\b/, 'lasts'],
  [/\b(quick(?:ly|er|est)?|fast(?:er|est)?|pac[ey]y?|rapid|speed(?:y)?|sprinter|lightning|not slow|isn'?t slow)\b/, 'quick'],
  [/\b(works? (?:hard|rate)|work(?:ing)?(?: |-)?rate|hard(?: |-)?work(?:ing|er)?|press(?:es|ing)?|graft(?:er|s|ing)?|runs? (?:a lot|all day|hard)|covers? (?:a lot of |the )?(?:ground|distance))\b/, 'works'],
  [/\b(tackl(?:e|es|er|ing)|wins? (?:the )?ball|ball(?: |-)?winner|wins? it back|defend(?:s|ing)?|defensively(?: solid| sound| strong)?|solid|tough|no nonsense|strong in the challenge)\b/, 'wins'],
  [/\b(reads? (?:the )?(?:game|play)|intercept(?:s|ions?|ing)?|anticipat(?:es?|ion)|positioning|cuts? out (?:passes|balls))\b/, 'reads'],
  [/\b(in the air|head(?:s|ers?|ing)(?: the ball)?|aerial(?:ly)?|win(?:s|ning)? headers)\b/, 'air'],
  [/\b(keeps? (?:hold of )?(?:the ball|it\b|possession)|safe on the ball|tidy|(?:good|comfortable|calm|composed) (?:on|with) the ball|pass(?:es|er|ing)?(?: well| accurately)?|(?:doesn'?t|never|don'?t) (?:loses?|gives?) (?:the ball|it)(?: away)?|technical(?:ly)?|good (?:with|at) (?:his|their) feet|good feet)\b/, 'safe'],
  [/\b(progressive|pass(?:es|ing)? (?:it )?forwards?|ball(?: |-)playing|break(?:s|ing)? (?:the )?lines?|(?:play|start|build)(?:s|ing)? (?:it |attacks )?(?:out )?from (?:the back|deep)|moves? (?:it|the ball) forward)\b/, 'forward'],
  [/\b(creat(?:e|es|ive|or|ing)(?: chances)?|(?:make|sets? up|making)s? (?:chances|goals)|assists?|killer (?:pass|ball)(?:es)?|key pass(?:es)?|through balls?|unlocks?(?: defen[cs]es| teams)?)\b/, 'creates'],
  [/\b(cross(?:es|er|ing)?|balls? into the box)\b/, 'crosses'],
  [/\b(beat(?:s|ing)? (?:a |his |their )?(?:man|men|players?|defenders?)|dribbl(?:e|es|er|ing)|takes? (?:people|men|players|defenders) on|tak(?:e|es|ing) on (?:people|men|players|defenders)|(?:go(?:es|ing)?|gets?|runs?) (?:past|at) (?:people|men|players|defenders|his man)|trick(?:y|s|ster)|skil(?:l)?ful|one on ones?)\b/, 'beats'],
  [/\b(carr(?:y|ies|ying)(?: the ball| it)?|runs? with (?:the ball|it)|driv(?:e|es|ing) (?:forward|at))\b/, 'carries'],
  [/\b(long (?:balls?|pass(?:es|ing|er)?|range pass(?:es|ing)?|kick(?:s|ing)?)|switch(?:es)?(?: the)? play|direct pass(?:es|ing)?)\b/, 'longBall'],
  [/\b((?:gets? )?(?:into )?(?:chances|good positions|in the box)|(?:scor(?:e|es|ing|er)|gets?)(?: us| lots of)? goals?|scor(?:es?|ing)|goals|goal ?scoring|goal(?: |-)?threat|eye for (?:a )?goal|(?:gets?|runs?|running|getting) in behind|movement)\b/, 'chances'],
  [/\b((?:shoot(?:s|ing)?|shots?|scor(?:e|es)|strikes?|goals) from (?:range|distance|outside|long range|anywhere)(?: the box)?|long(?: |-)(?:range )?shots?|long(?: |-)range (?:shoot(?:ing|er)|goals))\b/, 'farShot'],
  [/\b(disciplined|(?:doesn'?t|never|won'?t) (?:foul|get booked|get sent off)|clean(?: tackler)?|few fouls|no (?:cards|bookings))\b/, 'clean'],
  [/\b((?:good|comfortable|strong|confident) (?:with|on|at|under) (?:crosses|high balls)|claims?(?: crosses)?|comes? (?:out )?for (?:crosses|the ball)|commands?(?:ing)?(?: (?:his|the) (?:box|area))?|dominat(?:es|ing) (?:his|the) (?:box|area)|catch(?:es)? crosses)\b/, 'claims'],
];
const CANNOT: Array<[RegExp, string]> = [
  [/\b(loans?|loanees?|on loan|borrow)\b/, 'loans, because clubs here only buy and sell'],
  [/\b(sweeper)\b/, 'how well a keeper sweeps up behind his defence'],
  [/\b(vision)\b/, 'vision, though he can count the chances a man makes'],
  [/\b(leader(?:ship)?|captain|character|personality|attitude|mentality|professional|loyal|temperament|bottle|(?<!ball )winner)\b/, 'character, which shows on the training ground and not from the stand'],
  [/\b(injur(?:y|ies|ed)(?:(?: |-)(?:prone|free))?|never injured)\b/, 'who will stay free of injury'],
  [/\b(potential|get better|improve|develop|sell on|resale)\b/, 'how good he will become from matches alone. His profile gives a rough idea'],
  [/\b(strong(?:er)?|strength|physical(?:ly)?|powerful|holds? (?:it|the ball) up|hold(?: |-)up)\b/, 'strength on its own. Ask for headers or tackles won instead'],
];
/** What the job usually needs, if he only named the position. */
export const NEEDS: Record<Group, Trait[]> = { GK: ['stops', 'claims'], CB: ['wins', 'air'], FB: ['upDown', 'wins'], DM: ['wins', 'safe'], CM: ['safe', 'forward'], AM: ['creates', 'chances'], W: ['beats', 'creates'], ST: ['chances', 'finishes'] };

const FILLER = new Set(('a an the and or but we i you us our he him his they them their it its who that this which some someone somebody man men lad boy guy player players footballer need needs needed want wants wanted would like looking look for find get gets got me my can could should must will be is are was has have had with to of in on at from by up down as so very really quite pretty more most much many lot lots plenty also too then if not no do does just please good great decent better best new another real proper kind sort type side team squad club line touchline flank wing byline pitch game match play plays playing able well around about over under than per week year years old age aged fee cost costs price worth million budget any one two here there when while during late early long time ideally preferably maybe perhaps hopefully especially both ball all every always still even only out off back forward around into through without scout signing sign buy bring first eleven starter start put give gives make makes sure enough bit little whose asap now soon away fashioned old-fashioned proven costing minutes season fill sits sitting second cover covers backup understudy replacement replace rotation option options short currently current instead us earning earns paid paying spend spending within possible somewhere something anyone anybody nobody front middle left-over lads that\'s who\'s he\'s i\'d we\'re').split(' '));

const cut = (s: string, re: RegExp): string => s.replace(new RegExp(re.source, 'g'), ' ~ ');
const DIGITS: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', fifteen: '15', twenty: '20', thirty: '30', forty: '40', fifty: '50' };
/** The same words however they were typed: no hyphens inside words, and sums of money in figures. */
const plainly = (t: string): string => ` ${t.toLowerCase().replace(/[’‘]/g, "'").replace(/[–—]/g, '-').replace(/[()]/g, ' , ').replace(/\s+/g, ' ')} `
  .replace(/([a-z])-(?=[a-z])/g, '$1 ')
  .replace(/\bhalf a mil(?:lion)?\b/g, '0.5m').replace(/\b(?:a )?(?:couple of|few) mil(?:lion)?\b/g, (x) => (x.includes('few') ? '3m' : '2m')).replace(/\b(?:a|one) mil(?:lion)? and a half\b/g, '1.5m').replace(/\ba mil(?:lion)?\b/g, '1m')
  .replace(new RegExp(`\\b(${Object.keys(DIGITS).join('|')}) (?=mil|million|grand|thousand|k\\b)`, 'g'), (_, n: string) => `${DIGITS[n]} `).replace(/ ?\bgrand\b/g, 'k')
  // "a left or right back" is a full back, from either side
  .replace(/\b(left|right)(?: ?(?:full )?back| ?wingers?)?(?: ?(?:or|and) ?| ?\/ ?)(?:a )?(left|right) ?(?:full )?(back|winger|wing|midfielder)s?\b/g, (x, a: string, b: string, what: string) => (a === b ? x : ` ${what === 'back' ? 'full back' : 'winger'} on either side `));
const IDLE = /\b(?:(?:don'?t|doesn'?t|do not|does not|not) (?:need|have to|want|care|mind|matter|bother|worry|fuss)(?:ed)?|not (?:bothered|fussed|worried)|never mind|no need|regardless|even if|less important)\b/;
const NO = "(?:no(?:t|body|one)?|never|n't|without)";
const MAX = "(?:under|below|less than|up to|no more than|not more than|more than|over|max(?:imum)?(?: of)?|at most|about|around|roughly|for|cost(?:s|ing)?|budget(?: of| is)?|between|from)";
const AFTER = '(?: (?:max(?:imum)?|tops|or (?:less|under|below)))?';
const NUM = '(\\d[\\d,]*(?:\\.\\d+)?)';
const re = (t: string): RegExp => new RegExp(t);

const flank = (g: Group | null, left: boolean): Pos[] | null => (g === 'FB' ? [left ? 'LB' : 'RB'] : g === 'W' ? (left ? ['LW', 'LM'] : ['RW', 'RM']) : null);
/** What he is after, by the words the scout knows. "A left back or a winger" is two positions, and so is "a left sided player". */
export function readBrief(text: string): Reading {
  const s = plainly(text), one = readOne(text), two = (a: Reading, b: Reading): Reading => {
    const left = (a.pos ?? b.pos)?.[0]?.[0];
    if (left) for (const x of [a, b]) x.pos ??= flank(x.group, left === 'L');
    return { ...a, text: text.trim(), assumed: a.assumed && b.assumed, cannot: a.cannot.filter((x) => b.cannot.includes(x)), lost: a.lost.filter((x) => b.lost.includes(x)), also: [{ group: b.group!, pos: b.pos, want: b.want }] };
  };
  if (!one.group) {
    const side = /\b(left|right)(?: hand)?(?: side)?d? (?:player|man|one)\b|\b(?:player|man|someone|somebody|one)(?: who)?(?: (?:can|could))?(?: plays?)?(?: (?:on|for|down))? (?:the |our )?(left|right)(?: (?:hand )?(?:side|flank))?\b/.exec(s), way = side?.[1] ?? side?.[2];
    return side ? two(readOne(s.replace(side[0], `${way} back`)), readOne(s.replace(side[0], `${way} winger`))) : one;
  }
  const at = PLACES.map(([r]) => r.exec(s)).filter((m) => m !== null).map((m) => ({ from: m.index, to: m.index + m[0].length })).sort((x, y) => x.from - y.from || y.to - x.to);
  const first = at[0], next = first && at.find((x) => x.from >= first.to && /^,? ?(?:or|\/)(?: (?:maybe|even|possibly|perhaps))?(?: an?)? ?$/.test(s.slice(first.to, x.from).trim().concat(' ')));
  if (!first || !next) return one;
  const a = readOne(s.slice(0, first.to) + s.slice(next.to)), b = readOne(s.slice(0, first.from) + s.slice(next.from));
  return a.group && b.group && a.group !== b.group ? two(a, b) : one;
}
function readOne(text: string): Reading {
  const out: Reading = { text: text.trim(), group: null, pos: null, want: [], limits: {}, assumed: false, cannot: [], lost: [] };
  const clauses = plainly(text).split(/(?:[,.;:!?()]+(?=\s)|\bbut\b|\bthough\b|\balthough\b)/), placed = (c: string): boolean => PLACES.some(([p]) => p.test(c));
  // what we have already, or what does not matter, is not what he is asking for
  const ours = /^ *(?:and |as |because |since |now )?(?:our|my|we have|we've (?:got|already)|we already)\b/;
  const meant = clauses.filter((c, i) => !(IDLE.test(c) && !/\d/.test(c)) && !(ours.test(c) && placed(c) && clauses.some((d, j) => j !== i && !ours.test(d) && placed(d))));
  let s = ` ${meant.join(' , ')} `;
  if (!placed(s)) s = ` ${clauses.join(' , ')} `;
  // money and age first, while the numbers are still attached to their words
  const L = out.limits, take = (r: RegExp, f: (m: RegExpExecArray) => void): void => { const m = r.exec(s); if (m) { f(m); s = cut(s, r); } };
  const num = (n: string): number => Number(n.replace(/,/g, ''));
  const cash = (n: string, unit: string | undefined): number => Math.round(num(n) * (/^m/.test(unit ?? '') ? 1000 : /^(k|th)/.test(unit ?? '') ? 1 : num(n) >= 1000 ? 0.001 : 1000));
  const metres = (m: RegExpExecArray): number => (m[1] ?? m[2] ? Number(m[1] ?? m[2]) : m[3] ? Number(m[3]) / 100 : Math.round(Number(m[4]) * 30.48 + Number(m[5] ?? 0) * 2.54) / 100);
  take(/\b(?:(?:over|above|at least|taller than|minimum|around|about) )?(?:(?<![£\d.] ?)(1\.[6-9]\d) ?m(?:etres?)?(?! (?:max|tops|or less))|(1\.[6-9]) ?m(?:etres?)?(?= (?:tall|or (?:taller|above|over)))|(1[6-9]\d|20\d) ?cms?|([56]) ?(?:ft|foot|feet|')(?: ?(\d\d?)(?: ?(?:ins?|inches|"))?)?)(?: (?:or (?:taller|over|above|more)|plus|tall))*(?![\w])/, (m) => { L.tall = metres(m); });
  take(re(`(?:\\b${MAX} )?£? ?${NUM} ?(k|thousand)? ?(?:(?:a|per|\\/) ?(?:week|wk|w)|p\\.?\\/?w\\.?)\\b(?: wages?| in wages)?${AFTER}`), (m) => { const v = num(m[1]!); L.wage = Math.round(m[2] ? v : v >= 1000 ? v / 1000 : v); });
  // a range is as good as its top end
  take(re(`(?:\\b${MAX} )?£? ?${NUM} ?(?:million|mil|m|k|thousand)? ?(?:to|-|and) ?£? ?${NUM} ?(million|mil|m|k|thousand)\\b`), (m) => { L.fee = cash(m[2]!, m[3]); });
  take(re(`(?:\\b${MAX} )?£ ?${NUM} ?(million|mil|m|k|thousand)?\\b${AFTER}`), (m) => { L.fee = cash(m[1]!, m[2]); });
  take(re(`(?:\\b${MAX} )?\\b${NUM} ?(million|mil|m|k|thousand)\\b${AFTER}`), (m) => { L.fee = cash(m[1]!, m[2]); });
  take(re(`(?:\\b${MAX} )?\\b(\\d{2,3}(?:,?\\d{3})+)\\b${AFTER}`), (m) => { L.fee = cash(m[1]!, undefined); });
  take(/\b(?:aged? )?(?:between )?(\d\d) ?(?:to|-|and) ?(\d\d)(?: years? old)?\b/, (m) => { L.minAge = Number(m[1]); L.maxAge = Number(m[2]); });
  take(/\b(?:in )?(?:his|their|the) (?:(early|mid|late)(?: to (mid|late))?[ -])?(twenties|20s|20's|thirties|30s|30's)\b/, (m) => {
    const d = /^t?(?:w|2)/.test(m[3]!) ? 20 : 30, at = (x: string | undefined): [number, number] => (x === 'early' ? [0, 3] : x === 'mid' ? [4, 6] : x === 'late' ? [7, 9] : [0, 9]), a = at(m[1]), b = m[2] ? at(m[2]) : a;
    L.minAge = d + a[0]; L.maxAge = d + b[1];
  });
  take(/\b(?:in|at|approaching|coming into) (?:his|their|the) (?:prime|peak)\b/, () => { L.minAge ??= 24; L.maxAge ??= 29; });
  take(re(`${NO}(?: [a-z]+){0,4}? (?:older than|over|above|past) (?:the age of )?(\\d\\d)\\b(?: years? old)?`), (m) => { L.maxAge = Number(m[1]); });
  take(re(`${NO}(?: [a-z]+){0,4}? (?:younger than|under|below) (?:the age of )?(\\d\\d)\\b(?: years? old)?`), (m) => { L.minAge = Number(m[1]); });
  take(/\b(?:under|u)[ -]?(1[7-9]|2[13])s\b|\bu[ -]?(\d\d)\b|\bunder-(\d\d)\b/, (m) => { L.maxAge = Number(m[1] ?? m[2] ?? m[3]); });
  take(/\b(?:under|below|younger than|less than) (?:the age of )?(\d\d)\b(?: years? old)?/, (m) => { L.maxAge = Number(m[1]) - 1; });
  take(/\b(?:(?:at most|up to|max(?:imum)?(?: age)?(?: of)?) (\d\d)|(\d\d)(?: years? old)? (?:(?:or|and) (?:under|younger|below)|max(?:imum)?|tops|at most))\b(?: years? old)?/, (m) => { L.maxAge = Number(m[1] ?? m[2]); });
  take(/\b(?:over|older than|above) (?:the age of )?(\d\d)\b(?! (?:minutes?|goals?|games?|matches|caps))/, (m) => { L.minAge = Number(m[1]) + 1; });
  take(/\b(?:(?:at least|min(?:imum)?(?: age)?(?: of)?) (\d\d)|(\d\d)(?: years? old)? (?:or|and) (?:over|older|above|up)|(\d\d) ?\+)(?: years? old)?(?!\w)/, (m) => { L.minAge = Number(m[1] ?? m[2] ?? m[3]); });
  take(/\b(?:around|about|roughly|near(?:ly)?) (\d\d)\b(?! minutes?)(?: years? old)?/, (m) => { L.minAge = Number(m[1]) - 2; L.maxAge = Number(m[1]) + 2; });
  take(/\b(?:aged? )?(\d\d) years? olds?\b|\baged (\d\d)\b/, (m) => { L.minAge = L.maxAge = Number(m[1] ?? m[2]); });
  take(/\b(teenagers?|teens)\b/, () => { L.maxAge ??= 19; });
  take(/\b(young(?:ster|er)?s?|prospects?|kids?)\b/, () => { L.maxAge ??= 22; });
  take(/\b((?:plenty of |lots of |some )?experienced?|veterans?|old head|senior)\b/, () => { L.minAge ??= 28; });
  take(/\b((?:(?:his|whose|the) )?contract (?:is |has )?(?:nearly |almost )?(?:running (?:out|down)|expiring|ending|up|(?:a|one|1) year left)|(?:with )?(?:only |just )?(?:a|one|1|(?:his |the )?(?:last|final)) year (?:left )?(?:on|of|in) (?:his|their|the) (?:contract|deal)|(?:expiring|short) (?:contract|deal)|running down (?:his|their) (?:contract|deal)|out of contract (?:soon|(?:next|this|in the) summer))\b/, () => { L.ends = true; });
  take(/\b(free (?:agents?|transfers?)|on a free|for free|for nothing|out of contract|without a club)\b/, () => { L.free = true; });
  take(/\b((?:transfer(?: |-)?)?listed|(?:who(?:'s| is)? )?(?:up )?for sale|available|gettable|unhappy(?: at (?:his|their) club)?|unsettled|wants? (?:to leave|to move|away|out|a move))\b/, () => { L.sale = true; });
  take(/\b((?:on |with )?(?:low|modest|small|cheap|sensible|reasonable) (?:wages?|pay|salary)|(?:not|won't|doesn't|isn't) (?:want |on |be on |need |ask for )?(?:big|high|huge|silly|massive) (?:wages?|money|pay)|low earners?|wages? (?:that |which )?(?:aren't|isn't|are not|is not) (?:too |very )?(?:big|high|huge|silly|massive))\b/, () => { L.modest = true; });
  take(/\b((?:(?:who|that|he) )?(?:is |are |'s )?(?:good|great|decent|real|excellent|best|the best|a good|for)? ?(?:value(?: for (?:the |our |my )?money)?|bang for (?:your|our|my|the) buck)|bargains?|a steal|(?:won't|not|doesn't|wouldn't|without) (?:break(?:ing)?|cost) the bank|(?:won't|not|doesn't|wouldn't) cost (?:too much|a lot|much|the earth|a fortune|a bomb)|(?:reasonabl[ey]|sensibl[ey]|fairly|well|nicely) priced?|(?:at |for )?(?:a )?(?:reasonable|sensible|fair|good) (?:price|fee|money|cost|deal)|(?:not|isn't|nothing) (?:too |very |that |so |overly )?(?:expensive|pricey|dear|costly)|under(?:priced|valued)|worth the money)\b/, () => { L.value = true; });
  take(/\b(cheap(?:ly|er|est)?|inexpensive|low cost|for peanuts|(?:for )?next to nothing|(?:for )?a small fee|on a (?:tight |small |low |shoestring )?budget|(?:not much|little) money)\b/, () => { if (L.fee === undefined) L.cheap = true; });
  // everyone he looks at can be afforded already
  take(/\b(afford(?:able)?|(?:with)?in (?:our |the |my )?(?:budget|price range|means)|(?:we )?(?:can|could) (?:actually )?afford)\b/, () => {});
  take(/\b((?:an )?(?:upgrade|improvement)(?: on| for)?|(?:(?:who|that|he|to) )?(?:would |will |can |could )?(?:fits? straight in(?:to (?:the|our) (?:team|side))?(?:,? and|,)? ?)?(?:improves?|walks? into|goes straight into|gets? into) (?:the|our) (?:first )?(?:team|side|eleven|xi)|fits? straight in(?:to (?:the|our) (?:team|side))?|(?:better|stronger) than (?:what|the one|the man|who|our|my|the)(?: (?:we have|we've got))?)\b/, () => { L.better = true; });
  take(/\b((?:in|from) (?:our|this|the same) (?:own )?(?:league|division))\b/, () => { L.league = 'ours'; });
  take(/\b((?:in |from )?(?:the )?(?:lower (?:leagues?|divisions?)|second division|(?:league|division) below|second tier))\b/, () => { L.league = 'lower'; });
  take(/\b((?:in |from )?(?:the )?(?:top (?:flight|division|league|tier)|first division|(?:league|division) above|higher (?:league|division)))\b/, () => { L.league = 'top'; });
  take(/\b(tall|big(?! (?:engine|heart|game|match|lungs|personality|character|name))|giant|towering|height)\b/, () => { L.tall ??= 1.85; });
  take(/\b((?:two|both|either)(?: |-)?foot(?:ed)?|both feet|either foot|ambidextrous)\b/, () => { L.both = true; });
  take(/\bleft(?: |-)?foot(?:ed|er)?\b/, () => { L.foot = -1; });
  take(/\bright(?: |-)?foot(?:ed|er)?\b/, () => { L.foot = 1; });
  take(/\bright (?:now|away)\b|\bthe right (?=man|player|one|age|sort|type|kind|price|person|fit)/, () => {});
  // the side, unless it is part of the job's name: "left back" stays whole
  let side: 'left' | 'right' | null = null, either = false;
  take(/\b(?:(?:on|for|from|down|play(?:s|ing)?|at|operate|used?) )?(?:the )?(?:either|both) (?:the )?(?:sides?|flanks?|wings?)\b/, () => { either = true; });
  // the first job he names is the one he wants filled
  const found = PLACES.map(([r, g, pos], i) => ({ r, g, pos, i, m: r.exec(s) })).filter((x) => x.m).sort((a, b) => a.m!.index - b.m!.index || b.m![0].length - a.m![0].length || a.i - b.i);
  const behind = found.find((x) => x.g === 'AM' && /(?:behind|off) /.test(x.m![0])), job = behind && found[0]!.g !== 'DM' ? behind : found[0];
  if (job) {
    out.group = job.g; out.pos = job.pos ?? null;
    for (const [r, ks] of JOBS) if (r.test(s)) for (const k of ks) if (!out.want.includes(k)) out.want.push(k);
    s = cut(s, job.r);
  }
  take(/\b(?:(?:on|for|from|down|along|at|to|up) )?(?:the |our )?(left|right)(?: (?:hand side|handed|hand|sided?|flank|wing|channel))(?: of (?:the )?(?:pitch|defen[cs]e|midfield|attack))?\b|\b(?:on|from|down|for) (?:the|our) (left|right)\b(?: of (?:the |our )?(?:defen[cs]e|midfield|attack))?|\b(?:can |to )?plays? (left|right)\b|(?:^|,) *(left|right) *(?=,|$)/, (m) => { side = (m[1] ?? m[2] ?? m[3] ?? m[4]) as 'left' | 'right'; if (!out.group) out.group = /defen/.test(m[0]) ? 'FB' : /wing|flank|midfield|attack/.test(m[0]) ? 'W' : null; });
  if (!side && out.group && !out.pos) take(/\b(left|right)(?= *~)/, (m) => { side = m[1] as 'left' | 'right'; });
  if (side && out.group) {
    const named = job?.m![0] ?? '';
    // a right sided defender is a full back, and a right sided midfielder or forward plays wide
    if (/^defenders?$/.test(named)) out.group = 'FB';
    else if (/^(?:midfielders?|attackers?|forwards?)$/.test(named)) out.group = 'W';
    const left = side === 'left';
    // a right winger who can also play on the left: only the side he named first is looked for
    if (out.pos && (out.pos[0]![0] === 'L') !== left) out.lost.push(`on the ${side}`);
    if (out.group === 'FB') out.pos ??= [left ? 'LB' : 'RB'];
    else if (out.group === 'W') out.pos ??= left ? ['LW', 'LM'] : ['RW', 'RM'];
    else if (out.group === 'GK' || out.group === 'ST') out.lost.push(`${side} side`);
    // in the middle it is the foot that makes a side his
    else L.foot ??= left ? -1 : 1;
  }
  if (either) out.pos = null;
  // one thought at a time, so that "he does not need to be quick" is not heard as "quick"
  for (const part of s.split(/[,.;:!?]/)) {
    let c = ` ${part.trim()} `;
    if (IDLE.test(c)) continue;
    for (const [re, why] of CANNOT) if (re.test(c)) { if (!out.cannot.includes(why)) out.cannot.push(why); c = cut(c, re); }
    // the longer phrases first: "shoots from range" is not "scores", "long passing" is not "passing"
    for (const k of ['claims', 'finishes', 'delivers', 'farShot', 'longBall', 'forward', 'lasts', 'upDown', ...ASKS.map((a) => a[1])] as Trait[]) for (const [re, key] of ASKS) {
      if (key !== k || !re.test(c)) continue;
      if (!out.want.includes(key)) out.want.push(key);
      c = cut(c, re);
    }
    const words = c.replace(/[^a-z' ~-]/g, ' ').split(/[ ~]+/).filter((x) => x.length > 2 && !FILLER.has(x));
    if (words.length) out.lost.push(words.join(' '));
  }
  // in the order he said them, so the first thing he asked for comes first in the report
  const said = plainly(text), at = (k: Trait): number => Math.min(...ASKS.filter((a) => a[1] === k).map((a) => { const i = said.search(a[0]); return i < 0 ? 999 : i; }));
  out.want.sort((a, b) => at(a) - at(b));
  if (out.group) {
    const can = traitsFor(out.group), turn = (from: Trait, to: Trait): void => { const i = out.want.indexOf(from); if (i >= 0) { if (out.want.includes(to)) out.want.splice(i, 1); else out.want[i] = to; } };
    // a keeper does not put crosses in, he comes for them, and a centre half commands his box with his head
    if (out.group === 'GK') { turn('crosses', 'claims'); turn('delivers', 'claims'); } else if (out.group === 'CB') turn('claims', 'air');
    for (const k of out.want.filter((x) => !can.includes(x))) out.cannot.push(`"${LOOKS[k].name.toLowerCase()}" for that position`);
    out.want = out.want.filter((k) => can.includes(k));
    if (!out.want.length) { out.want = [...NEEDS[out.group]]; out.assumed = true; }
  }
  return out;
}
