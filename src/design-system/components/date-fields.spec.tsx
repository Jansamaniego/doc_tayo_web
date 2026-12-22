import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { axe } from 'vitest-axe';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { activateLocale } from '@/i18n/index.ts';
import { renderWithProviders } from '@/test/render.tsx';

import {
  DateField,
  DatePicker,
  DateRangePicker,
  PartialDateField,
  TimeField,
} from './date-fields.tsx';

function DateHarness({
  initial = '',
  min,
  max,
  onChange = () => undefined,
  error,
}: {
  initial?: string;
  min?: string;
  max?: string;
  onChange?: (v: string) => void;
  error?: string;
}) {
  const [value, setValue] = useState(initial);
  return (
    <DateField
      legend="Date of birth"
      value={value}
      min={min}
      max={max}
      error={error}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

describe('DateField', () => {
  it('is a group with a legend and three labelled parts, month by name', () => {
    renderWithProviders(<DateHarness />);
    const group = screen.getByRole('group', { name: 'Date of birth' });
    expect(within(group).getByLabelText('Month').tagName).toBe('SELECT');
    expect(within(group).getByLabelText('Day')).toBeInTheDocument();
    expect(within(group).getByLabelText('Year')).toBeInTheDocument();
    const months = within(within(group).getByLabelText('Month')).getAllByRole('option');
    expect(months.map((option) => option.textContent)).toContain('November');
    expect(months).toHaveLength(13); // 12 months and an empty first choice
  });

  it('shows the parts of an existing value', () => {
    renderWithProviders(<DateHarness initial="1980-03-08" />);
    expect(screen.getByLabelText('Month')).toHaveValue('3');
    expect(screen.getByLabelText('Day')).toHaveValue('8');
    expect(screen.getByLabelText('Year')).toHaveValue('1980');
  });

  it('reports a full date as YYYY-MM-DD once all three parts are filled, and "" before', async () => {
    const onChange = vi.fn();
    renderWithProviders(<DateHarness onChange={onChange} />);
    await userEvent.selectOptions(screen.getByLabelText('Month'), 'November');
    expect(onChange).toHaveBeenLastCalledWith('');
    await userEvent.type(screen.getByLabelText('Day'), '21');
    await userEvent.type(screen.getByLabelText('Year'), '2026');
    expect(onChange).toHaveBeenLastCalledWith('2026-11-21');
  });

  it('never erases what was typed, even while incomplete or invalid', async () => {
    renderWithProviders(<DateHarness />);
    await userEvent.type(screen.getByLabelText('Day'), '31');
    await userEvent.selectOptions(screen.getByLabelText('Month'), 'February');
    await userEvent.type(screen.getByLabelText('Year'), '2026');
    expect(screen.getByLabelText('Day')).toHaveValue('31');
    expect(screen.getByLabelText('Year')).toHaveValue('2026');
  });

  it('says in words when the date does not exist', async () => {
    const onChange = vi.fn();
    renderWithProviders(<DateHarness onChange={onChange} />);
    await userEvent.type(screen.getByLabelText('Day'), '30');
    await userEvent.selectOptions(screen.getByLabelText('Month'), 'February');
    await userEvent.type(screen.getByLabelText('Year'), '2026');
    expect(screen.getByText('That date does not exist.')).toBeInTheDocument();
    // aria-invalid is not valid on a group: the parts themselves are marked.
    expect(screen.getByLabelText('Day')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Day')).toHaveAccessibleDescription('That date does not exist.');
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('enforces a minimum, in words', () => {
    renderWithProviders(<DateHarness initial="2020-01-01" min="2025-01-01" max="2026-12-31" />);
    expect(screen.getByText('Choose a date on or after Jan 1, 2025.')).toBeInTheDocument();
  });

  it('enforces the maximum too', () => {
    renderWithProviders(<DateHarness initial="2030-01-01" min="2025-01-01" max="2026-12-31" />);
    expect(screen.getByText('Choose a date on or before Dec 31, 2026.')).toBeInTheDocument();
  });

  it('shows an error from the form under the group', () => {
    renderWithProviders(<DateHarness error="Enter the date of birth." />);
    expect(screen.getByText('Enter the date of birth.')).toBeInTheDocument();
  });

  it('is reached with Tab in reading order: month, day, year', async () => {
    renderWithProviders(<DateHarness />);
    await userEvent.tab();
    expect(screen.getByLabelText('Month')).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByLabelText('Day')).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByLabelText('Year')).toHaveFocus();
  });

  it('has no accessibility violations', async () => {
    const { container } = renderWithProviders(
      <>
        <DateHarness />
        <DateHarness initial="2026-02-30" error="Check the date." />
      </>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('DatePicker', () => {
  function Harness({ initial = '2026-11-20' }: { initial?: string }) {
    const [value, setValue] = useState(initial);
    return <DatePicker legend="Appointment date" value={value} onChange={setValue} />;
  }

  it('is the typed field plus an optional button to choose on a calendar', () => {
    renderWithProviders(<Harness />);
    expect(screen.getByLabelText('Day')).toHaveValue('20');
    const button = screen.getByRole('button', { name: 'Choose on calendar' });
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
  });

  it('names each day with the number that is shown on it, as a word (voice control: "click 25")', async () => {
    renderWithProviders(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: 'Choose on calendar' }));
    const dialog = await screen.findByRole('dialog', { name: 'Choose a date' });
    const days = within(within(dialog).getByRole('grid')).getAllByRole('button');
    expect(days.length).toBeGreaterThan(27);
    for (const day of days) {
      const shown = day.textContent;
      expect(day.getAttribute('aria-label')).toMatch(new RegExp(`\\b${shown}\\b`));
    }
    // The chosen day still says it is chosen.
    expect(
      within(dialog).getByRole('button', { name: 'Friday, November 20, 2026, selected' }),
    ).toBeInTheDocument();
  });

  it('opens a calendar on the month of the value and picks a day', async () => {
    renderWithProviders(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: 'Choose on calendar' }));
    const dialog = await screen.findByRole('dialog', { name: 'Choose a date' });
    expect(within(dialog).getByText(/November 2026/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: /November 25(th)?, 2026/ }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Day')).toHaveValue('25');
    expect(screen.getByLabelText('Month')).toHaveValue('11');
  });

  it('keeps the same calendar day for dates around a daylight-saving change (no time zone shift)', async () => {
    renderWithProviders(<Harness initial="2026-03-08" />);
    await userEvent.click(screen.getByRole('button', { name: 'Choose on calendar' }));
    const dialog = await screen.findByRole('dialog', { name: 'Choose a date' });
    await userEvent.click(within(dialog).getByRole('button', { name: /March 9(th)?, 2026/ }));
    expect(screen.getByLabelText('Day')).toHaveValue('9');
  });

  it('closes with Escape and gives focus back to the button', async () => {
    renderWithProviders(<Harness />);
    const button = screen.getByRole('button', { name: 'Choose on calendar' });
    await userEvent.click(button);
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('has no accessibility violations, closed and open', async () => {
    const { container } = renderWithProviders(<Harness />);
    expect(await axe(container)).toHaveNoViolations();
    await userEvent.click(screen.getByRole('button', { name: 'Choose on calendar' }));
    await screen.findByRole('dialog');
    expect(
      await axe(document.body, { rules: { region: { enabled: false } } }),
    ).toHaveNoViolations();
  });
});

describe('TimeField', () => {
  function Harness({
    initial = '',
    onChange = () => undefined,
    minuteStep,
  }: {
    initial?: string;
    onChange?: (v: string) => void;
    minuteStep?: number;
  }) {
    const [value, setValue] = useState(initial);
    return (
      <TimeField
        legend="Start time"
        value={value}
        minuteStep={minuteStep}
        onChange={(next) => {
          setValue(next);
          onChange(next);
        }}
      />
    );
  }

  it('names its first part, so a link in an error summary can focus it', () => {
    const { container } = renderWithProviders(
      <TimeField legend="Start time" name="start" value="" onChange={() => undefined} />,
    );
    expect(container.querySelector('[name="start"]')).toBe(screen.getByLabelText('Hour'));
  });

  it('is a group with labelled hour, minute and AM/PM, on a 12-hour clock', () => {
    renderWithProviders(<Harness />);
    const group = screen.getByRole('group', { name: 'Start time' });
    expect(within(group).getByLabelText('Hour')).toBeInTheDocument();
    expect(within(group).getByLabelText('Minute')).toBeInTheDocument();
    expect(within(group).getByLabelText('AM or PM')).toBeInTheDocument();
    expect(within(within(group).getByLabelText('Hour')).getAllByRole('option')).toHaveLength(13);
  });

  it('shows an existing 24-hour value on the 12-hour clock', () => {
    renderWithProviders(<Harness initial="14:30" />);
    expect(screen.getByLabelText('Hour')).toHaveValue('2');
    expect(screen.getByLabelText('Minute')).toHaveValue('30');
    expect(screen.getByLabelText('AM or PM')).toHaveValue('PM');
  });

  it.each([
    ['12', '00', 'AM', '00:00'],
    ['12', '30', 'PM', '12:30'],
    ['1', '05', 'AM', '01:05'],
    ['11', '55', 'PM', '23:55'],
  ])('turns %s:%s %s into %s', async (hour, minute, period, expected) => {
    const onChange = vi.fn();
    renderWithProviders(<Harness onChange={onChange} />);
    await userEvent.selectOptions(screen.getByLabelText('Hour'), hour);
    await userEvent.selectOptions(screen.getByLabelText('Minute'), minute);
    await userEvent.selectOptions(screen.getByLabelText('AM or PM'), period);
    expect(onChange).toHaveBeenLastCalledWith(expected);
  });

  it('reports "" until every part is chosen, and keeps the choices', async () => {
    const onChange = vi.fn();
    renderWithProviders(<Harness onChange={onChange} />);
    await userEvent.selectOptions(screen.getByLabelText('Hour'), '3');
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(screen.getByLabelText('Hour')).toHaveValue('3');
  });

  it('offers minutes in steps, but never drops a minute that is already set', () => {
    renderWithProviders(<Harness initial="09:07" minuteStep={15} />);
    const minutes = within(screen.getByLabelText('Minute'))
      .getAllByRole('option')
      .map((option) => option.textContent);
    expect(minutes).toContain('00');
    expect(minutes).toContain('15');
    expect(minutes).toContain('07');
    expect(minutes).not.toContain('05');
  });

  it('has no accessibility violations', async () => {
    const { container } = renderWithProviders(<Harness initial="14:30" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('DateRangePicker', () => {
  function Harness({
    initial = { from: '2026-11-01', to: '2026-11-30' },
  }: {
    initial?: { from: string; to: string };
  }) {
    const [range, setRange] = useState(initial);
    return <DateRangePicker legend="Report period" value={range} onChange={setRange} />;
  }

  const trigger = () =>
    within(screen.getByRole('group', { name: 'Report period' })).getByRole('button');

  it('shows the whole range on one button, in words, under its legend', () => {
    renderWithProviders(<Harness />);
    expect(trigger()).toHaveTextContent('Nov 1 – 30, 2026');
    expect(screen.queryByRole('group', { name: 'From' })).not.toBeInTheDocument();
  });

  it('says "Choose dates" while a date is missing', () => {
    renderWithProviders(<Harness initial={{ from: '2026-11-01', to: '' }} />);
    expect(trigger()).toHaveTextContent('Choose dates');
  });

  it('opens a calendar, and From and To dates that can be typed', async () => {
    renderWithProviders(<Harness />);
    await userEvent.click(trigger());
    const dialog = await screen.findByRole('dialog', { name: 'Report period' });
    expect(within(dialog).getByRole('grid')).toBeInTheDocument();
    expect(within(dialog).getByRole('group', { name: 'From' })).toBeInTheDocument();
    expect(within(dialog).getByRole('group', { name: 'To' })).toBeInTheDocument();
    // Typed fields only: a calendar button inside would open a second popover.
    expect(
      within(dialog).queryByRole('button', { name: 'Choose on calendar' }),
    ).not.toBeInTheDocument();
  });

  it('changes the range from a typed day, and the button follows', async () => {
    renderWithProviders(<Harness />);
    await userEvent.click(trigger());
    const to = within(await screen.findByRole('dialog')).getByRole('group', { name: 'To' });
    await userEvent.clear(within(to).getByLabelText('Day'));
    await userEvent.type(within(to).getByLabelText('Day'), '15');
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger()).toHaveTextContent('Nov 1 – 15, 2026');
    expect(trigger()).toHaveFocus();
  });

  it('picks the range on the calendar: the start, then the end', async () => {
    renderWithProviders(<Harness />);
    await userEvent.click(trigger());
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: /November 10, 2026/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: /November 12, 2026/ }));
    expect(trigger()).toHaveTextContent('Nov 10 – 12, 2026');
  });

  it('says in words when the end is before the start, also while closed', () => {
    renderWithProviders(<Harness initial={{ from: '2026-11-30', to: '2026-11-01' }} />);
    expect(
      screen.getByText('The end date must be on or after the start date.'),
    ).toBeInTheDocument();
  });

  it('has no accessibility violations, closed or open', async () => {
    const { container } = renderWithProviders(<Harness />);
    expect(await axe(container)).toHaveNoViolations();
    await userEvent.click(trigger());
    await screen.findByRole('dialog');
    expect(
      await axe(document.body, { rules: { region: { enabled: false } } }),
    ).toHaveNoViolations();
  });
});

describe('DateField: telling the form about a date that is typed but not usable', () => {
  const setup = (initial = '') => {
    const onIncompleteChange = vi.fn();
    renderWithProviders(
      <DateField
        legend="Date of birth"
        value={initial}
        onChange={() => undefined}
        onIncompleteChange={onIncompleteChange}
      />,
    );
    return onIncompleteChange;
  };
  const month = () => screen.getByLabelText('Month');
  const day = () => screen.getByLabelText('Day');
  const year = () => screen.getByLabelText('Year');

  it('is incomplete while only some parts are filled, and no longer once a real date is there', async () => {
    const incomplete = setup();
    await userEvent.selectOptions(month(), 'March');
    expect(incomplete).toHaveBeenLastCalledWith(true);
    await userEvent.type(day(), '8');
    await userEvent.type(year(), '1980');
    expect(incomplete).toHaveBeenLastCalledWith(false);
  });

  it('is incomplete for a date that does not exist', async () => {
    const incomplete = setup();
    await userEvent.selectOptions(month(), 'February');
    await userEvent.type(day(), '30');
    await userEvent.type(year(), '2020');
    expect(incomplete).toHaveBeenLastCalledWith(true);
  });

  it('is not incomplete when every part is cleared again', async () => {
    const incomplete = setup();
    await userEvent.type(day(), '8');
    await userEvent.clear(day());
    expect(incomplete).toHaveBeenLastCalledWith(false);
  });
});

describe('DateField in an error summary', () => {
  it('carries a name on its first part, so a summary link can focus it', () => {
    renderWithProviders(
      <DateField legend="Day of the visit" name="date" value="" onChange={() => undefined} />,
    );
    expect(screen.getByLabelText('Month')).toHaveAttribute('name', 'date');
  });
});

function PartialHarness({
  initial = '',
  onChange = () => undefined,
  onIncompleteChange,
}: {
  initial?: string;
  onChange?: (value: string) => void;
  onIncompleteChange?: (incomplete: boolean) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <PartialDateField
      legend="Onset"
      hint="As much as the patient remembers."
      optional
      today="2026-12-18"
      value={value}
      onIncompleteChange={onIncompleteChange}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

describe('PartialDateField (a year, then an optional month and day)', () => {
  it('is a group with a year, a month by name and a day, each labelled', async () => {
    const { container } = renderWithProviders(<PartialHarness />);
    const group = screen.getByRole('group', { name: /Onset/ });
    expect(within(group).getByLabelText('Year')).toBeInTheDocument();
    expect(within(group).getByLabelText('Month').tagName).toBe('SELECT');
    expect(within(group).getByLabelText('Day')).toBeInTheDocument();
    expect(within(group).getByLabelText('Year')).toHaveAccessibleDescription(
      'As much as the patient remembers.',
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows the parts of an existing value', () => {
    renderWithProviders(<PartialHarness initial="2018-03" />);
    expect(screen.getByLabelText('Year')).toHaveValue('2018');
    expect(screen.getByLabelText('Month')).toHaveValue('3');
    expect(screen.getByLabelText('Day')).toHaveValue('');
  });

  it('gives only what was entered: a year, then a month, then a day', async () => {
    const onChange = vi.fn();
    renderWithProviders(<PartialHarness onChange={onChange} />);
    await userEvent.type(screen.getByLabelText('Year'), '2018');
    expect(onChange).toHaveBeenLastCalledWith('2018');
    await userEvent.selectOptions(screen.getByLabelText('Month'), 'March');
    expect(onChange).toHaveBeenLastCalledWith('2018-03');
    await userEvent.type(screen.getByLabelText('Day'), '5');
    expect(onChange).toHaveBeenLastCalledWith('2018-03-05');
  });

  it.each([
    ['2018', '', '5', 'Choose the month of this day, or leave the day empty.'],
    ['2023', 'February', '30', 'That date does not exist.'],
    ['1899', '', '', 'Enter a year from 1900.'],
    ['2027', '', '', 'Choose a date that is not in the future.'],
  ])('refuses %s %s %s, keeping what was typed', async (year, month, day, message) => {
    const onChange = vi.fn();
    const onIncompleteChange = vi.fn();
    const { container } = renderWithProviders(
      <PartialHarness onChange={onChange} onIncompleteChange={onIncompleteChange} />,
    );
    await userEvent.type(screen.getByLabelText('Year'), year);
    if (month) await userEvent.selectOptions(screen.getByLabelText('Month'), month);
    if (day) await userEvent.type(screen.getByLabelText('Day'), day);
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText('Year')).toHaveAccessibleDescription(new RegExp(message));
    expect(screen.getByLabelText('Year')).toHaveValue(year);
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(onIncompleteChange).toHaveBeenLastCalledWith(true);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('says nothing while the year is being typed, but counts it as incomplete', async () => {
    const onIncompleteChange = vi.fn();
    renderWithProviders(<PartialHarness onIncompleteChange={onIncompleteChange} />);
    await userEvent.type(screen.getByLabelText('Year'), '20');
    // Only the hint describes it: no message yet.
    expect(screen.getByLabelText('Year')).toHaveAccessibleDescription(
      'As much as the patient remembers.',
    );
    expect(onIncompleteChange).toHaveBeenLastCalledWith(true);
    await userEvent.clear(screen.getByLabelText('Year'));
    expect(onIncompleteChange).toHaveBeenLastCalledWith(false);
  });

  it('puts the name on the year, so an error summary can focus the field', () => {
    renderWithProviders(
      <PartialDateField
        legend="Onset"
        name="onset"
        today="2026-12-18"
        value=""
        onChange={() => undefined}
      />,
    );
    expect(screen.getByLabelText('Year')).toHaveAttribute('name', 'onset');
  });
});

// plans/16-filipino.md 16.0: the calendar's words come from our formatters and messages, never the
// picker's English defaults.
describe('the calendar text follows the language', () => {
  function Harness() {
    const [value, setValue] = useState('2026-12-22');
    return <DatePicker legend="Visit date" value={value} onChange={setValue} />;
  }

  afterEach(async () => {
    await activateLocale('en');
  });

  it('names the month, the weekdays and the arrows in English', async () => {
    renderWithProviders(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: 'Choose on calendar' }));
    const dialog = await screen.findByRole('dialog', { name: 'Choose a date' });
    expect(within(dialog).getByRole('grid', { name: 'December 2026' })).toBeInTheDocument();
    // The weekday row is hidden from assistive technology (each day button names its weekday).
    expect(
      within(dialog).getByRole('columnheader', { name: 'Monday', hidden: true }),
    ).toHaveTextContent('Mon');
    expect(dialog.querySelector('[lang]')).toHaveAttribute('lang', 'en');
    expect(within(dialog).getByRole('button', { name: 'Next month' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Previous month' })).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: /Tuesday, December 22, 2026/ }),
    ).toBeInTheDocument();
  });

  it('names the months, the weekdays and the days in Filipino', async () => {
    await activateLocale('fil');
    renderWithProviders(<Harness />);
    const months = within(screen.getByLabelText('Buwan')).getAllByRole('option');
    expect(months.map((option) => option.textContent)).toContain('Disyembre');
    await userEvent.click(screen.getByRole('button', { name: 'Pumili sa kalendaryo' }));
    const dialog = await screen.findByRole('dialog', { name: 'Pumili ng petsa' });
    expect(within(dialog).getByText('Disyembre 2026')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Susunod na buwan' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Nakaraang buwan' })).toBeInTheDocument();
    expect(
      within(dialog).getByRole('columnheader', { name: 'Lunes', hidden: true }),
    ).toHaveTextContent('Lun');
    expect(dialog.querySelector('[lang]')).toHaveAttribute('lang', 'fil');
    expect(
      within(dialog).getByRole('button', { name: /Martes, Disyembre 22, 2026/ }),
    ).toBeInTheDocument();
    expect(await axe(dialog)).toHaveNoViolations();
  });
});
