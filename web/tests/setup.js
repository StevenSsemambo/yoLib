import 'fake-indexeddb/auto';
if (typeof Element !== 'undefined') {
  await import('@testing-library/dom');
  Element.prototype.scrollIntoView = () => {};
  sessionStorage.setItem('os:splash', '1');   // skip the splash in tests unless a test removes this
}
