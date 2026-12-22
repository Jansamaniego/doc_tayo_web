import { useLingui } from '@lingui/react/macro';
import { CalendarDays, CircleAlert } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useId, useState, type ReactNode } from 'react';
import { DayPicker } from 'react-day-picker';
import 'react-day-picker/style.css';

import { documentLanguage, perLocale, type Locale } from '@/i18n/locale.ts';
import { cn } from '@/lib/cn.ts';
import { MIN_PARTIAL_YEAR, parsePartialDate, partialDateOf } from '@/lib/datetime/partial-date.ts';
import {
  comparePlainDates,
  formatPlainDate,
  formatPlainDateRange,
  localDateToPlainDate,
  parsePlainDate,
  plainDateToLocalDate,
  toPlainDate,
} from '@/lib/datetime/plain-date.ts';

import { Button } from './button.tsx';
import { controlClass } from './field.tsx';

const months = perLocale((locale) => {
  const month = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
  return Array.from({ length: 12 }, (_, index) => month.format(new Date(Date.UTC(2026, index, 1))));
});

interface PartsChrome {
  legend: string;
  hint?: string | undefined;
  error?: string | undefined;
  optional?: boolean | undefined;
  disabled?: boolean | undefined;
}

/** A group (fieldset + legend) of separately labelled parts, with hint and error linked to every part. */
function PartsGroup({
  legend,
  hint,
  error,
  optional,
  children,
}: PartsChrome & {
  children: (describedBy: string | undefined, invalid: true | undefined) => ReactNode;
}) {
  const { t } = useLingui();
  const id = useId();
  const describedBy =
    [hint ? `${id}-h` : undefined, error ? `${id}-e` : undefined].filter(Boolean).join(' ') ||
    undefined;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-label font-semibold">
        {legend}
        {optional && <span className="ml-2 font-normal text-ink-muted">{t`Optional`}</span>}
      </legend>
      {hint && (
        <p id={`${id}-h`} className="text-small text-ink-muted">
          {hint}
        </p>
      )}
      {children(describedBy, error ? true : undefined)}
      {error && (
        <p id={`${id}-e`} className="flex items-start gap-2 text-small font-semibold text-danger">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </fieldset>
  );
}

function Part({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-small font-semibold text-ink-secondary">
        {label}
      </label>
      {children(id)}
    </div>
  );
}

const digits = (value: string): string => value.replace(/\D/g, '');

export interface DateFieldProps extends PartsChrome {
  /** `YYYY-MM-DD`, or '' while empty or incomplete. */
  value: string;
  onChange: (value: string) => void;
  /** Earliest and latest allowed date, `YYYY-MM-DD`. */
  min?: string | undefined;
  max?: string | undefined;
  /**
   * True while something is typed that is not a real date. `value` is '' then, so a form that must not
   * silently drop a half-typed date needs this.
   */
  onIncompleteChange?: ((incomplete: boolean) => void) | undefined;
  /** Rendered after the parts (the DatePicker puts its calendar button here). */
  trailing?: ReactNode;
  /** Put on the month, so that a link in a form's error summary can focus the field. */
  name?: string | undefined;
}

interface DateParts {
  month: string;
  day: string;
  year: string;
}

function partsOf(value: string): DateParts {
  const parsed = parsePlainDate(value);
  return parsed
    ? { month: String(parsed.month), day: String(parsed.day), year: String(parsed.year) }
    : { month: '', day: '', year: '' };
}

function dateOf({ month, day, year }: DateParts): string {
  if (!month || !day || year.length !== 4) return '';
  const candidate = toPlainDate({ year: Number(year), month: Number(month), day: Number(day) });
  return parsePlainDate(candidate) ? candidate : '';
}

/**
 * Month (by name), day and year as three labelled parts: typing always works, the calendar is optional.
 * It deals in plain calendar dates only; no time zone. Never erases what was typed.
 */
export function DateField({
  legend,
  hint,
  error,
  optional,
  disabled,
  value,
  onChange,
  min,
  max,
  onIncompleteChange,
  trailing,
  name,
}: DateFieldProps) {
  const { t } = useLingui();
  const [parts, setParts] = useState<DateParts>(() => partsOf(value));

  // A value set from outside (a reset, a loaded record, the calendar) replaces the parts; our own
  // "" while incomplete does not. (Adjusting state while rendering, as React recommends.)
  const [seenValue, setSeenValue] = useState(value);
  if (value !== seenValue) {
    setSeenValue(value);
    if (value !== '' && value !== dateOf(parts)) setParts(partsOf(value));
  }

  function update(next: DateParts): void {
    setParts(next);
    const date = dateOf(next);
    onChange(date);
    onIncompleteChange?.(date === '' && Object.values(next).some((part) => part !== ''));
  }

  const complete = !!parts.month && !!parts.day && parts.year.length === 4;
  const date = dateOf(parts);
  let internal: string | undefined;
  if (complete && !date) internal = t`That date does not exist.`;
  else if (date && min && comparePlainDates(date, min) < 0) {
    const limit = formatPlainDate({ date: min, style: 'medium' });
    internal = t`Choose a date on or after ${limit}.`;
  } else if (date && max && comparePlainDates(date, max) > 0) {
    const limit = formatPlainDate({ date: max, style: 'medium' });
    internal = t`Choose a date on or before ${limit}.`;
  }

  return (
    <PartsGroup legend={legend} hint={hint} error={internal ?? error} optional={optional}>
      {(describedBy, invalid) => (
        <div className="flex flex-wrap items-end gap-3">
          <Part label={t`Month`}>
            {(id) => (
              <select
                id={id}
                name={name}
                disabled={disabled}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                value={parts.month}
                onChange={(event) => {
                  update({ ...parts, month: event.target.value });
                }}
                className={cn(controlClass({ invalid: !!invalid }), 'w-44')}
              >
                <option value="" />
                {months().map((name, index) => (
                  <option key={name} value={String(index + 1)}>
                    {name}
                  </option>
                ))}
              </select>
            )}
          </Part>
          <Part label={t`Day`}>
            {(id) => (
              <input
                id={id}
                disabled={disabled}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                inputMode="numeric"
                autoComplete="off"
                maxLength={2}
                value={parts.day}
                onChange={(event) => {
                  update({ ...parts, day: digits(event.target.value) });
                }}
                className={cn(
                  controlClass({ invalid: !!invalid }),
                  'w-20 text-center tabular-nums',
                )}
              />
            )}
          </Part>
          <Part label={t`Year`}>
            {(id) => (
              <input
                id={id}
                disabled={disabled}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                value={parts.year}
                onChange={(event) => {
                  update({ ...parts, year: digits(event.target.value) });
                }}
                className={cn(
                  controlClass({ invalid: !!invalid }),
                  'w-28 text-center tabular-nums',
                )}
              />
            )}
          </Part>
          {trailing}
        </div>
      )}
    </PartsGroup>
  );
}

export interface PartialDateFieldProps extends PartsChrome {
  /** `YYYY`, `YYYY-MM`, `YYYY-MM-DD`, or '' while empty, incomplete or refused. */
  value: string;
  onChange: (value: string) => void;
  /** Today in the clinic's zone (`YYYY-MM-DD`): a later date is refused. */
  today: string;
  /** True while something is typed that is not a date it accepts (`value` is '' then). */
  onIncompleteChange?: ((incomplete: boolean) => void) | undefined;
  /** Put on the year, so that a link in a form's error summary can focus the field. */
  name?: string | undefined;
}

interface PartialParts {
  year: string;
  month: string;
  day: string;
}

function partialPartsOf(value: string): PartialParts {
  const parsed = parsePartialDate(value);
  return {
    year: parsed ? String(parsed.year) : '',
    month: parsed?.month === undefined ? '' : String(parsed.month),
    day: parsed?.day === undefined ? '' : String(parsed.day),
  };
}

/**
 * What a patient remembers of a date: a year, then an optional month (by name) and day. It gives only
 * what was entered (`2018`, `2018-03`, `2018-03-05`); no time zone, never a date and time. Never
 * erases what was typed.
 */
export function PartialDateField({
  legend,
  hint,
  error,
  optional,
  disabled,
  value,
  onChange,
  today,
  onIncompleteChange,
  name,
}: PartialDateFieldProps) {
  const { t } = useLingui();
  const [parts, setParts] = useState<PartialParts>(() => partialPartsOf(value));
  const [seenValue, setSeenValue] = useState(value);
  if (value !== seenValue) {
    setSeenValue(value);
    const own = partialDateOf({ ...parts, today });
    if (value !== '' && !('value' in own && own.value === value)) setParts(partialPartsOf(value));
  }

  function update(next: PartialParts): void {
    setParts(next);
    const outcome = partialDateOf({ ...next, today });
    onChange('value' in outcome ? outcome.value : '');
    onIncompleteChange?.('problem' in outcome);
  }

  const outcome = partialDateOf({ ...parts, today });
  const problem = 'problem' in outcome ? outcome.problem : undefined;
  // A year still being typed is not wrong yet.
  const messages: Record<Exclude<typeof problem, undefined | 'year'>, string> = {
    'day-without-month': t`Choose the month of this day, or leave the day empty.`,
    'not-a-date': t`That date does not exist.`,
    'too-early': t`Enter a year from ${MIN_PARTIAL_YEAR}.`,
    'in-the-future': t`Choose a date that is not in the future.`,
  };
  const internal = problem && problem !== 'year' ? messages[problem] : undefined;

  return (
    <PartsGroup legend={legend} hint={hint} error={internal ?? error} optional={optional}>
      {(describedBy, invalid) => (
        <div className="flex flex-wrap items-end gap-3">
          <Part label={t`Year`}>
            {(id) => (
              <input
                id={id}
                name={name}
                disabled={disabled}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                value={parts.year}
                onChange={(event) => {
                  update({ ...parts, year: digits(event.target.value) });
                }}
                className={cn(
                  controlClass({ invalid: !!invalid }),
                  'w-28 text-center tabular-nums',
                )}
              />
            )}
          </Part>
          <Part label={t`Month`}>
            {(id) => (
              <select
                id={id}
                disabled={disabled}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                value={parts.month}
                onChange={(event) => {
                  update({ ...parts, month: event.target.value });
                }}
                className={cn(controlClass({ invalid: !!invalid }), 'w-44')}
              >
                <option value="" />
                {months().map((month, index) => (
                  <option key={month} value={String(index + 1)}>
                    {month}
                  </option>
                ))}
              </select>
            )}
          </Part>
          <Part label={t`Day`}>
            {(id) => (
              <input
                id={id}
                disabled={disabled}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                inputMode="numeric"
                autoComplete="off"
                maxLength={2}
                value={parts.day}
                onChange={(event) => {
                  update({ ...parts, day: digits(event.target.value) });
                }}
                className={cn(
                  controlClass({ invalid: !!invalid }),
                  'w-20 text-center tabular-nums',
                )}
              />
            )}
          </Part>
        </div>
      )}
    </PartsGroup>
  );
}

export type DatePickerProps = DateFieldProps;

const calendarText = perLocale((locale) => {
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
  return {
    day: format({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }),
    monthYear: format({ month: 'long', year: 'numeric' }),
    weekday: format({ weekday: 'long' }),
    shortWeekday: format({ weekday: 'short' }),
  };
});

/** The calendar's local `Date` is only a container for a calendar day: read it through UTC. */
const asUtcDay = (date: Date): Date =>
  new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));

