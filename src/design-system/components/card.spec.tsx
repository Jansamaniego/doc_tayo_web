import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import { describe, expect, it } from 'vitest';

import { Card, CardBody, CardFooter, CardHeader } from './card.tsx';

describe('Card', () => {
  it('has a titled header with an optional action, a body and a footer', () => {
    render(
      <Card>
        <CardHeader title="Main branch" action={<button>Edit</button>} />
        <CardBody>Quezon City</CardBody>
        <CardFooter>Updated today</CardFooter>
      </Card>,
    );
    expect(screen.getByRole('heading', { level: 3, name: 'Main branch' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByText('Quezon City')).toBeInTheDocument();
    expect(screen.getByText('Updated today')).toBeInTheDocument();
  });

  it('lets the page choose the heading level so the outline stays correct', () => {
    render(
      <Card>
        <CardHeader title="Details" headingLevel={2} />
      </Card>,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Details' })).toBeInTheDocument();
  });

  it('is a region named by its heading when the page gives the heading an id', async () => {
    const { container } = render(
      <main>
        <Card labelledBy="clinic-contact">
          <CardHeader id="clinic-contact" title="Contact" headingLevel={2} />
          <CardBody>hello@sunrise.test</CardBody>
        </Card>
      </main>,
    );
    const region = screen.getByRole('region', { name: 'Contact' });
    expect(region).toContainElement(screen.getByText('hello@sunrise.test'));
    expect(region).not.toHaveClass('shadow-1');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('can be one big link, and is reachable and activatable with the keyboard', async () => {
    render(
      <Card href="/branches/1">
        <CardHeader title="Main branch" />
      </Card>,
    );
    const link = screen.getByRole('link', { name: /Main branch/ });
    expect(link).toHaveAttribute('href', '/branches/1');
    await userEvent.tab();
    expect(link).toHaveFocus();
  });

  it('pads its parts with the card spacing tokens (16 px, 24 px from md)', () => {
    render(
      <Card>
        <CardHeader title="Main branch" />
        <CardBody>Quezon City</CardBody>
        <CardFooter>Updated today</CardFooter>
      </Card>,
    );
    const header = screen.getByRole('heading', { name: 'Main branch' }).parentElement;
    expect(header).toHaveClass('px-card', 'md:px-card-wide', 'pt-card', 'md:pt-card-wide');
    expect(screen.getByText('Quezon City')).toHaveClass('px-card', 'md:px-card-wide');
    expect(screen.getByText('Updated today')).toHaveClass('px-card', 'md:px-card-wide');
  });

  it('can be a plain padded box, for content that has no header', () => {
    render(<Card padded>Plain content</Card>);
    expect(screen.getByText('Plain content')).toHaveClass('p-card', 'md:p-card-wide');
  });

  it('a linked card answers hover with a primary border, not only a colour change of the fill', () => {
    render(
      <Card href="/branches/1">
        <CardHeader title="Main branch" />
      </Card>,
    );
    expect(screen.getByRole('link')).toHaveClass('hover:border-primary');
  });

  it('has no accessibility violations (plain and linked)', async () => {
    const { container } = render(
      <>
        <Card>
          <CardHeader title="Plain" />
          <CardBody>Body</CardBody>
        </Card>
        <Card href="/x">
          <CardHeader title="Linked" />
        </Card>
      </>,
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
