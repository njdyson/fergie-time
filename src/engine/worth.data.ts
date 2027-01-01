/** What having the ball is worth, learned by lab/learn.ts from matches the engine played. Do not edit by hand. */
export const XS = [0, 15, 30, 45, 60, 70, 80, 88, 95, 100, 105] as const, YS = [0, 5, 10, 16, 23, 34] as const;
/** By spot alone, as logs: for each of XS up the pitch, each of YS off centre. */
export const SPOT: readonly number[] = [-6.411,-6.076,-5.847,-5.777,-5.919,-6.183,-5.801,-5.602,-5.463,-5.545,-5.684,-5.824,-5.219,-5.358,-5.298,-5.295,-5.371,-5.36,-4.754,-5.018,-4.952,-4.895,-4.932,-4.855,-4.415,-4.396,-4.339,-4.456,-4.512,-4.606,-3.751,-3.712,-3.871,-4.099,-4.042,-4.277,-3.207,-3.274,-3.525,-3.854,-3.879,-3.936,-2.541,-2.814,-3.222,-3.547,-3.668,-3.724,-1.801,-2.329,-2.899,-3.268,-3.45,-3.599,-1.527,-2.117,-2.643,-3.025,-3.318,-3.545,-1.511,-2.002,-2.441,-2.819,-3.183,-3.532];
/** The same with the company taken out, and what the company adds: room, room near goal, a way through, a way through near goal. */
export const BARE: readonly number[] = [-6.515,-6.202,-5.992,-5.937,-6.095,-6.374,-5.911,-5.728,-5.608,-5.708,-5.862,-6.009,-5.338,-5.487,-5.441,-5.457,-5.547,-5.536,-4.869,-5.139,-5.081,-5.044,-5.093,-5.01,-4.504,-4.487,-4.437,-4.577,-4.644,-4.726,-3.828,-3.787,-3.96,-4.213,-4.161,-4.383,-3.305,-3.372,-3.646,-3.999,-4.032,-4.081,-2.65,-2.94,-3.373,-3.725,-3.873,-3.939,-1.927,-2.479,-3.071,-3.479,-3.713,-3.901,-1.69,-2.289,-2.836,-3.274,-3.647,-3.948,-1.7,-2.197,-2.667,-3.123,-3.594,-4.061];
export const FEEL: readonly number[] = [0.165,0.376,1.59,-0.421];
export type Sort = 'short' | 'long' | 'switch' | 'through' | 'cross' | 'throw' | 'carry' | 'takeOn' | 'hold' | 'trap' | 'shot' | 'far' | 'header' | 'headerPass' | 'clear';
/** What ideas of each sort bring, from what they promise: [lean, slope] on the log. The flatter the slope, the less a promise has proved to mean. */
export const TRUST: Record<Sort, readonly [number, number]> = {"short":[-1.792,0.654],"long":[-3.618,0.314],"switch":[-3.112,0.413],"through":[-4.335,0.211],"cross":[-3.151,0.591],"throw":[-1.938,0.626],"carry":[-0.788,0.874],"takeOn":[-0.976,0.802],"hold":[-0.717,0.885],"trap":[-0.816,0.787],"shot":[-0.042,0.997],"far":[0.166,1.006],"header":[-0.668,0.781],"headerPass":[-3.432,0.311],"clear":[-4.415,0.44]};
/** How often ideas of each sort come off, from how likely they look: [lean, slope] on the log odds. */
export const ODDS: Record<Sort, readonly [number, number]> = {"short":[1.647,0.453],"long":[0.65,0.262],"switch":[0.614,0.22],"through":[-0.234,0.1],"cross":[0.587,0.669],"throw":[1.419,0.684],"carry":[2.901,0.503],"takeOn":[-0.132,1.174],"hold":[2.075,1.329],"trap":[1.983,1.076],"shot":[0,1],"far":[0,1],"header":[0,1],"headerPass":[1.221,0.974],"clear":[-0.578,1.081]};
/** What failing has cost, for every goal it was feared to. */
export const COST: Record<Sort, number> = {"short":1.005,"long":0.963,"switch":0.784,"through":1.471,"cross":0.489,"throw":0.548,"carry":1.126,"takeOn":1.023,"hold":1.232,"trap":0.373,"shot":0.425,"far":0.834,"header":0.32,"headerPass":0.578,"clear":1.002};
/** What a defender's jobs save, learned by lab/guard.ts: [what leaving his place lets in, then what each part of the danger he goes to is cut by]. */
export const SAVES: Record<'press' | 'cover' | 'mark', readonly number[]> = {"press":[0.1,0.34,0.05,0.18],"cover":[0.1,0.15],"mark":[0.1,0.13]};
/** What a man off the ball brings, learned by lab/guard.ts: [what leaving his place costs, what comes of the promise]. */
export const BRINGS: Record<'support' | 'run' | 'box', readonly number[]> = {"support":[1,1],"run":[1,1],"box":[1,1]};
