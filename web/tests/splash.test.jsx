import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../src/App.jsx';

beforeEach(() => { cleanup(); localStorage.clear(); localStorage.setItem('os:country', 'US'); location.hash = ''; sessionStorage.removeItem('os:splash'); });

describe('splash', () => {
  it('shows the logo, name, tagline and company, then dismisses on tap and is not shown again', async () => {
    const u = userEvent.setup(); render(<App />);
    const dlg = await screen.findByRole('dialog', { name: /YoLib, welcome/ });
    expect(dlg.textContent).toMatch(/Every book\. Every reader\./); expect(dlg.textContent).toMatch(/SayMyTech Developers/);
    expect(dlg.querySelector('svg[role="img"]')).toBeTruthy();
    await u.click(dlg);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /welcome/ })).toBeNull());
    expect(sessionStorage.getItem('os:splash')).toBe('1');
    cleanup(); render(<App />);
    expect(screen.queryByRole('dialog', { name: /welcome/ })).toBeNull();
  });
  it('is skipped for shared deep links', () => {
    location.hash = '#/wing/science'; render(<App />);
    expect(screen.queryByRole('dialog', { name: /welcome/ })).toBeNull();
  });
  it('brands the header and settings', async () => {
    sessionStorage.setItem('os:splash', '1'); const u = userEvent.setup(); render(<App />);
    expect(screen.getByRole('button', { name: 'YoLib home' })).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'Settings' }));
    expect((await screen.findByRole('dialog', { name: 'Settings' })).textContent).toMatch(/YoLib 0\.6 · from SayMyTech Developers/);
  });
});
