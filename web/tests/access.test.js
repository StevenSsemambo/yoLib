import { describe, it, expect } from 'vitest';
import { analyse, openState } from '../src/lib/access.js';

const asset = (o = {}) => ({ verification_status: 'verified', access_type: 'external', license_code: 'CC-BY', countries_allowed: null, ...o });
const get = (a, k) => a.stamps.find(s => s.k === k);

describe('analyse', () => {
  it('CC BY: everything allowed; download and share live at the source for link-outs', () => {
    const a = analyse([asset()], { country: 'UG' });
    expect(get(a, 'read').state).toBe('ok'); expect(get(a, 'translate').state).toBe('ok'); expect(get(a, 'ai').state).toBe('ok');
    expect(get(a, 'download').text).toBe('At the source');
  });
  it('ND blocks translate and AI', () => {
    const a = analyse([asset({ license_code: 'CC-BY-ND' })], {});
    expect(get(a, 'translate').text).toBe('Blocked'); expect(get(a, 'ai').state).toBe('bad'); expect(get(a, 'read').state).toBe('ok');
  });
  it('NC shows limits, and is blocked in commercial deployments', () => {
    expect(get(analyse([asset({ license_code: 'CC-BY-NC-SA' })], {}), 'read').text).toBe('Non-commercial');
    const c = analyse([asset({ license_code: 'CC-BY-NC-SA' })], { commercial: true });
    expect(get(c, 'read').text).toBe('Non-commercial only'); expect(c.readAsset).toBeNull();
  });
  it('public domain is region gated and reports where it is available', () => {
    const pd = asset({ license_code: 'PD', countries_allowed: ['US'] });
    expect(analyse([pd], { country: 'US' }).readAsset).toBeTruthy();
    const x = analyse([pd], { country: 'UG' });
    expect(x.readAsset).toBeNull(); expect(x.regionBlocked).toBe(true); expect(x.countries).toEqual(['US']); expect(get(x, 'read').text).toBe('Not in your region');
  });
  it('link-out only opens the source and blocks the rest', () => {
    const a = analyse([asset({ license_code: 'LINK' })], {});
    expect(get(a, 'read').text).toBe('Opens source'); expect(get(a, 'download').state).toBe('bad'); expect(get(a, 'ai').state).toBe('bad');
  });
  it('unverified assets give nothing', () => {
    expect(analyse([asset({ verification_status: 'pending' })], {}).readAsset).toBeNull();
  });
});
describe('openState', () => {
  it('colours spines', () => {
    expect(openState(['CC-BY'])).toBe('ok'); expect(openState(['CC-BY-ND'])).toBe('warn'); expect(openState(['LINK'])).toBe('bad'); expect(openState([])).toBe('bad');
  });
});
