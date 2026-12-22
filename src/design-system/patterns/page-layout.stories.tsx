import type { Meta, StoryObj } from '@storybook/react-vite';
import { SearchX } from 'lucide-react';

import { Button } from '@/design-system/components/button.tsx';
import { Card, CardBody, CardHeader } from '@/design-system/components/card.tsx';
import { EmailText } from '@/design-system/components/data-table.tsx';
import { SearchField } from '@/design-system/components/text-fields.tsx';
import { SelectField } from '@/design-system/components/select-fields.tsx';

import { Avatar } from './avatar.tsx';
import { CenteredMessage, RecordNotFound } from './centered-message.tsx';
import { FilterBar } from './filter-bar.tsx';
import { PageHeader } from './page-header.tsx';
import { PageLayout } from './page-layout.tsx';

const meta: Meta = { title: 'Patterns/Page layout' };
export default meta;
type Story = StoryObj;

/** A list page: content width, header with its one action, a filter bar. */
export const ListPage: Story = {
  render: () => (
    <PageLayout width="content">
      <PageHeader
        title="Staff"
        lead="Everyone who works at Sunrise Clinic."
        primaryAction={<Button>Invite someone</Button>}
      />
      <FilterBar label="Filter staff" summary="12 staff members">
        <SearchField
          label="Search by name or email"
          value=""
          onChange={() => undefined}
          onSearch={() => undefined}
        />
        <SelectField
          label="Status"
          value="all"
          onChange={() => undefined}
          options={[
            { value: 'all', label: 'All' },
            { value: 'active', label: 'Active' },
          ]}
        />
      </FilterBar>
    </PageLayout>
  ),
};

/** A record page: reading width, back link, avatar and identifying details. */
export const RecordPage: Story = {
  render: () => (
    <PageLayout width="reading">
      <PageHeader
        back={<a href="/patients">All patients</a>}
        title="Pedro Bautista Jr."
        details={
          <>
            <Avatar name="Pedro Bautista" id="p-6" />
            <span className="num">P-000006</span>
          </>
        }
        primaryAction={<Button>Book a visit</Button>}
        moreActions={[{ label: 'Edit', onSelect: () => undefined }]}
      />
      <Card>
        <CardHeader title="Contact" headingLevel={2} />
        <CardBody>
          <EmailText email="pedro.bautista-jr@patients.test" />
        </CardBody>
      </Card>
      <Card padded>A card without a header.</Card>
    </PageLayout>
  ),
};

export const Avatars: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      {['a', 'b', 'c', 'd', 'e', 'f'].map((id) => (
        <Avatar key={id} name="Ana Cruz" id={id} />
      ))}
      <Avatar name="Ana Cruz" size="sm" />
      <Avatar name="Ana Cruz" size="lg" />
    </div>
  ),
};

export const MessagePage: Story = {
  render: () => (
    <CenteredMessage
      icon={<SearchX />}
      title="We could not find that page"
      action={<Button>Go to Home</Button>}
    >
      <p>The link may be old, or the page was moved.</p>
    </CenteredMessage>
  ),
};
export const RecordMissing: Story = {
  render: () => (
    <RecordNotFound
      title="We could not find this patient"
      back={<Button variant="secondary">All patients</Button>}
    />
  ),
};
