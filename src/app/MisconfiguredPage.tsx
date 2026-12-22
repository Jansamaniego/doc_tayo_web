import { Trans, useLingui } from '@lingui/react/macro';
import { Settings } from 'lucide-react';

import { CenteredMessage } from '@/design-system/patterns/centered-message.tsx';

import { StandaloneMain } from './StandaloneMain.tsx';

/** Shown instead of a blank screen when the environment is invalid. Key names only, never values. */
export function MisconfiguredPage({ invalidKeys }: { invalidKeys: string[] }) {
  const { t } = useLingui();
  return (
    <StandaloneMain>
      <CenteredMessage icon={<Settings />} title={t`This app is misconfigured`}>
        <p>
          <Trans>
            The settings below are missing or not valid. Ask the person who installed the app to fix
            them.
          </Trans>
        </p>
        <ul className="flex flex-col gap-1">
          {invalidKeys.map((key) => (
            <li key={key}>
              <code>{key}</code>
            </li>
          ))}
        </ul>
      </CenteredMessage>
    </StandaloneMain>
  );
}
