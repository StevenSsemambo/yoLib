import { test } from 'node:test';
import assert from 'node:assert/strict';
import { permissions, parseLicenseUrl, canPublish } from '../src/lib/licenseGate.js';

const base = { verification_status:'verified', access_type:'hosted', countries_allowed:null };

test('CC BY allows everything', () => {
  const p = permissions({ ...base, license_code:'CC-BY' });
  assert.deepEqual([p.read,p.download,p.share,p.translate,p.ai], [true,true,true,true,true]);
});
test('ND blocks translate and AI but allows read/download', () => {
  const p = permissions({ ...base, license_code:'CC-BY-ND' });
  assert.equal(p.translate, false); assert.equal(p.ai, false); assert.equal(p.download, true);
});
test('NC licences are blocked in commercial deployments', () => {
  const a = { ...base, license_code:'CC-BY-NC-SA' };
  const p = permissions(a, { commercial:true });
  assert.equal(p.read, false); assert.equal(p.reason, 'noncommercial');
  assert.equal(permissions(a).read, true);
});
test('public domain is region gated', () => {
  const a = { ...base, license_code:'PD', countries_allowed:['US'] };
  assert.equal(permissions(a, { country:'us' }).read, true);
  assert.equal(permissions(a, { country:'DE' }).read, false);
  assert.equal(permissions(a, {}).read, false);
});
test('unverified or unknown assets get nothing', () => {
  assert.equal(permissions({ ...base, license_code:'CC-BY', verification_status:'pending' }).read, false);
  assert.equal(permissions({ ...base, license_code:'MYSTERY' }).read, false);
});
test('link-out assets never download or share', () => {
  const p = permissions({ verification_status:'verified', access_type:'external', license_code:'LINK' });
  assert.equal(p.download, false); assert.equal(p.share, false); assert.equal(p.external, true);
});
test('licence URL parsing only trusts Creative Commons URLs', () => {
  assert.equal(parseLicenseUrl('https://creativecommons.org/licenses/by-sa/4.0/'), 'CC-BY-SA');
  assert.equal(parseLicenseUrl('https://creativecommons.org/publicdomain/zero/1.0/'), 'CC0');
  assert.equal(parseLicenseUrl('free to read'), null);
  assert.equal(parseLicenseUrl(''), null);
});
test('importer refuses records the database would refuse', () => {
  const src = { allowlisted:true };
  const ok = { access_type:'hosted', license_code:'CC-BY', license_url:'x', license_evidence:'y' };
  assert.equal(canPublish({ access_type:'hosted', license_code:null }, src).ok, false);
  assert.equal(canPublish({ ...ok, license_code:'LINK' }, src).ok, false);
  assert.equal(canPublish(ok, { allowlisted:false }).ok, false);
  assert.equal(canPublish(ok, src).ok, true);
});

test("wildcard country '*' opens a public-domain asset everywhere", () => {
  const a = { ...base, license_code: 'PD', countries_allowed: ['*'] };
  assert.equal(permissions(a, { country: 'UG' }).read, true); assert.equal(permissions(a, {}).read, true); assert.equal(permissions(a, { country: 'DE' }).reason, null);
});
