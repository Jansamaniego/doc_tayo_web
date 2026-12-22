import { SelectField } from '@/design-system/components/select-fields.tsx';

import { isLanguage, useLanguageChoice } from './useLanguageChoice.ts';

/** The language of the app on this device, for pages outside the shell (sign-in, the public prescription). */
export function LanguageSelect() {
  const choice = useLanguageChoice();
  if (!choice) return null;
  return (
    <SelectField
      label={choice.label}
      options={choice.options}
      value={choice.value}
      onChange={(value) => {
        if (isLanguage(value)) choice.choose(value);
      }}
    />
  );
}
