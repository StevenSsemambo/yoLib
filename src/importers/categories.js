// Maps free text (title + subjects from a feed) to a wing and a shelf (subject). First match wins.
// Anything unmatched returns null, and the book stays "pending" for a human to shelve.
export const WINGS = {
  science: 'Science', mathematics: 'Mathematics', technology: 'Technology',
  business: 'Business', 'social-sciences': 'Social Sciences', literature: 'Literature',
};
const RULES = [
  [/biolog|anatom|physiolog|microbio|zoolog|botan/, 'science', 'Life Sciences'],
  [/chemi|physics|astronom|geolog/, 'science', 'Physical Sciences'],
  [/calculus/, 'mathematics', 'Calculus'],
  [/algebra|trigonom|precalc|geometry/, 'mathematics', 'Algebra'],
  [/statistic|probabil/, 'mathematics', 'Statistics'],
  [/programming|computer|software|python|java\b/, 'technology', 'Programming'],
  [/econom/, 'business', 'Economics'],
  [/accounting|financ/, 'business', 'Accounting'],
  [/management|entrepreneur|marketing|business/, 'business', 'Management'],
  [/sociolog/, 'social-sciences', 'Sociology'],
  [/psycholog/, 'social-sciences', 'Psychology'],
  [/government|politic/, 'social-sciences', 'Government'],
  [/novel|fiction|poetry|poems|drama|short stories|literature/, 'literature', 'Classic Novels'],
];
export const slugify = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export function mapCategories(text) {
  const t = String(text || '').toLowerCase();
  for (const [re, wing, sub] of RULES) if (re.test(t)) return { wing, wingName: WINGS[wing], sub, subSlug: `${wing}-${slugify(sub)}` };
  return null;
}