const CALENDAR_POPOVER =
  'z-50 rounded-lg border border-divider bg-surface p-3 shadow-2 [--rdp-accent-background-color:var(--color-selected)] [--rdp-accent-color:var(--color-primary)] [--rdp-day-height:3rem] [--rdp-day-width:3rem] [--rdp-day_button-height:2.75rem] [--rdp-day_button-width:2.75rem] [--rdp-nav_button-height:2.75rem] [--rdp-nav_button-width:2.75rem] [--rdp-today-color:var(--color-primary)]';

/**
 * Every word of the calendar in the active language, never react-day-picker's English defaults
 * (plans/16-filipino.md 16.0). A day button shows "25", so its name must say "25" too ("25th" would
 * not match what is seen, and voice control could not press it): "Wednesday, November 25, 2026".
 */
function useCalendarText() {
  const { i18n, t } = useLingui();
  const text = calendarText();
  return {
    // react-day-picker would mark the calendar with its own date-fns locale (en-US).
    lang: documentLanguage(i18n.locale as Locale),
    labels: {
      labelDayButton: (
        date: Date,
        { today, selected }: { today?: boolean; selected?: boolean },
      ) => {
        const day = text.day.format(asUtcDay(date));
        const named = today ? t`Today, ${day}` : day;
        return selected ? t`${named}, selected` : named;
      },
      labelNext: () => t`Next month`,
      labelPrevious: () => t`Previous month`,
      labelGrid: (date: Date) => text.monthYear.format(asUtcDay(date)),
      labelWeekday: (date: Date) => text.weekday.format(asUtcDay(date)),
    },
    formatters: {
      formatCaption: (date: Date) => text.monthYear.format(asUtcDay(date)),
      formatWeekdayName: (date: Date) => text.shortWeekday.format(asUtcDay(date)),
    },
  };
}

