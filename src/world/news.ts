import type { Msg, MsgKind, World } from './types.ts';

export function news(w: World, kind: MsgKind, title: string, body = '', x: Partial<Pick<Msg, 'player' | 'club' | 'offer' | 'from'>> = {}): void {
  w.inbox.unshift({ id: w.ids++, season: w.season, md: w.md, kind, title, body, read: false, ...x });
  if (w.inbox.length > 90) w.inbox.length = 90;
}
