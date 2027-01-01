/** What having the ball is worth, learned by lab/learn.ts from matches the engine played. Do not edit by hand. */
export const XS = [0, 15, 30, 45, 60, 70, 80, 88, 95, 100, 105] as const, YS = [0, 5, 10, 16, 23, 34] as const;
/** By spot alone, as logs: for each of XS up the pitch, each of YS off centre. */
export const SPOT: readonly number[] = [-6.433,-6.405,-6.458,-6.564,-6.7,-6.842,-6.159,-6.046,-6.01,-6.067,-6.178,-6.311,-5.854,-5.696,-5.58,-5.598,-5.678,-5.793,-5.434,-5.3,-5.119,-5.144,-5.213,-5.323,-4.888,-4.774,-4.671,-4.724,-4.784,-4.89,-4.232,-4.156,-4.176,-4.308,-4.422,-4.575,-3.484,-3.508,-3.64,-3.884,-4.133,-4.378,-2.776,-2.892,-3.194,-3.526,-3.869,-4.247,-2.172,-2.473,-2.872,-3.245,-3.65,-4.11,-1.851,-2.28,-2.689,-3.082,-3.507,-3.983,-1.627,-2.131,-2.572,-2.986,-3.413,-3.855];
/** The same with the company taken out, and what the company adds: room, room near goal, a way through, a way through near goal. */
export const BARE: readonly number[] = [-6.655,-6.654,-6.73,-6.857,-7.013,-7.176,-6.374,-6.28,-6.264,-6.341,-6.474,-6.629,-6.063,-5.917,-5.815,-5.853,-5.954,-6.092,-5.63,-5.501,-5.328,-5.37,-5.46,-5.593,-5.053,-4.936,-4.838,-4.91,-4.991,-5.118,-4.364,-4.284,-4.314,-4.467,-4.601,-4.77,-3.594,-3.624,-3.771,-4.037,-4.304,-4.566,-2.875,-3.009,-3.328,-3.681,-4.045,-4.444,-2.274,-2.593,-3.01,-3.406,-3.837,-4.321,-1.968,-2.41,-2.836,-3.251,-3.705,-4.209,-1.764,-2.275,-2.731,-3.167,-3.623,-4.097];
export const FEEL: readonly number[] = [0.353,0.115,0.34,0.241];
export type Sort = 'short' | 'long' | 'switch' | 'through' | 'cross' | 'throw' | 'carry' | 'takeOn' | 'hold' | 'trap' | 'shot' | 'far' | 'header' | 'headerPass' | 'clear';
/** What ideas of each sort bring, from what they promise: [lean, slope] on the log. The flatter the slope, the less a promise has proved to mean. */
export const TRUST: Record<Sort, readonly [number, number, number]> = {"short":[-1.392,0.77,0],"long":[-3.49,0.382,0],"switch":[-2.834,0.498,0],"through":[-3.068,0.498,0],"cross":[-3.518,0.645,0],"throw":[-1.353,0.747,0],"carry":[-0.728,0.914,0],"takeOn":[-0.953,0.852,0],"hold":[-0.407,0.958,0],"trap":[-0.775,0.868,0],"shot":[-0.325,0.885,0],"far":[-0.645,0.854,0],"header":[-1.049,0.656,0],"headerPass":[-1.623,0.648,0],"clear":[-4.22,0.53,0]};
/** How often ideas of each sort come off, from how likely they look: [lean, slope] on the log odds. */
export const ODDS: Record<Sort, readonly [number, number]> = {"short":[1.7,0.464],"long":[0.504,0.226],"switch":[0.481,0.231],"through":[0.047,0.114],"cross":[0.34,0.853],"throw":[1.286,0.78],"carry":[2.823,0.452],"takeOn":[-0.213,1.183],"hold":[2.128,1.254],"trap":[1.791,1.116],"shot":[0,1],"far":[0,1],"header":[0,1],"headerPass":[1.219,0.939],"clear":[-0.551,1.078]};
/** What failing has cost, for every goal it was feared to. */
export const COST: Record<Sort, number> = {"short":0.771,"long":0.875,"switch":0.727,"through":1.183,"cross":0.368,"throw":0.373,"carry":0.84,"takeOn":0.881,"hold":0.783,"trap":0.277,"shot":0.611,"far":1.083,"header":0.462,"headerPass":0.59,"clear":0.969};
/** What a defender's jobs save, learned by lab/guard.ts: [what leaving his place lets in, then what each part of the danger he goes to is cut by]. */
export const SAVES: Record<'press' | 'cover' | 'mark', readonly number[]> = {"press":[0.1,0.34,0.05,0.18],"cover":[0.1,0.15],"mark":[0.1,0.13]};
/** What a man off the ball brings, learned by lab/guard.ts: [what leaving his place costs, what comes of the promise]. */
export const BRINGS: Record<'support' | 'run' | 'box', readonly number[]> = {"support":[1,1],"run":[1,1],"box":[1,1]};
