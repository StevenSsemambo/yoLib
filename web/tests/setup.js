import '@testing-library/dom';
import 'fake-indexeddb/auto';
Element.prototype.scrollIntoView = () => {};
sessionStorage.setItem('os:splash', '1');   // skip the splash in tests unless a test removes this