/** Days outside min and max cannot be picked on a calendar. */
function outside({ min, max }: { min?: string | undefined; max?: string | undefined }) {
  return [
    ...(min ? [{ before: plainDateToLocalDate(min) }] : []),
    ...(max ? [{ after: plainDateToLocalDate(max) }] : []),
  ];
}

/** The typed DateField plus an optional calendar. The calendar is a convenience, never the only way. */
export function DatePicker(props: DatePickerProps) {
  const { t } = useLingui();
  const [open, setOpen] = useState(false);
  const calendar = useCalendarText();
  const selected = parsePlainDate(props.value) ? plainDateToLocalDate(props.value) : undefined;
  return (
    <DateField
      {...props}
      trailing={
        <Popover.Root open={open} onOpenChange={setOpen}>
          <Popover.Trigger asChild>
            <Button
              variant="secondary"
              icon={<CalendarDays className="size-5" />}
              disabled={props.disabled}
            >
              {t`Choose on calendar`}
            </Button>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              aria-label={t`Choose a date`}
              align="start"
              sideOffset={4}
              className={CALENDAR_POPOVER}
            >
              <DayPicker
                mode="single"
                {...calendar}
                {...(selected && { selected, defaultMonth: selected })}
                onSelect={(date) => {
                  if (date) {
                    props.onChange(localDateToPlainDate(date));
                    setOpen(false);
                  }
                }}
                disabled={outside({ min: props.min, max: props.max })}
              />
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      }
    />
  );
}

