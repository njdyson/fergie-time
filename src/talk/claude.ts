/** Claude, asked straight from the player's own browser with the player's own key. */
import Anthropic from '@anthropic-ai/sdk';
import { Trouble, type Answer, type Ask, type Call, type Model, type Turn } from './model.ts';

const NAME = 'claude-haiku-5-5';
/** Room for a little thought and a short answer. */
const ROOM = 2500;

/** What was said, in Claude's own terms. */
export function asMessages(turns: Turn[]): Anthropic.MessageParam[] {
  return turns.map((t): Anthropic.MessageParam => {
    if (t.who === 'me') return { role: 'user', content: t.text };
    if (t.who === 'found') return { role: 'user', content: t.results.map((r) => ({ type: 'tool_result' as const, tool_use_id: r.id, content: r.text, ...(r.bad ? { is_error: true } : {}) })) };
    return { role: 'assistant', content: (t.kept as Anthropic.ContentBlockParam[] | undefined) ?? [...(t.text ? [{ type: 'text' as const, text: t.text }] : []), ...t.calls.map((c) => ({ type: 'tool_use' as const, id: c.id, name: c.name, input: c.input }))] };
  });
}

export function trouble(e: unknown): Trouble {
  if (e instanceof Trouble) return e;
  if (e instanceof Anthropic.APIUserAbortError) return new Trouble('stopped');
  if (e instanceof Anthropic.APIConnectionError) return new Trouble('line');
  const text = e instanceof Error ? e.message : String(e);
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return new Trouble('key', text);
  // an empty account is a bad request with a message about credit, or a 402
  if (e instanceof Anthropic.PaymentRequiredError || (e instanceof Anthropic.BadRequestError && /credit balance|billing/i.test(text))) return new Trouble('money', text);
  if (e instanceof Anthropic.RateLimitError || e instanceof Anthropic.InternalServerError) return new Trouble('busy', text);
  return new Trouble('other', text);
}

export function claude(key: string, more: { fetch?: typeof fetch } = {}): Model {
  // it is the player's key on the player's device, and it goes to nobody but Anthropic, whatever the environment says
  const api = new Anthropic({ apiKey: key, authToken: null, baseURL: 'https://api.anthropic.com', dangerouslyAllowBrowser: true, maxRetries: 2, timeout: 60_000, ...more });
  return {
    async ask(a: Ask): Promise<Answer> {
      try {
        const s = api.messages.stream({
          model: NAME, max_tokens: ROOM, system: a.system, messages: asMessages(a.turns), output_config: { effort: 'low' }, cache_control: { type: 'ephemeral' },
          ...(a.tools.length ? { tools: a.tools.map((t) => ({ name: t.name, description: t.about, input_schema: t.takes })) } : {}),
        }, { signal: a.signal });
        if (a.onText) s.on('text', a.onText);
        const m = await s.finalMessage();
        const text = m.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim();
        const calls = m.content.flatMap((b): Call[] => (b.type === 'tool_use' ? [{ id: b.id, name: b.name, input: b.input }] : []));
        // a call cut off half way is not run
        if (m.stop_reason === 'tool_use') return { text, calls, kept: m.content, end: 'calls' };
        return { text, calls: [], kept: calls.length ? undefined : m.content, end: m.stop_reason === 'refusal' ? 'no' : m.stop_reason === 'end_turn' || m.stop_reason === 'stop_sequence' ? 'done' : 'cut' };
      } catch (e) { throw trouble(e); }
    },
    async check(signal) {
      try { await api.messages.create({ model: NAME, max_tokens: 200, output_config: { effort: 'low' }, messages: [{ role: 'user', content: 'Reply with the word ready.' }] }, { signal }); } catch (e) { throw trouble(e); }
    },
  };
}
