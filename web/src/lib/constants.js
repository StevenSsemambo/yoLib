export const WINGS = [
  { slug: 'science', name: 'Science', code: '500', blurb: 'Life and physical sciences, from cells to galaxies.' },
  { slug: 'mathematics', name: 'Mathematics', code: '510', blurb: 'Calculus, algebra and statistics with worked examples.' },
  { slug: 'technology', name: 'Technology', code: '000', blurb: 'Programming and digital culture.' },
  { slug: 'business', name: 'Business', code: '650', blurb: 'Economics, accounting and management.' },
  { slug: 'social-sciences', name: 'Social Sciences', code: '300', blurb: 'Society, mind and government.' },
  { slug: 'literature', name: 'Literature', code: '800', blurb: 'Classic novels and children\u2019s favourites.' },
];
export const SORTS = [
  ['title', 'Title A\u2013Z'], ['author', 'Author A\u2013Z'], ['pop', 'Most popular'],
  ['newest', 'Newest published'], ['oldest', 'Oldest published'], ['open', 'Most open first'],
];
export const PALETTE = ['#7a2e3b', '#23506b', '#35603f', '#8a6a1f', '#4b3a6e', '#6b3f2a', '#2d5f5d', '#8c4a2f', '#3d4f7c', '#5a6b2a', '#6e2f55', '#2f4858'];
export const COUNTRIES = ['US', 'GB', 'CA', 'AU', 'UG', 'KE', 'TZ', 'RW', 'NG', 'GH', 'ZA', 'ET', 'EG', 'IN', 'PK', 'BD', 'PH', 'DE', 'FR', 'ES', 'IT', 'BR', 'MX', 'JP', 'CN'];
export const hashCode = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
export const slugify = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const titleKey = t => String(t || '').replace(/^(the|a|an)\s+/i, '').toLowerCase();