export interface TimeFieldProps extends PartsChrome {
  /** 24-hour `HH:mm`, or '' while empty or incomplete. */
  value: string;
  onChange: (value: string) => void;
  /** Minutes are offered in steps of this many (default 5). A minute already set is always kept. */
  minuteStep?: number | undefined;
  /** Put on the hour, so that a link in a form's error summary can focus the field. */
  name?: string | undefined;
}

interface TimeParts {
  hour: string;
  minute: string;
  period: '' | 'AM' | 'PM';
}

function timePartsOf(value: string): TimeParts {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return { hour: '', minute: '', period: '' };
  const hour24 = Number(match[1]);
  return {
    hour: String(hour24 % 12 || 12),
    minute: match[2] ?? '',
    period: hour24 >= 12 ? 'PM' : 'AM',
  };
}

function timeOf({ hour, minute, period }: TimeParts): string {
  if (!hour || !minute || !period) return '';
  const hour24 = (Number(hour) % 12) + (period === 'PM' ? 12 : 0);
  return `${String(hour24).padStart(2, '0')}:${minute}`;
}

/** Hour, minute and AM/PM as labelled selects on a 12-hour clock. */
export function TimeField({
  legend,
  hint,
  error,
  optional,
  disabled,
  value,
  onChange,
  minuteStep = 5,
  name,
}: TimeFieldProps) {
  const { t } = useLingui();
  const [parts, setParts] = useState<TimeParts>(() => timePartsOf(value));
  const [seenValue, setSeenValue] = useState(value);
  if (value !== seenValue) {
    setSeenValue(value);
    if (value !== '' && value !== timeOf(parts)) setParts(timePartsOf(value));
  }

  function update(next: TimeParts): void {
    setParts(next);
    onChange(timeOf(next));
  }

  const minutes = new Set<string>();
  for (let minute = 0; minute < 60; minute += minuteStep)
    minutes.add(String(minute).padStart(2, '0'));
  if (parts.minute) minutes.add(parts.minute);
  const sortedMinutes = [...minutes].sort();

  const select = (
    id: string,
    current: string,
    set: (next: string) => void,
    invalid: true | undefined,
    describedBy: string | undefined,
    options: ReactNode,
    fieldName?: string,
  ): ReactNode => (
    <select
      id={id}
      name={fieldName}
      disabled={disabled}
      aria-describedby={describedBy}
      aria-invalid={invalid}
      value={current}
      onChange={(event) => {
        set(event.target.value);
      }}
      className={cn(controlClass({ invalid: !!invalid }), 'w-28')}
    >
      <option value="" />
      {options}
    </select>
  );

  return (
    <PartsGroup legend={legend} hint={hint} error={error} optional={optional}>
      {(describedBy, invalid) => (
        <div className="flex flex-wrap items-end gap-3">
          <Part label={t`Hour`}>
            {(id) =>
              select(
                id,
                parts.hour,
                (hour) => {
                  update({ ...parts, hour });
                },
                invalid,
                describedBy,
                Array.from({ length: 12 }, (_, index) => (
                  <option key={index + 1} value={String(index + 1)}>
                    {index + 1}
                  </option>
                )),
                name,
              )
            }
          </Part>
          <Part label={t`Minute`}>
            {(id) =>
              select(
                id,
                parts.minute,
                (minute) => {
                  update({ ...parts, minute });
                },
                invalid,
                describedBy,
                sortedMinutes.map((minute) => (
                  <option key={minute} value={minute}>
                    {minute}
                  </option>
                )),
              )
            }
          </Part>
          <Part label={t`AM or PM`}>
            {(id) =>
              select(
                id,
                parts.period,
                (period) => {
                  update({ ...parts, period: period as TimeParts['period'] });
                },
                invalid,
                describedBy,
                <>
                  <option value="AM">{t`AM`}</option>
                  <option value="PM">{t`PM`}</option>
                </>,
              )
            }
          </Part>
        </div>
      )}
    </PartsGroup>
  );
}

