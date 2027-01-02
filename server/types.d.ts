import 'cookie-session';

declare module 'cookie-session' {
  interface CookieSessionObject {
    saveId?: number;
    teamName?: string;
    /** the day this was last renewed, so that somebody who keeps playing is never signed out */
    day?: number;
  }
}
