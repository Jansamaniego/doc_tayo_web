import { useLingui } from '@lingui/react/macro';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import { Button } from '@/design-system/components/button.tsx';
import { DatePicker } from '@/design-system/components/date-fields.tsx';
import { addDays } from '@/lib/datetime/plain-date.ts';

export function DayPickerBar({
  date,
  today,
  onChange,
}: {
  date: string;
  today: string;
  onChange: (date: string) => void;
}) {
  const { t } = useLingui();
  return (
    <div className="flex flex-wrap items-end gap-4">
      <div className="flex flex-wrap gap-3">
        <Button
          variant="secondary"
          icon={<ChevronLeft className="size-5" />}
          onClick={() => {
            onChange(addDays({ date, days: -1 }));
          }}
        >
          {t`Previous day`}
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            onChange(today);
          }}
        >
          {t`Today`}
        </Button>
        <Button
          variant="secondary"
          icon={<ChevronRight className="size-5" />}
          onClick={() => {
            onChange(addDays({ date, days: 1 }));
          }}
        >
          {t`Next day`}
        </Button>
      </div>
      <DatePicker
        legend={t`Go to a day`}
        value={date}
        onChange={(next) => {
          // '' while the typed day is incomplete: the day shown stays.
          if (next !== '') onChange(next);
        }}
      />
    </div>
  );
}
