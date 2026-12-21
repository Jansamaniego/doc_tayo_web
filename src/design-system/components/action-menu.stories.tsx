import type { Meta, StoryObj } from '@storybook/react-vite';

import { ActionMenu } from './action-menu.tsx';

const meta: Meta<typeof ActionMenu> = { title: 'Components/Action menu', component: ActionMenu };
export default meta;
type Story = StoryObj<typeof ActionMenu>;

const items = [
  { key: 'edit', label: 'Edit', onSelect: () => undefined },
  { key: 'no-show', label: 'No-show', onSelect: () => undefined },
  {
    key: 'cancel',
    label: 'Cancel appointment',
    onSelect: () => undefined,
    tone: 'danger' as const,
  },
];

export const RowActions: Story = {
  args: {
    label: (
      <>
        More <span className="sr-only">actions for Juan Dela Cruz</span>
      </>
    ),
    items,
  },
};

export const Working: Story = {
  args: { ...RowActions.args, loading: true },
};
