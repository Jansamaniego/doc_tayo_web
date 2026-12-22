import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import { describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/render.tsx';

import { Avatar } from './avatar.tsx';
import { BranchSelector, ClinicSwitcher } from './clinic-switcher.tsx';
import { PageHeader } from './page-header.tsx';
import { UserMenu } from './user-menu.tsx';

describe('Avatar', () => {
  it('shows initials, hidden from screen readers (the name is always written next to it)', () => {
    renderWithProviders(<Avatar name="Ana Cruz" />);
    const initials = screen.getByText('AC');
    expect(initials).toHaveAttribute('aria-hidden', 'true');
  });

  it('copes with one word, extra spaces and no name', () => {
    const { rerender } = renderWithProviders(<Avatar name="Madonna" />);
    expect(screen.getByText('M')).toBeInTheDocument();
    rerender(<Avatar name="  juan   dela   cruz " />);
    expect(screen.getByText('JC')).toBeInTheDocument();
    rerender(<Avatar name="" />);
    expect(screen.getByText('?')).toBeInTheDocument();
  });
});

describe('Avatar tints (plans/17-ui-revamp.md §2.7)', () => {
  const TINTS = ['bg-accent-green', 'bg-accent-cool', 'bg-accent-warm'];
  const tintOf = (element: HTMLElement): string | undefined =>
    TINTS.find((tint) => element.classList.contains(tint));

  it('takes one of three tints with its matching text colour', () => {
    renderWithProviders(<Avatar name="Ana Cruz" id="user-1" />);
    const avatar = screen.getByText('AC');
    const tint = tintOf(avatar);
    expect(tint).toBeDefined();
    expect(avatar).toHaveClass(tint?.replace('bg-', 'text-on-') ?? 'missing');
  });

  it('keeps the same tint for the same person, even after a rename', () => {
    const { rerender } = renderWithProviders(<Avatar name="Ana Cruz" id="user-7" />);
    const before = tintOf(screen.getByText('AC'));
    rerender(<Avatar name="Ana Reyes" id="user-7" />);
    expect(tintOf(screen.getByText('AR'))).toBe(before);
  });

  it('spreads people over all three tints', () => {
    const seen = new Set<string | undefined>();
    for (let index = 0; index < 30; index += 1) {
      const { unmount } = renderWithProviders(<Avatar name="Ana Cruz" id={`user-${index}`} />);
      seen.add(tintOf(screen.getByText('AC')));
      unmount();
    }
    expect([...seen].sort()).toEqual([...TINTS].sort());
  });

  it.each([
    ['sm', 'size-8'],
    ['md', 'size-10'],
    ['lg', 'size-14'],
  ] as const)('comes in size %s', (size, className) => {
    renderWithProviders(<Avatar name="Ana Cruz" size={size} />);
    expect(screen.getByText('AC')).toHaveClass(className);
  });
});

describe('ClinicSwitcher', () => {
  const CLINICS = [
    { id: 'a', name: 'Sunrise Clinic', status: 'active' as const },
    { id: 'b', name: 'Harbor Clinic', status: 'active' as const },
    { id: 'c', name: 'Old Town Clinic', status: 'suspended' as const },
  ];

  it('shows just the clinic name, in full, when there is only one (no dropdown)', () => {
    renderWithProviders(
      <ClinicSwitcher clinics={CLINICS.slice(0, 1)} currentId="a" onSelect={() => undefined} />,
    );
    expect(screen.getByText('Sunrise Clinic')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows the current clinic in full on a button that says it switches', async () => {
    renderWithProviders(
      <ClinicSwitcher clinics={CLINICS} currentId="a" onSelect={() => undefined} />,
    );
    const button = screen.getByRole('button', { name: /Sunrise Clinic/ });
    expect(button).toHaveTextContent('Switch clinic');
    await userEvent.click(button);
    expect(await screen.findAllByRole('menuitemradio')).toHaveLength(3);
  });

  it('lists a suspended clinic as unavailable, in words, and does not let it be chosen', async () => {
    const onSelect = vi.fn();
    renderWithProviders(<ClinicSwitcher clinics={CLINICS} currentId="a" onSelect={onSelect} />);
    await userEvent.click(screen.getByRole('button', { name: /Sunrise Clinic/ }));
    const suspended = await screen.findByRole('menuitemradio', { name: /Old Town Clinic/ });
    expect(suspended).toHaveTextContent('Suspended');
    expect(suspended).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(suspended);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('chooses another clinic', async () => {
    const onSelect = vi.fn();
    renderWithProviders(<ClinicSwitcher clinics={CLINICS} currentId="a" onSelect={onSelect} />);
    await userEvent.click(screen.getByRole('button', { name: /Sunrise Clinic/ }));
    await userEvent.click(await screen.findByRole('menuitemradio', { name: 'Harbor Clinic' }));
    expect(onSelect).toHaveBeenCalledWith('b');
  });

  it('has no accessibility violations', async () => {
    const { container } = renderWithProviders(
      <ClinicSwitcher clinics={CLINICS} currentId="a" onSelect={() => undefined} />,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('BranchSelector', () => {
  it('is a labelled select showing branch names in full', async () => {
    const onChange = vi.fn();
    renderWithProviders(
      <BranchSelector
        branches={[
          { id: '1', name: 'Main' },
          { id: '2', name: 'Quezon City Annex' },
        ]}
        value="1"
        onChange={onChange}
      />,
    );
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Branch' }),
      'Quezon City Annex',
    );
    expect(onChange).toHaveBeenCalledWith('2');
  });
});

describe('UserMenu', () => {
  it('shows the name and opens a menu with words for every action', async () => {
    const handlers = { onAccount: vi.fn(), onSignOut: vi.fn(), onSignOutEverywhere: vi.fn() };
    renderWithProviders(<UserMenu name="Ana Cruz" {...handlers} />);
    const button = screen.getByRole('button', { name: /Ana Cruz/ });
    await userEvent.click(button);
    expect(await screen.findByRole('menuitem', { name: 'My account' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Sign out on all devices' }));
    expect(handlers.onSignOutEverywhere).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: /Ana Cruz/ }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }));
    expect(handlers.onSignOut).toHaveBeenCalled();
  });

  it('keeps the avatar, the name and the chevron on one line (plans/17-ui-revamp.md R11)', () => {
    renderWithProviders(
      <UserMenu
        name="Dr. Olivia Owner"
        onSignOut={() => undefined}
        onSignOutEverywhere={() => undefined}
      />,
    );
    const button = screen.getByRole('button', { name: 'Dr. Olivia Owner' });
    expect(button).toHaveClass('flex-nowrap', 'whitespace-nowrap');
    expect(screen.getByText('Dr. Olivia Owner', { selector: 'button span' })).toHaveClass(
      'truncate',
    );
  });

  it('on a phone shows the avatar and the chevron, keeps the name for screen readers, and names the person at the top of the menu', async () => {
    renderWithProviders(
      <UserMenu
        name="Dr. Olivia Owner"
        onSignOut={() => undefined}
        onSignOutEverywhere={() => undefined}
      />,
    );
    const button = screen.getByRole('button', { name: 'Dr. Olivia Owner' });
    expect(within(button).getByText('Dr. Olivia Owner')).toHaveClass('sr-only', 'sm:not-sr-only');
    await userEvent.click(button);
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByText('Dr. Olivia Owner')).toBeInTheDocument();
  });

  // plans/16-filipino.md 16.1: the language is chosen from the same menu, once there is a choice.
  describe('the language choice', () => {
    const language = {
      label: 'Language · Wika',
      value: 'en',
      options: [
        { value: 'en', label: 'English', lang: 'en' },
        { value: 'fil', label: 'Filipino', lang: 'fil' },
      ],
      onChange: vi.fn(),
    };

    it('lists each language, marks the current one, and picks another', async () => {
      renderWithProviders(
        <UserMenu
          name="Ana Cruz"
          onSignOut={() => undefined}
          onSignOutEverywhere={() => undefined}
          language={language}
        />,
      );
      await userEvent.click(screen.getByRole('button', { name: /Ana Cruz/ }));
      const group = await screen.findByRole('group', { name: 'Language · Wika' });
      const english = within(group).getByRole('menuitemradio', { name: 'English' });
      const filipino = within(group).getByRole('menuitemradio', { name: 'Filipino' });
      expect(english).toHaveAttribute('aria-checked', 'true');
      expect(filipino).toHaveAttribute('aria-checked', 'false');
      expect(filipino).toHaveAttribute('lang', 'fil');
      // The menu sits in a portal outside the test's landmarks, as in the open-menu check below.
      expect(
        await axe(document.body, { rules: { region: { enabled: false } } }),
      ).toHaveNoViolations();
      await userEvent.click(filipino);
      expect(language.onChange).toHaveBeenCalledWith('fil');
    });

    it('is not there when there is no choice to make', async () => {
      renderWithProviders(
        <UserMenu
          name="Ana Cruz"
          onSignOut={() => undefined}
          onSignOutEverywhere={() => undefined}
        />,
      );
      await userEvent.click(screen.getByRole('button', { name: /Ana Cruz/ }));
      await screen.findByRole('menu');
      expect(screen.queryByRole('menuitemradio')).not.toBeInTheDocument();
    });
  });

  it('works from the keyboard and returns focus to its button', async () => {
    renderWithProviders(
      <UserMenu
        name="Ana Cruz"
        onAccount={() => undefined}
        onSignOut={() => undefined}
        onSignOutEverywhere={() => undefined}
      />,
    );
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await screen.findByRole('menu');
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: /Ana Cruz/ })).toHaveFocus();
  });

  it('has no accessibility violations, closed and open', async () => {
    const { container } = renderWithProviders(
      <UserMenu
        name="Ana Cruz"
        onAccount={() => undefined}
        onSignOut={() => undefined}
        onSignOutEverywhere={() => undefined}
      />,
    );
    expect(await axe(container)).toHaveNoViolations();
    await userEvent.click(screen.getByRole('button', { name: /Ana Cruz/ }));
    await screen.findByRole('menu');
    expect(
      await axe(document.body, { rules: { region: { enabled: false } } }),
    ).toHaveNoViolations();
  });
});

describe('PageHeader', () => {
  it('breaks a long title or lead rather than pushing the page sideways', () => {
    renderWithProviders(<PageHeader title="Edit service" lead="Averyveryverylongservicename" />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveClass('break-words');
    expect(screen.getByText('Averyveryverylongservicename')).toHaveClass('break-words');
  });

  it('has the one level-1 heading of the page', () => {
    renderWithProviders(<PageHeader title="Branches" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Branches' })).toBeInTheDocument();
  });

  it('puts a back link above the title, and a lead line and details under it (plans/17-ui-revamp.md §4)', () => {
    renderWithProviders(
      <PageHeader
        title="Pedro Bautista"
        back={<a href="/patients">All patients</a>}
        lead="Front desk and visits"
        details={<span>P-000006</span>}
      />,
    );
    const back = screen.getByRole('link', { name: 'All patients' });
    const heading = screen.getByRole('heading', { level: 1, name: 'Pedro Bautista' });
    expect(back.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('Front desk and visits')).toBeInTheDocument();
    expect(screen.getByText('P-000006')).toBeInTheDocument();
  });

  it('lets a long name in the title break rather than push the page sideways', () => {
    renderWithProviders(<PageHeader title="Elena E2eregister1797875690378" />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveClass('break-words');
  });

  it('gives the back link a 44 px target, whatever link the page passes in', () => {
    renderWithProviders(
      <PageHeader title="Pedro Bautista" back={<a href="/patients">All patients</a>} />,
    );
    const wrapper = screen.getByRole('link', { name: 'All patients' }).parentElement;
    expect(wrapper).toHaveClass('*:min-h-target', '*:inline-flex', '*:items-center');
  });

  it('keeps the title and the actions on one row from md, and stacks them on phones', () => {
    renderWithProviders(<PageHeader title="Patients" primaryAction={<button>Register</button>} />);
    const row = screen.getByRole('heading', { level: 1 }).closest('[data-page-header-row]');
    expect(row).toHaveClass('flex-col', 'md:flex-row', 'md:items-start', 'md:justify-between');
  });

  it('has one primary action, and the others in a labelled "More actions" overflow', async () => {
    const onExport = vi.fn();
    renderWithProviders(
      <PageHeader
        title="Branches"
        primaryAction={<button>Add branch</button>}
        moreActions={[
          { label: 'Export list', onSelect: onExport },
          { label: 'Print list', onSelect: () => undefined },
        ]}
      />,
    );
    expect(screen.getByRole('button', { name: 'Add branch' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Export list' }));
    expect(onExport).toHaveBeenCalled();
  });

  it('has no overflow button without secondary actions', () => {
    renderWithProviders(<PageHeader title="Branches" />);
    expect(screen.queryByRole('button', { name: 'More actions' })).not.toBeInTheDocument();
  });

  it('has no accessibility violations', async () => {
    const { container } = renderWithProviders(
      <PageHeader
        title="Edit branch"
        back={<a href="/branches">All branches</a>}
        lead="Main branch"
        primaryAction={<button>Save</button>}
        moreActions={[{ label: 'Archive', onSelect: () => undefined }]}
      />,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
