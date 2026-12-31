/**
 * Reading what the manager asked for. Plain pattern matching: it finds the
 * position, the qualities a scout can judge and the limits, and it says which
 * parts it did not follow, so nobody is sent off on a guess.
 */
import type { Pos } from '../engine/types.ts';
import { LOOKS, traitsFor, type Trait } from './seen.ts';
import type { Group } from './style.ts';

export interface Limits { /** oldest and youngest he may be */
  maxAge?: number; minAge?: number; fee?: number; wage?: number; tall?: number; foot?: -1 | 1; free?: boolean; sale?: boolean }
export interface Wish {
  text: string;
  group: Group | null;
  /** one flank or the other, when he said so */
  pos: Pos[] | null;
  want: Trait[];
  limits: Limits;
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
  [/\b(left(?: |-)?(?:wing ?|full ?)?backs?|lb|lwb)\b/, 'FB', ['LB']], [/\b(right(?: |-)?(?:wing ?|full ?)?backs?|rb|rwb)\b/, 'FB', ['RB']],
  [/\b(full(?: |-)?backs?|wing(?: |-)?backs?|fb|overlapping backs?)\b/, 'FB'],
  [/\b(cent(?:re|er|ral)(?: |-)?(?:halfs?|halves|backs?|defenders?)|cb|stoppers?|defenders?)\b/, 'CB'],
  [/\b((?:holding|defensive|deep|deep lying|sitting) (?:midfielders?|midfield player|playmakers?|mids?)|dm|cdm|anchor(?: ?man)?|ball(?: |-)winning midfielders?|number (?:six|6))\b/, 'DM'],
  [/\b((?:attacking|advanced) (?:midfielders?|playmakers?|mids?)|am|cam|number (?:ten|10)|no\.? ?10|playmakers?)\b/, 'AM'],
  [/\b(left(?: |-)?wingers?|left mid(?:field(?:er)?)?|lw|lm)\b/, 'W', ['LW', 'LM']], [/\b(right(?: |-)?wingers?|right mid(?:field(?:er)?)?|rw|rm)\b/, 'W', ['RW', 'RM']],
  [/\b(wingers?|wide (?:men|man|midfielders?|players?|forwards?)|inside forwards?)\b/, 'W'],
  [/\b(strikers?|cent(?:re|er)(?: |-)?forwards?|st|cf|forwards?|target m[ae]n|poachers?|number (?:nine|9)|no\.? ?9|goal ?scorers?)\b/, 'ST'],
  [/\b(box(?: |-)to(?: |-)box(?: midfielders?| players?)?|cent(?:re|ral|er) (?:midfielders?|mids?)|cm|midfielders?|number (?:eight|8))\b/, 'CM'],
];
/** Some job titles say what the man must do. */
const JOBS: Array<[RegExp, Trait[]]> = [
  [/\bbox(?: |-)to(?: |-)box\b/, ['upDown', 'lasts']], [/\b(playmakers?|number (?:ten|10)|no\.? ?10)\b/, ['creates']], [/\b(ball(?: |-)winning|stoppers?|anchor(?: ?man)?)\b/, ['wins']],
  [/\btarget m[ae]n\b/, ['air']], [/\b(poachers?|goal ?scorers?)\b/, ['chances']], [/\boverlapping\b/, ['upDown']], [/\bwing(?: |-)?backs?\b/, ['upDown']],
];
const ASKS: Array<[RegExp, Trait]> = [
  [/\b((?:good |great |lethal |natural )?finish(?:es|er|ing)?|clinical|deadly|lethal|prolific|accurate shoot(?:er|ing)|(?:puts?|tucks?) (?:them|it|his chances) away|takes? (?:his|their) chances)\b/, 'finishes'],
  [/\b(shot(?: |-)?stopp(?:er|ing)|sav(?:e|es|ing)(?: shots)?|stops? shots|reflexes)\b/, 'stops'],
  [/\b(accurate cross(?:es|er|ing)|cross(?:es)? (?:accurately|well)|good (?:crosses|crosser|crossing|delivery)|quality (?:crosses|crossing|delivery)|deliver(?:y|s|ies)?|picks? out (?:a |his )?(?:man|team-?mates?))\b/, 'delivers'],
  [/\b(up and down|up & down|get(?:s|ting)? (?:up|forward)(?: and (?:get )?back)?|gets? back|bombs? (?:on|forward)|overlaps?|both ways|end to end|marauding|support(?:s|ing)? the attack|track(?:s|ing)? back)\b/, 'upDown'],
  [/\b((?:not|never|doesn'?t|don'?t|won'?t|without) (?:get )?tir(?:e|es|ing|ed)|all (?:game|match|day|afternoon)|(?:full |for )?(?:the )?(?:full |whole )?(?:90|ninety)(?: minutes?)?|stamina|engines?|whole (?:game|match)|last(?:s|ing)? the (?:game|match|distance|pace)|tireless|endurance|legs|keeps? (?:going|running)|fit(?:ness)?|energy|energetic)\b/, 'lasts'],
  [/\b(quick(?:ly|er|est)?|fast(?:er|est)?|pac[ey]y?|rapid|speed(?:y)?|sprinter|lightning|not slow|isn'?t slow)\b/, 'quick'],
  [/\b(works? (?:hard|rate)|work(?:ing)?(?: |-)?rate|hard(?: |-)?work(?:ing|er)?|press(?:es|ing)?|graft(?:er|s|ing)?|runs? (?:a lot|all day|hard)|covers? (?:a lot of |the )?(?:ground|distance))\b/, 'works'],
  [/\b(tackl(?:e|es|er|ing)|wins? (?:the )?ball|ball(?: |-)?winner|wins? it back|defend(?:s|ing)?|defensively(?: solid| sound| strong)?|solid|tough|strong in the challenge)\b/, 'wins'],
  [/\b(reads? (?:the )?(?:game|play)|intercept(?:s|ions?|ing)?|anticipat(?:es?|ion)|positioning|cuts? out (?:passes|balls))\b/, 'reads'],
  [/\b(in the air|head(?:s|ers?|ing)(?: the ball)?|aerial(?:ly)?|win(?:s|ning)? headers)\b/, 'air'],
  [/\b(keeps? (?:hold of )?(?:the ball|it\b|possession)|safe on the ball|tidy|(?:good|comfortable|calm|composed) (?:on|with) the ball|pass(?:es|er|ing)?(?: well| accurately)?|(?:doesn'?t|never|don'?t) (?:loses?|gives?) (?:the ball|it)(?: away)?|technical(?:ly)?)\b/, 'safe'],
  [/\b(progressive|pass(?:es|ing)? (?:it )?forwards?|ball(?: |-)playing|break(?:s|ing)? (?:the )?lines?|(?:play|start|build)(?:s|ing)? (?:it |attacks )?(?:out )?from (?:the back|deep)|moves? (?:it|the ball) forward)\b/, 'forward'],
  [/\b(creat(?:e|es|ive|or|ing)(?: chances)?|(?:make|sets? up|making)s? (?:chances|goals)|assists?|killer (?:pass|ball)(?:es)?|key pass(?:es)?|through balls?|unlocks?(?: defen[cs]es| teams)?)\b/, 'creates'],
  [/\b(cross(?:es|er|ing)?|balls? into the box)\b/, 'crosses'],
  [/\b(beat(?:s|ing)? (?:a |his |their )?(?:man|men|players?|defenders?)|dribbl(?:e|es|er|ing)|takes? (?:people|men|players|defenders) on|tak(?:e|es|ing) on (?:people|men|players|defenders)|trick(?:y|s|ster)|skil(?:l)?ful|one on ones?)\b/, 'beats'],
  [/\b(carr(?:y|ies|ying)(?: the ball| it)?|runs? with (?:the ball|it)|driv(?:e|es|ing) (?:forward|at))\b/, 'carries'],
  [/\b(long (?:balls?|pass(?:es|ing|er)?|range pass(?:es|ing)?|kick(?:s|ing)?)|switch(?:es)?(?: the)? play|direct pass(?:es|ing)?)\b/, 'longBall'],
  [/\b((?:gets? )?(?:into )?(?:chances|good positions|in the box)|(?:scor(?:e|es|ing|er)|gets?)(?: us| lots of)? goals?|scor(?:es?|ing)|goals|goal(?: |-)?threat|movement)\b/, 'chances'],
  [/\b((?:shoot(?:s|ing)?|shots?|scor(?:e|es)|strikes?|goals) from (?:range|distance|outside|long range|anywhere)(?: the box)?|long(?: |-)(?:range )?shots?|long(?: |-)range (?:shoot(?:ing|er)|goals))\b/, 'farShot'],
  [/\b(disciplined|(?:doesn'?t|never|won'?t) (?:foul|get booked|get sent off)|clean(?: tackler)?|few fouls|no (?:cards|bookings))\b/, 'clean'],
  [/\b(claims?(?: crosses)?|comes? (?:out )?for (?:crosses|the ball)|commands?(?:ing)?(?: (?:his|the) (?:box|area))?|dominat(?:es|ing) (?:his|the) (?:box|area)|catch(?:es)? crosses)\b/, 'claims'],
];
const CANNOT: Array<[RegExp, string]> = [
  [/\b(vision)\b/, 'vision, though he can count the chances a man makes'],
  [/\b(leader(?:ship)?|captain|character|personality|attitude|mentality|professional|loyal|temperament|bottle|winner)\b/, 'character, which shows on the training ground and not from the stand'],
  [/\b(injur(?:y|ies|ed)(?:(?: |-)(?:prone|free))?|never injured)\b/, 'who will stay free of injury'],
  [/\b(potential|get better|improve|develop|sell on|resale)\b/, 'how good he will become from matches alone. His profile gives a rough idea'],
  [/\b(strong(?:er)?|strength|physical(?:ly)?|powerful|holds? (?:it|the ball) up|hold(?: |-)up)\b/, 'strength on its own. Ask for headers or tackles won instead'],
];
/** What the job usually needs, if he only named the position. */
export const NEEDS: Record<Group, Trait[]> = { GK: ['stops', 'claims'], CB: ['wins', 'air'], FB: ['upDown', 'wins'], DM: ['wins', 'safe'], CM: ['safe', 'forward'], AM: ['creates', 'chances'], W: ['beats', 'creates'], ST: ['chances', 'finishes'] };

const FILLER = new Set(('a an the and or but we i you us our he him his they them their it its who that this which some someone somebody man men lad boy guy player players footballer need needs needed want wants wanted would like looking look for find get gets got me my can could should must will be is are was has have had with to of in on at from by up down as so very really quite pretty more most much many lot lots plenty also too then if not no do does just please good great decent better best new another real proper kind sort type side team squad club line touchline flank wing byline pitch game match play plays playing able well around about over under than per week year years old age aged fee cost costs price worth million budget any one two here there when while during late early long time ideally preferably maybe perhaps hopefully especially both ball all every always still even only out off back forward around into through without scout signing sign buy bring first eleven starter start put give gives make makes sure enough bit little that\'s who\'s he\'s i\'d we\'re').split(' '));

const cut = (s: string, re: RegExp): string => s.replace(new RegExp(re.source, 'g'), ' ~ ');

export function readBrief(text: string): Reading {
  const out: Reading = { text: text.trim(), group: null, pos: null, want: [], limits: {}, assumed: false, cannot: [], lost: [] };
  let s = ` ${text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ')} `;
  // money and age first, while the numbers are still attached to their words
  const L = out.limits, take = (re: RegExp, f: (m: RegExpExecArray) => void): void => { const m = re.exec(s); if (m) { f(m); s = cut(s, re); } };
  const cash = (n: string, unit: string | undefined): number => Math.round(Number(n.replace(/,/g, '')) * (/^m/.test(unit ?? '') ? 1000 : /^(k|th)/.test(unit ?? '') ? 1 : Number(n.replace(/,/g, '')) >= 1000 ? 0.001 : 1000));
  take(/(?:under|below|less than|up to|no more than|max(?:imum)?(?: of)?|at most|about|around|for)? ?£? ?(\d[\d,.]*) ?(k|thousand)? ?(?:a|per|\/) ?(?:week|wk|w)\b(?: wages?| in wages)?/, (m) => { const v = Number(m[1]!.replace(/,/g, '')); L.wage = Math.round(m[2] ? v : v >= 1000 ? v / 1000 : v); });
  take(/(?:under|below|less than|up to|no more than|max(?:imum)?(?: of)?|at most|about|around|for|cost(?:s|ing)?|budget(?: of| is)?)? ?£ ?(\d[\d,.]*) ?(million|mil|m|k|thousand)?\b/, (m) => { L.fee = cash(m[1]!, m[2]); });
  take(/(?:under|below|less than|up to|no more than|max(?:imum)?(?: of)?|at most|about|around|for|cost(?:s|ing)?|budget(?: of| is)?)? ?(\d[\d,.]*) ?(million|mil|m|k|thousand)\b/, (m) => { L.fee = cash(m[1]!, m[2]); });
  take(/\b(?:aged? )?(?:between )?(\d\d) ?(?:to|-|and) ?(\d\d)(?: years? old)?\b/, (m) => { L.minAge = Number(m[1]); L.maxAge = Number(m[2]); });
  take(/\b(?:under|below|younger than|less than) (?:the age of )?(\d\d)s?\b(?: years? old)?/, (m) => { L.maxAge = Number(m[1]) - 1; });
  take(/\bu-?(\d\d)\b/, (m) => { L.maxAge = Number(m[1]); });
  take(/\b(\d\d) (?:or|and) (?:under|younger)\b/, (m) => { L.maxAge = Number(m[1]); });
  take(/\b(?:over|older than|above) (\d\d)\b(?! minutes?)/, (m) => { L.minAge = Number(m[1]) + 1; });
  take(/\b(young(?:ster|er)?|teenagers?|prospects?|kids?)\b/, () => { L.maxAge ??= 22; });
  take(/\b(experienced?|veterans?|old head|senior)\b/, () => { L.minAge ??= 28; });
  take(/\b(cheap(?:ly)?|bargains?|inexpensive|low cost)\b/, () => { L.fee ??= 1000; });
  take(/\b(free (?:agents?|transfers?)|on a free|for free|for nothing|out of contract|without a club)\b/, () => { L.free = true; });
  take(/\b((?:transfer(?: |-)?)?listed|for sale|available|up for sale|wants? (?:to leave|away|out))\b/, () => { L.sale = true; });
  take(/\b(tall|big(?! (?:engine|heart|game|match|lungs|personality|character|name))|giant|towering|height)\b/, () => { L.tall = 1.85; });
  take(/\bleft(?: |-)?foot(?:ed|er)?\b/, () => { L.foot = -1; });
  take(/\bright(?: |-)?foot(?:ed|er)?\b/, () => { L.foot = 1; });
  for (const [re, g, pos] of PLACES) {
    if (!re.test(s)) continue;
    out.group = g; out.pos = pos ?? null;
    for (const [job, ks] of JOBS) if (job.test(s)) for (const k of ks) if (!out.want.includes(k)) out.want.push(k);
    s = cut(s, re);
    break;
  }
  // one thought at a time, so that "he does not need to be quick" is not heard as "quick"
  for (const part of s.split(/[,.;:!?]|\bbut\b|\bthough\b|\balthough\b/)) {
    let c = ` ${part.trim()} `;
    const idle = /\b(?:(?:don'?t|doesn'?t|do not|does not|not) (?:need|have|want|care|mind|matter|bother|worry|fuss)(?:ed)?|not (?:bothered|fussed|worried)|never mind|no need|regardless|even if|less important)\b/.test(c);
    if (idle) continue;
    for (const [re, why] of CANNOT) if (re.test(c)) { if (!out.cannot.includes(why)) out.cannot.push(why); c = cut(c, re); }
    // the longer phrases first: "shoots from range" is not "scores", "long passing" is not "passing"
    for (const k of ['finishes', 'delivers', 'farShot', 'longBall', 'forward', 'lasts', 'upDown', ...ASKS.map((a) => a[1])] as Trait[]) for (const [re, key] of ASKS) {
      if (key !== k || !re.test(c)) continue;
      if (!out.want.includes(key)) out.want.push(key);
      c = cut(c, re);
    }
    const words = c.replace(/[^a-z' ~-]/g, ' ').split(/[ ~]+/).filter((x) => x.length > 2 && !FILLER.has(x));
    if (words.length) out.lost.push(words.join(' '));
  }
  // in the order he said them, so the first thing he asked for comes first in the report
  const said = text.toLowerCase().replace(/[’‘]/g, "'"), at = (k: Trait): number => Math.min(...ASKS.filter((a) => a[1] === k).map((a) => { const i = said.search(a[0]); return i < 0 ? 999 : i; }));
  out.want.sort((a, b) => at(a) - at(b));
  if (out.group) {
    const can = traitsFor(out.group);
    for (const k of out.want.filter((x) => !can.includes(x))) out.cannot.push(`"${LOOKS[k].name.toLowerCase()}" for that position`);
    out.want = out.want.filter((k) => can.includes(k));
    if (!out.want.length) { out.want = [...NEEDS[out.group]]; out.assumed = true; }
  }
  return out;
}
