import { describe, it, expect, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

describe('listen mode (text to speech)', () => {
  it('speaks the current paragraph, then moves on to the next when it finishes', async () => {
    const spoken = [];
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    window.speechSynthesis = { speak: u => spoken.push(u), cancel: vi.fn() };
    vi.resetModules();
    localStorage.clear(); localStorage.setItem('os:country', 'US'); localStorage.setItem('os:rdprefs', JSON.stringify({ view: 'scroll' })); location.hash = '#/read/d-guide';
    const { default: App } = await import('../src/App.jsx');
    const u = userEvent.setup(); render(<App />);
    await u.click(await screen.findByRole('button', { name: 'Listen' }));
    expect(spoken[0].text).toMatch(/A library is a promise/);
    spoken[0].onend();
    await vi.waitFor(() => expect(spoken.length).toBe(2));
    expect(spoken[1].text).toMatch(/Free books come from three places/);
    await u.click(screen.getByRole('button', { name: 'Pause' }));
    expect(window.speechSynthesis.cancel).toHaveBeenCalled();
    cleanup();
  });
});
