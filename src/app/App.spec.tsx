import { act, render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';

import { notify } from '@/design-system/components/toast.tsx';
import { server } from '@/test/msw/server.ts';

import { App } from './App.tsx';

const API = 'http://localhost:3000/api/v1';

afterEach(() => {
  act(() => {
    notify.clear();
  });
});

describe('App', () => {
  // The toast region loads after the first screen (it is not needed to show it: plan.md §11), so a
  // confirmation sent before it has arrived waits for it instead of being lost.
  it('shows a confirmation sent while the app is still starting', async () => {
    server.use(
      http.post(`${API}/auth/refresh`, () =>
        HttpResponse.json(
          { error: { code: 'UNAUTHENTICATED', message: 'Sign in.' } },
          { status: 401 },
        ),
      ),
    );
    notify.success('Saved before the region was there.');
    render(<App />);
    expect(await screen.findByText('Saved before the region was there.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
  });
});
