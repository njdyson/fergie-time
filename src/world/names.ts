import { pick, pickWeighted, type Rng } from '../engine/rng.ts';

export type Nation = 'ENG' | 'SCO' | 'IRL' | 'WAL' | 'FRA' | 'ESP' | 'GER' | 'NED' | 'POR' | 'ITA' | 'BRA' | 'ARG' | 'NGA' | 'SEN' | 'GHA' | 'SWE' | 'DEN' | 'JPN' | 'KOR' | 'CRO' | 'USA' | 'MAR';

const w = (s: string): string[] => s.trim().split(/\s+/);
const NAMES: Record<Nation, { f: string[]; l: string[]; n: string; share: number }> = {
  ENG: { n: 'England', share: 38, f: w('Jack Harry Tom Callum Reece Ollie Luke Danny Kieran Josh Alfie Mason Lewis Nathan Ryan Jordan Marcus Tyler Connor Ben Sam Joe Curtis Dominic Elliot Theo Leon Jamal Ashley Isaac Rico Ellis Morgan Freddie George Archie Toby Zach Jude Micah Kai Levi Corey Bradley Aaron Dean Matty Louie'), l: w('Hartley Pearson Whitlock Barrow Shaw Colley Denton Marsh Ridley Hobbs Fenwick Thorne Osborne Radcliffe Beckford Garside Holloway Tate Mercer Sugden Ainsworth Croft Lomax Prescott Stubbs Kershaw Dunmore Ogden Bramhall Clegg Hollis Farrow Winstanley Booth Tranter Heywood Pickering Sykes Lockwood Metcalfe Rigby Haslam Birtwell Aldous Atherley Baxendale Blakeway Bracewell Brindle Burrows Cawthorne Chadwick Coulthard Cragg Critchlow Dearden Duckworth Eccles Entwistle Fairbrother Fallows Garrity Gaskell Greenhalgh Hargreave Hebden Hindle Holroyd Ibbotson Jagger Kellett Kirkbride Langley Leadbetter Makin Mawson Nuttall Openshaw Partington Pilling Ramsbottom Redfearn Rushworth Scholfield Seddon Shackleton Standish Swindlehurst Threlfall Unsworth Wadsworth Wardle Whitworth Wolstenholme Yardley') },
  SCO: { n: 'Scotland', share: 7, f: w('Ewan Fraser Callum Lewis Scott Craig Rory Blair Kyle Grant Struan Angus Murray'), l: w('MacAllan Buchanan Lennox Drummond Kerr McCrae Galbraith Sinclair Baird Niven Rennie Tulloch Geddes Hendry McPhail Auchterlonie Moncrieff Abercrombie Haldane Strachan Forsyth Innes') },
  IRL: { n: 'Ireland', share: 5, f: w('Cian Conor Darragh Eoin Shane Declan Niall Aidan Oisin Cathal Ronan Killian'), l: w('Brennan Kilbane Doyle Hourihane Tierney Moran Cullen Gallagher Fahey Devaney Lawlor Keogh Rafferty Hanrahan Mulcahy Geraghty Costigan Tuohy Breslin') },
  WAL: { n: 'Wales', share: 4, f: w('Gethin Rhys Dylan Owain Iwan Aled Macsen Ioan Tomos Harri Emyr'), l: w('Prydderch Llewellyn Bevan Griffiths Vaughan Powell Maddox Gwynne Parry Probert Rees Howells') },
  FRA: { n: 'France', share: 7, f: w('Lucas Hugo Théo Enzo Yanis Bastien Maxime Kylan Moussa Ibrahim Adrien Rayan Clément Corentin'), l: w('Delacroix Marchand Lefort Rousselle Diabaté Fontenay Mercier Vasseur Camara Girardot Traoré Bellanger Sissako Moreau Chauvin') },
  ESP: { n: 'Spain', share: 5, f: w('Iker Álvaro Unai Sergio Pablo Hugo Marc Adrián Rubén Gorka Dani Mateo'), l: w('Olabarría Serrano Vidal Montero Cabrera Iriarte Navas Bermejo Solana Quintana Arrieta Pastor') },
  GER: { n: 'Germany', share: 4, f: w('Lukas Jonas Felix Niklas Leon Emre Tim Moritz Jannik Fabian Maxi'), l: w('Brandt Köhler Weigand Hofmann Reuter Lindner Yildirim Kessler Vogel Baumann Dietz Seidel') },
  NED: { n: 'Netherlands', share: 5, f: w('Daan Sem Bram Jurriën Thijs Quinten Milan Joost Ruben Jayden Lars Stijn'), l: w('Verhoeven Bakker Zandstra Blokhuis Kuipers Winkel Seedijk Hendriks Dekker Oosting Vermeer Wijnhout') },
  POR: { n: 'Portugal', share: 4, f: w('Tiago Rui Nuno Diogo Gonçalo Fábio Afonso Rodrigo Tomás João Vasco'), l: w('Carvalhal Teixeira Moura Queirós Fonseca Bragança Salgado Pires Lourenço Matos Valente') },
  ITA: { n: 'Italy', share: 3, f: w('Matteo Lorenzo Davide Nicolò Alessio Riccardo Simone Filippo Gianluca Pietro'), l: w('Bellandi Ferrante Castaldo Moretti Zanetti Ricciardi Galli Marchetti Valsecchi Bonfanti') },
  BRA: { n: 'Brazil', share: 5, f: w('Caio Thiago Luan Wesley Renan Matheus Igor Danilo Everton Kauã Vitor Rafael'), l: w('Azevedo Barbosa Nogueira Teles Guimarães Peixoto Machado Rezende Siqueira Brandão Coutinho Lacerda') },
  ARG: { n: 'Argentina', share: 3, f: w('Nicolás Facundo Agustín Franco Joaquín Lautaro Santiago Ezequiel Gonzalo Thiago'), l: w('Ledesma Acuña Peralta Bustos Villagra Ibarra Sosa Quiroga Ferreyra Medina') },
  NGA: { n: 'Nigeria', share: 4, f: w('Chidi Emeka Tobi Samuel Victor Kelechi Femi Ikenna Ola Uche David'), l: w('Okonjo Adeyemi Balogun Nwosu Eze Obaseki Adebayo Onyekuru Ekong Akande Umeh') },
  SEN: { n: 'Senegal', share: 3, f: w('Ismaïla Cheikh Pape Moussa Lamine Ousmane Abdou Boubacar Mamadou'), l: w('Diop Ndiaye Sarr Faye Gueye Badji Thiam Sène Diallo Mbaye') },
  GHA: { n: 'Ghana', share: 2, f: w('Kwame Kofi Emmanuel Daniel Abdul Kojo Yaw Felix'), l: w('Asante Boateng Owusu Mensah Ofori Addo Amoah Sarpong') },
  SWE: { n: 'Sweden', share: 2, f: w('Viktor Emil Oskar Isak Anton Linus Gustav Filip'), l: w('Lindqvist Berglund Sandberg Nyström Holmgren Ekdahl Forsberg Wallin') },
  DEN: { n: 'Denmark', share: 2, f: w('Mikkel Frederik Rasmus Mads Kasper Jeppe Anders Tobias'), l: w('Kjeldsen Mortensen Brask Holm Lauritsen Thorup Vestergaard Friis') },
  JPN: { n: 'Japan', share: 2, f: w('Haruto Ren Daichi Takumi Yuki Sota Kaito Ritsu'), l: w('Morishita Kanda Fujimoto Ishii Nakagawa Okabe Shiraishi Uchida') },
  KOR: { n: 'South Korea', share: 1, f: w('Min-jae Ji-ho Seung-woo Tae-yang Hyun-jun Dong-hyun'), l: w('Kang Bae Yoon Seo Lim Noh') },
  CRO: { n: 'Croatia', share: 1, f: w('Ivan Marko Luka Josip Ante Domagoj Petar'), l: w('Babić Marušić Vlahov Kolar Perković Jurić Blažević') },
  USA: { n: 'United States', share: 1, f: w('Tyler Brandon Chase Gio Weston Caden Aaron'), l: w('Halvorsen Reyes Whitaker Alvarez Bowden Keller Santana') },
  MAR: { n: 'Morocco', share: 2, f: w('Achraf Youssef Hamza Bilal Soufiane Anass Zakaria Ilias'), l: w('Benali El Amrani Tahiri Ziani Bouazza Lahlou Cherkaoui'.replace('El Amrani', 'Amrani')) },
};
export const NATIONS = Object.keys(NAMES) as Nation[];
export const nationName = (n: Nation): string => NAMES[n].n;

export function makeName(r: Rng, homeGrown = 0): { nation: Nation; first: string; last: string } {
  const nation = pickWeighted(r, NATIONS, (n) => NAMES[n].share * (n === 'ENG' ? 1 + homeGrown * 3 : 1));
  return { nation, first: pick(r, NAMES[nation].f), last: pick(r, NAMES[nation].l) };
}
