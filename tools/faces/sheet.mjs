/** Asks the image model for one sheet of 24 pictures: eight men at three ages, twelve at two, or 24 at one. Needs OPENAI_API_KEY. A sheet costs about five cents. */
import { appendFileSync, writeFileSync } from 'node:fs';
import { describe } from './people.mjs';
export const STYLES = {
  photo: 'Style: real unretouched photograph, 85mm lens, soft even studio light from the front, sharp focus, natural skin texture, believable imperfect asymmetrical faces, not models.',
  toon: 'Style: hand-drawn sports caricature for a premium graphic novel. Confident dark ink outlines of varied weight, clean cel shading with two or three tones, rich colour. Features exaggerated with affection: each man pushed towards what makes his face his own (jaw, nose, ears, brow, hair), instantly recognisable even at thumbnail size. Dignified, never mocking, no stereotypes. Not anime, not 3D, not childish.',
  painted: 'Style: serious editorial portrait painting, realistic human anatomy. Confident visible gouache brushwork in broad planes of colour, crisp edges, subtle dark contour only where forms turn, rich natural skin colour, dramatic but readable modelling of the bones. Like the cover art of a prestige sports biography. Not a photograph, not a cartoon, not 3D.',
};
const LAYOUT = [
  'Each man takes THREE neighbouring cells in a row: first aged 18, then aged 25, then aged 33. So each row holds two men: one in columns 1 to 3, the next in columns 4 to 6. The three pictures are clearly the same man: same bone structure, nose, eyes, ears and skin tone. He ages naturally: fresh-faced and lean at 18, fully grown at 25, and at 33 still a fit professional athlete, only a little more lined. Nobody looks older than 35. His hair and facial hair change exactly as described. The eight men',
  'Each man takes TWO neighbouring cells in a row: first aged 25, then aged 33. So each row holds three men: one in columns 1 and 2, the next in columns 3 and 4, the next in columns 5 and 6. The two pictures are clearly the same man: same bone structure, nose, eyes, ears and skin tone. He ages naturally: fully grown at 25, and at 33 still a fit professional athlete, only a little more lined. Nobody looks older than 35. His hair and facial hair change exactly as described. The twelve men',
  'Every cell is a DIFFERENT man, aged 33: a fit professional athlete, a little lined. Nobody looks older than 35. The twenty-four men',
];
const ORDER = ['row 1: men 1 and 2, row 2: men 3 and 4, row 3: men 5 and 6, row 4: men 7 and 8', 'row 1: men 1 to 3, row 2: men 4 to 6, row 3: men 7 to 9, row 4: men 10 to 12', 'row 1: men 1 to 6, row 2: men 7 to 12, row 3: men 13 to 18, row 4: men 19 to 24'];
/** Men on a sheet, by the youngest age drawn. */
export const PER_SHEET = [8, 12, 24];
export const words = (men, style, first = 0) => page(`${LAYOUT[first]} are strangers who share a team`, ORDER[first], men.map((m, i) => `${i + 1}. ${describe(m, i, first)}`), style);
/** The rules every sheet follows, whoever is on it. */
export const page = (who, order, lines, style) => `A contact sheet of official football club headshots, 6 columns by 4 rows, exactly 24 pictures: count FOUR full rows of six, none left empty. Every cell is exactly the same square size, edge to edge, no gaps, no borders, no text, no numbers, no logos.
${who}, NOT one face with different haircuts. Cover their hair and you must still tell all of them apart at a glance: draw each skull, jaw width, chin length, nose, eye spacing, ears and mouth exactly as described below, pushed a quarter further than life. Head outlines must differ: some long and thin, some round, some square. No handsome model faces and no shared square jaw. Some are plain, some odd-looking, some striking.
Every man is an invented ordinary person. Nobody resembles any real footballer or celebrity.
${STYLES[style]}
Framing identical in every cell: head and top of shoulders, head upright and centred, whole hair visible with a little space above, eyes at 42 percent of the cell height, face about 42 percent of the cell width, looking straight at the camera. Expressions differ from man to man as described; most men are not smiling.
Every man wears the same plain bright pure green (#00d040) crew-neck football shirt with no badge. Background in every cell is the same flat plain slate blue (#66779a), evenly lit, no shadow.
The men, in order (${order}):
${lines.join('\n')}`;
let turn = 0;
/** Thrown when the account has no money left, so the caller can stop and carry on another day. */
export class Broke extends Error {}
export const draw = (men, style, out, log = 'usage.log', quality = 'medium', first = 0) => ask(words(men, style, first), out, log, quality);
export async function ask(prompt, out, log = 'usage.log', quality = 'medium') {
  for (let go = 0; go < 8; go++) {
    // the account allows twenty pictures a minute
    const wait = turn - Date.now(); turn = Math.max(turn, Date.now()) + 3200; if (wait > 0) await new Promise((f) => setTimeout(f, wait));
    const t = Date.now();
    const r = await fetch('https://api.openai.com/v1/images/generations', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.OPENAI_API_KEY ?? 'sk-placeholder'}` }, body: JSON.stringify({ model: 'gpt-image-2.6-flare', prompt, size: '1536x1024', quality, n: 1 }) });
    const j = await r.json().catch(() => ({})), b = j.data?.[0]?.b64_json, u = j.usage;
    const cost = u ? (u.output_tokens * 30 + u.input_tokens * 5) / 1e6 : 0;
    appendFileSync(log, `${JSON.stringify({ out, status: r.status, cost, s: (Date.now() - t) / 1000, error: j.error?.message?.slice(0, 200), code: j.error?.code })}\n`);
    if (b) { writeFileSync(out, Buffer.from(b, 'base64')); return cost; }
    if (/quota|billing|credit/i.test(`${j.error?.code} ${j.error?.type} ${j.error?.message}`)) throw new Broke(j.error?.message);
    if (r.status !== 429 && r.status < 500) throw new Error(`${out}: ${r.status} ${j.error?.message}`);
    await new Promise((f) => setTimeout(f, 4000 * (go + 1)));
  }
  throw new Error(`${out}: gave up`);
}
