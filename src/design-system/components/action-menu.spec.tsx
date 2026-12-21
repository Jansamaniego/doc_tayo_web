import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/render.tsx';

import { ActionMenu } from './action-menu.tsx';

function renderMenu(over: Partial<Parameters<typeof ActionMenu>[0]> = {}) {
  const onNoShow = vi.fn();
  const onCancel = vi.fn();
  const view = renderWithProviders(
    <ActionMenu
      label={
        <>
          More <span className="sr-only">actions for Juan Dela Cruz</span>
        </>
      }
      items={[
        { key: 'no-show', label: 'No-show', onSelect: onNoShow },
        { key: 'cancel', label: 'Cancel appointment', onSelect: onCancel, tone: 'danger' },
      ]}
      {...over}
    />,
  );
  return { ...view, onNoShow, onCancel };
}

describe('ActionMenu (plans/17-ui-revamp.md §2.4: row actions)', () => {
  it('is a labelled button with visible text, named for the row it acts on', () => {
    renderMenu();
    const trigger = screen.getByRole('button', { name: 'More actions for Juan Dela Cruz' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(trigger).toHaveTextContent(/^More/);
  });

  it('opens a menu of the actions and runs the chosen one', async () => {
    const { onNoShow } = renderMenu();
    await userEvent.click(screen.getByRole('button', { name: /More/ }));
    const items = await screen.findAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual(['No-show', 'Cancel appointment']);
    await userEvent.click(screen.getByRole('menuitem', { name: 'No-show' }));
    await waitFor(() => {
      expect(onNoShow).toHaveBeenCalledOnce();
    });
  });

  it('runs the action once the menu has closed and focus is back on its button, so a dialog it opens keeps the focus', async () => {
    let focusedWhenRun: Element | null = null;
    renderMenu({
      items: [
        {
          key: 'archive',
          label: 'Archive',
          onSelect: () => {
            focusedWhenRun = document.activeElement;
          },
        },
      ],
    });
    const trigger = screen.getByRole('button', { name: /More/ });
    await userEvent.click(trigger);
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Archive' }));
    await waitFor(() => {
      expect(focusedWhenRun).toBe(trigger);
    });
  });

  it('works from the keyboard', async () => {
    const { onCancel } = renderMenu();
    screen.getByRole('button', { name: /More/ }).focus();
    await userEvent.keyboard('{Enter}');
    await screen.findByRole('menu');
    await userEvent.keyboard('{ArrowDown}{Enter}');
    await waitFor(() => {
      expect(onCancel).toHaveBeenCalledOnce();
    });
  });

  it('shows a destructive action in the danger colour, and items are 44 px tall', async () => {
    renderMenu();
    await userEvent.click(screen.getByRole('button', { name: /More/ }));
    const cancel = await screen.findByRole('menuitem', { name: 'Cancel appointment' });
    expect(cancel).toHaveClass('text-danger', 'min-h-target');
  });

  it('shows the work in progress on the button while an action runs', () => {
    renderMenu({ loading: true });
    expect(screen.getByRole('button', { name: /More/ })).toHaveAttribute('aria-busy', 'true');
  });

  it('renders nothing when there is no action', () => {
    const { container } = renderMenu({ items: [] });
    expect(container).toBeEmptyDOMElement();
  });

  it('has no accessibility violations, closed or open', async () => {
    const { container } = renderMenu();
    expect(await axe(container)).toHaveNoViolations();
    await userEvent.click(screen.getByRole('button', { name: /More/ }));
    await screen.findByRole('menu');
    // The menu is portalled to <body>; a component on its own has no page landmarks.
    expect(
      await axe(document.body, { rules: { region: { enabled: false } } }),
    ).toHaveNoViolations();
  });
});
