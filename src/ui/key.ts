/**
 * The player's own key for the company whose model speaks for the staff. It is kept on this device and nowhere else:
 * it is not part of a career, so it is in no save, no downloaded copy and nothing that goes to our server.
 */
import { signal } from '@preact/signals';

const PLACE = 'fergie-voice-key';
const read = (): string => { try { return localStorage.getItem(PLACE) ?? ''; } catch { return ''; } };
export const key = signal(typeof localStorage === 'undefined' ? '' : read());
/** True if it will still be there next time. */
export function keepKey(k: string): boolean { key.value = k; try { localStorage.setItem(PLACE, k); return true; } catch { return false; } }
export function forgetKey(): void { key.value = ''; try { localStorage.removeItem(PLACE); } catch { /* there was nowhere to keep it in the first place */ } }
