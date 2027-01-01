/**
 * Whoever does the talking for the staff. Everything else in this folder knows only what is written here, so
 * changing to another model or another company means writing one more file like claude.ts and naming it in `MODEL`.
 */

/** Something he can look up. `takes` is a JSON schema. */
export interface Tool { name: string; about: string; takes: { type: 'object'; properties: Record<string, unknown>; required?: string[] } }
export interface Call { id: string; name: string; input: unknown }
export type Turn =
  | { who: 'me'; text: string }
  /** `kept` is his answer as the model sent it, which some of them want back untouched */
  | { who: 'him'; text: string; calls: Call[]; kept?: unknown }
  | { who: 'found'; results: Array<{ id: string; text: string; bad?: boolean }> };
export interface Ask { system: string; tools: Tool[]; turns: Turn[]; signal?: AbortSignal; /** his words as they come */ onText?: (more: string) => void }
export interface Answer { text: string; calls: Call[]; kept?: unknown; /** `cut` ran out of room, `no` would not answer */ end: 'done' | 'calls' | 'cut' | 'no' }
export interface Model { ask(a: Ask): Promise<Answer>; /** One very short question, to see that the key works. */ check(signal?: AbortSignal): Promise<void> }

/** What went wrong, for somebody who has never heard of a status code. */
export type Why = 'key' | 'money' | 'busy' | 'line' | 'stopped' | 'other';
export class Trouble extends Error { why: Why; constructor(why: Why, detail = '') { super(detail || why); this.why = why; } }

/** The company whose key is needed, and where to get one. The code for it is only fetched once somebody has a key. */
export const MODEL = {
  company: 'Anthropic', console: 'https://platform.claude.com/',
  looksRight: (key: string): boolean => /^sk-ant-\S{20,}$/.test(key),
  open: async (key: string): Promise<Model> => (await import('./claude.ts')).claude(key),
};
