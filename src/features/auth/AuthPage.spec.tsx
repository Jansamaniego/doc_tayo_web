import { screen, within } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/render.tsx';

import { AuthPage } from './AuthPage.tsx';

const TAGLINE = 'Care runs smoother when the front desk and the doctor see the same day.';

describe('AuthPage', () => {
  it('has a brand panel in the clinic green, with the name, the line and shapes that are only decoration', () => {
    renderWithProviders(
      <AuthPage title="Sign in">
        <p>form</p>
      </AuthPage>,
    );
    const brand = screen.getByRole('banner');
    expect(brand).toHaveClass('bg-primary', 'text-on-primary');
    expect(within(brand).getByText('DocTayo')).toBeInTheDocument();
    expect(within(brand).getByText(TAGLINE)).toBeInTheDocument();
    for (const svg of brand.querySelectorAll('svg')) {
      expect(svg).toHaveAttribute('aria-hidden', 'true');
    }
  });

  it('puts the panel beside the form from 64em (40%), and a short band above it below that', () => {
    const { container } = renderWithProviders(
      <AuthPage title="Sign in">
        <p>form</p>
      </AuthPage>,
    );
    expect(container.firstElementChild).toHaveClass('flex-col', 'lg:flex-row');
    expect(screen.getByRole('banner')).toHaveClass('lg:w-2/5');
    // The line and the shapes wait for the wide layout; the band keeps only the name.
    expect(screen.getByText(TAGLINE)).toHaveClass('hidden', 'lg:block');
  });

  it('shows the heading and the form in the main area, with no card around them', () => {
    renderWithProviders(
      <AuthPage title="Sign in">
        <p>form</p>
      </AuthPage>,
    );
    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('id', 'main');
    expect(within(main).getByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
    expect(within(main).getByText('form')).toBeInTheDocument();
    expect(main).not.toHaveClass('shadow-1');
    expect(main.querySelector('.shadow-1')).toBeNull();
    expect(document.title).toBe('Sign in · DocTayo');
  });

  it('has no accessibility violations', async () => {
    const { container } = renderWithProviders(
      <AuthPage title="Sign in">
        <p>form</p>
      </AuthPage>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
