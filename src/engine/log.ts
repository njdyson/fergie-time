import type { EventKind, MatchState, MP } from './types.ts';

export function emit(
  S: MatchState, kind: EventKind, p: MP | null, q: MP | null = null, v = 0, note = '',
  x2 = -1, y2 = -1, side?: 0 | 1,
): void {
  S.events.push({
    t: S.tick, kind, side: side ?? p?.side ?? 0, p: p?.idx ?? -1, id: p?.id ?? '', q: q?.idx ?? -1, qid: q?.id ?? '',
    x: Math.round(S.ball.x * 10) / 10, y: Math.round(S.ball.y * 10) / 10,
    x2: Math.round(x2 * 10) / 10, y2: Math.round(y2 * 10) / 10, v: Math.round(v * 1000) / 1000, note,
  });
}
