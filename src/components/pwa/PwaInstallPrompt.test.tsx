import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PwaInstallPrompt } from './PwaInstallPrompt';

interface FakeInstallPrompt {
  prompt: ReturnType<typeof vi.fn>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function fakeInstallPrompt(outcome: 'accepted' | 'dismissed' = 'accepted'): FakeInstallPrompt {
  return {
    prompt: vi.fn(async () => undefined),
    userChoice: Promise.resolve({ outcome }),
  };
}

function renderAndShowPrompt() {
  render(<PwaInstallPrompt />);
  act(() => {
    vi.advanceTimersByTime(4000);
  });
  return screen.getByRole('button', { name: /installer l'application/i });
}

describe('PwaInstallPrompt', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Linux; Android 14; SM-G991B) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36',
      configurable: true,
    });
    window.localStorage.clear();
    window.__moziceInstallPrompt = undefined;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
    window.__moziceInstallPrompt = undefined;
    window.localStorage.clear();
  });

  it('launches the native install prompt directly when the button is clicked', async () => {
    const installPrompt = fakeInstallPrompt();
    window.__moziceInstallPrompt = installPrompt as never;

    const button = renderAndShowPrompt();
    fireEvent.click(button);

    expect(installPrompt.prompt).toHaveBeenCalledTimes(1);
  });

  it('falls back to the manual guide only when no native prompt is available', () => {
    const button = renderAndShowPrompt();
    fireEvent.click(button);

    expect(screen.getByText(/en haut à droite du navigateur/i)).toBeTruthy();
  });
});
