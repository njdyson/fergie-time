/** Makes an invite code from the command line: `npm run invite -- "who it is for"`. */
import { closeDb } from './db.js';
import { makeInvite } from './invites.js';

console.log(makeInvite(process.argv.slice(2).join(' ').slice(0, 60)));
closeDb();
