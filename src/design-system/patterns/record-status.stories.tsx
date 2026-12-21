import type { Meta, StoryObj } from '@storybook/react-vite';

import { RecordStatus, type RecordKind } from './record-status.tsx';
import { STATUS_TONES } from './status-tones.ts';

const meta: Meta = { title: 'Patterns/Record status' };
export default meta;
type Story = StoryObj;

/** Every status the app shows, by kind: word, icon and tone together. */
export const EveryStatus: Story = {
  render: () => (
    <dl className="flex flex-col gap-4">
      {(Object.keys(STATUS_TONES) as RecordKind[]).map((kind) => (
        <div key={kind} className="flex flex-col gap-2">
          <dt className="font-semibold">{kind}</dt>
          <dd className="flex flex-wrap gap-2">
            {Object.keys(STATUS_TONES[kind]).map((status) => (
              <RecordStatus key={status} kind={kind} status={status as never} />
            ))}
          </dd>
        </div>
      ))}
    </dl>
  ),
};
