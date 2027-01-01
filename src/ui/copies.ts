/**
 * One career, two devices. Every save carries the time it was made, and that is its name.
 * A device remembers which save of its own the server last had, so it can tell a copy that
 * has simply been carried on elsewhere from one that has been carried on in both places.
 */
export interface Line {
  /** the save on this device */
  savedAt: number;
  /** the server's save this one was carried on from; null if it has never been there, missing if it was kept before this was noted */
  base?: number | null;
  /** saves made here since then. The server may have one of them, if its answer never arrived. */
  tried?: number[];
  /** for a career kept before any of this was noted: anything the server has from before this may be replaced, as it always was */
  before?: number;
}

/** Whether what the server has is an earlier point in the career on this device, so that nothing is lost by writing over it. */
export const mayReplace = (l: Line, server: number): boolean => server === l.savedAt || server === l.base || !!l.tried?.includes(server) || (l.before !== undefined && server <= l.before);

/** Where the career has got to: here, on the server, or on in both places separately. */
export function furthest(l: Line, server: number | undefined): 'here' | 'there' | 'both' {
  if (server === undefined || mayReplace(l, server)) return 'here';
  return l.savedAt === l.base ? 'there' : 'both';
}

/** What a row says about itself when it is opened. */
export const lineOf = (r: Line): Line => ({ savedAt: r.savedAt, base: r.base, tried: r.tried ?? [], before: r.before ?? (r.base === undefined ? r.savedAt : undefined) });