export interface DateRangePickerProps {
  legend: string;
  value: { from: string; to: string };
  onChange: (value: { from: string; to: string }) => void;
  min?: string;
  max?: string;
}

/**
 * Two dates, From and To, on one button that says the range in words ("Nov 1 – 30, 2026"). It opens a
 * calendar (the start, then the end) and both dates as typed fields, so a keyboard user never needs the
 * calendar. The fields have no calendar button of their own: that would open a second popover.
 */
export function DateRangePicker({ legend, value, onChange, min, max }: DateRangePickerProps) {
  const { t } = useLingui();
  const calendar = useCalendarText();
  const [open, setOpen] = useState(false);
  /** The start picked on the calendar, while it waits for the end. */
  const [start, setStart] = useState<string | null>(null);
  const complete = !!parsePlainDate(value.from) && !!parsePlainDate(value.to);
  const reversed = complete && comparePlainDates(value.to, value.from) < 0;
  const reversedText = t`The end date must be on or after the start date.`;
  const selected = {
    from: parsePlainDate(value.from) ? plainDateToLocalDate(value.from) : undefined,
    to: parsePlainDate(value.to) ? plainDateToLocalDate(value.to) : undefined,
  };

  function pick(date: Date): void {
    const day = localDateToPlainDate(date);
    if (start === null) {
      setStart(day);
      onChange({ from: day, to: '' });
      return;
    }
    setStart(null);
    onChange(
      comparePlainDates(day, start) < 0 ? { from: day, to: start } : { from: start, to: day },
    );
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-label font-semibold">{legend}</legend>
      <Popover.Root
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          setStart(null);
        }}
      >
        <Popover.Trigger asChild>
          <Button
            variant="secondary"
            className="self-start whitespace-nowrap"
            icon={<CalendarDays className="size-5" />}
          >
            {complete && !reversed
              ? formatPlainDateRange({ from: value.from, to: value.to })
              : t`Choose dates`}
          </Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            aria-label={legend}
            align="start"
            sideOffset={4}
            className={cn(CALENDAR_POPOVER, 'flex max-w-[calc(100vw-2rem)] flex-col gap-4')}
          >
            <DayPicker
              mode="range"
              {...calendar}
              selected={selected}
              {...(selected.from && { defaultMonth: selected.from })}
              onSelect={(_range, date) => {
                pick(date);
              }}
              disabled={outside({ min, max })}
            />
            <div className="flex flex-wrap gap-6">
              <DateField
                legend={t`From`}
                value={value.from}
                min={min}
                max={max}
                onChange={(from) => {
                  onChange({ ...value, from });
                }}
              />
              <DateField
                legend={t`To`}
                value={value.to}
                min={min}
                max={max}
                error={reversed ? reversedText : undefined}
                onChange={(to) => {
                  onChange({ ...value, to });
                }}
              />
            </div>
            <Popover.Close asChild>
              <Button className="self-start">{t`Done`}</Button>
            </Popover.Close>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {reversed && !open && (
        <p className="flex items-start gap-2 text-small font-semibold text-danger">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <span>{reversedText}</span>
        </p>
      )}
    </fieldset>
  );
}
