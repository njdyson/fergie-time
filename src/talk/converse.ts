/** One question and everything that happens before the answer: he looks things up until he has something to say. */
import { Trouble, type Model, type Tool, type Turn } from './model.ts';

/** Times he may go and look before he has to answer. Nobody needs more, and it stops him going round in circles on somebody's money. */
const LOOKS = 7;

export interface Desk { system: string; tools: Tool[]; /** Look something up. Throws with words he can act on. */ use: (name: string, input: unknown) => string }

/**
 * `turns` is the talk so far with the new question last. Gives back what to add to it. Nothing that was said is ever
 * changed, only added to. If it goes wrong the talk stays as it was, and the question can be asked again.
 */
export async function converse(model: Model, desk: Desk, turns: Turn[], on: { text?: (soFar: string) => void; look?: (tool: string) => void; signal?: AbortSignal } = {}): Promise<{ add: Turn[]; text: string }> {
  const add: Turn[] = [], said: string[] = [];
  for (let k = 0; k <= LOOKS; k++) {
    let now = '';
    const a = await model.ask({ system: desk.system, tools: desk.tools, turns: [...turns, ...add], signal: on.signal, onText: (x) => { now += x; on.text?.([...said, now].join('\n\n').trim()); } });
    if (on.signal?.aborted) throw new Trouble('stopped');
    if (a.end === 'no') throw new Trouble('other', 'would not answer');
    if (a.text) said.push(a.text);
    if (a.end !== 'calls') {
      if (!said.length) throw new Trouble('other', 'said nothing');
      if (a.text) add.push({ who: 'him', text: a.text, calls: [], kept: a.kept });
      // he had his say while looking something up, and the talk has to end on his side
      else add.push({ who: 'him', text: 'That is all I have.', calls: [] });
      return { add, text: said.join('\n\n') };
    }
    add.push({ who: 'him', text: a.text, calls: a.calls, kept: a.kept });
    add.push({ who: 'found', results: a.calls.map((c) => {
      if (k === LOOKS - 1) return { id: c.id, text: 'No time to look at anything else. Answer now with what you have, and say what you could not check.', bad: true };
      on.look?.(c.name);
      try { return { id: c.id, text: desk.use(c.name, c.input) }; } catch (e) { return { id: c.id, text: e instanceof Error ? e.message : String(e), bad: true }; }
    }) });
  }
  throw new Trouble('other', 'never got to an answer');
}
