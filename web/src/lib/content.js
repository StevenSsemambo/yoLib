// "The Open Reader's Guide": an original mini-book written for OpenShelf and dedicated to the public domain (CC0).
// It is the demo's one in-app readable title, and shows what hosted books will feel like.
export const GUIDE_ID = 'd-guide';
export const GUIDE_META = {
  id: GUIDE_ID, title: 'The Open Reader\u2019s Guide', authors: 'The OpenShelf project', wing: 'technology', shelf: 'Digital Culture', shelf_slug: 'technology-digital-culture',
  publication_year: 2026, read_count: 999, license_codes: ['CC0'],
  description: 'A short original guide to free books: what the licences mean, how to read well, and how to help. Readable and listenable right here.',
};
export const GUIDE_CHAPTERS = [
  { title: 'Why free books exist', paragraphs: [
    'A library is a promise that knowledge should not depend on how much money you have. For most of history that promise needed buildings, shelves and librarians. Today it can also live on a phone.',
    'Free books come from three places. Some are very old, so their copyright has ended. Some were written by people who chose to share them freely. And some are paid for by universities and foundations so that everyone can read the results.',
    'This guide explains how to tell these apart, and how to get the most from a book once you have found one.' ] },
  { title: 'Reading a licence in ten seconds', paragraphs: [
    'Every book on OpenShelf carries five small stamps: Read, Download, Share, Translate and AI chat. Green means the licence allows it. Amber means it allows it with a limit. Red means it does not.',
    'A Creative Commons licence is a label the author chooses. CC BY means you may use the book freely if you credit the author. SA means share alike: if you build on the book, you share your version under the same terms.',
    'NC means non-commercial, so the book may not be used to make money. ND means no derivatives: you may read and share it, but not change or translate it. When a book has no clear licence, we do not publish it.' ] },
  { title: 'Public domain is local', paragraphs: [
    'When copyright ends, a work enters the public domain. But the ending date depends on the country. A book that is free in one country may still be protected in another.',
    'That is why OpenShelf asks which country you are in. If a book is only openly available in certain places, the book card tells you where, instead of quietly letting you break a rule.',
    'This is also why we never assume that a book is free just because a website lets you open it.' ] },
  { title: 'How to read well', paragraphs: [
    'Read the first and last paragraphs of a chapter before you begin. Your mind then knows where the writer is heading, and understanding comes faster.',
    'Pause after each section and say its main idea in one sentence, out loud if you can. If you cannot, read it again. This single habit beats rereading the whole chapter.',
    'Short daily sessions work better than rare long ones. Ten focused minutes a day is more than an hour once a month. Your reading streak is there to help you build that habit.' ] },
  { title: 'Listening counts as reading', paragraphs: [
    'Press Listen and this reader will speak the text aloud while you follow along. Many people understand more by hearing, and listening lets you read while you walk, cook or travel.',
    'You can change the speed. Slow it down for hard material, and speed it up for familiar ideas. The voice comes from your own device, so it also works without a connection.',
    'Listening is a way to read, not a shortcut around it. Tap any paragraph to move your place and the voice will continue from there.' ] },
  { title: 'Helping the library grow', paragraphs: [
    'A free library only stays free if the rights are clear. If you see a book that should not be here, or a licence that looks wrong, use Report this book. A person reviews every report.',
    'If you write, teach or publish, consider sharing your work under an open licence. One textbook shared this way can reach more students than a lifetime of classrooms.',
    'Thank you for reading. Close this guide, pull a book from any shelf, and keep going.' ] },
];
