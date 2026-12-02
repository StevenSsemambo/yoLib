// Where is a work public domain? A conservative rule of thumb, NOT legal advice:
//  - If the author died more than 100 years ago, the work is out of copyright in every country we know of
//    (the longest general term is life + 100), so it is open everywhere ('*').
//  - Otherwise we only claim the United States, which is what Project Gutenberg and Standard Ebooks state.
// Translations, new editions, notes and illustrations can carry their own copyright: only use this for the original text.
export const PD_YEARS = 101;
export function pdCountries(deathYear, now = new Date().getFullYear()) {
  return Number.isFinite(deathYear) && deathYear > 0 && deathYear <= now - PD_YEARS ? ['*'] : ['US'];
}
export const pdBasis = (deathYear, now = new Date().getFullYear()) =>
  pdCountries(deathYear, now)[0] === '*' ? `author died in ${deathYear}, over 100 years ago` : 'public domain in the United States';
