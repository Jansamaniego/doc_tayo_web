import type { ReactNode } from 'react';

/**
 * A page that is only a message (not found, an error, a misconfigured app): a picture on the cool
 * accent, the title, a line of help and one way on.
 */
export function CenteredMessage({
  icon,
  title,
  action,
  children,
}: {
  icon: ReactNode;
  title: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mx-auto flex max-w-reading flex-col items-center gap-4 text-center">
      <span
        data-illustration
        aria-hidden="true"
        className="inline-flex size-20 items-center justify-center rounded-full bg-accent-cool text-on-accent-cool [&>svg]:size-10"
      >
        {icon}
      </span>
      <h1>{title}</h1>
      {children}
      {action}
    </div>
  );
}
