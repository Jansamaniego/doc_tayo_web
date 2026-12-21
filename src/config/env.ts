export interface Env {
  /** Origin of the DocTayo API: scheme, host and port only. The generated schema holds /api/v1. */
  apiOrigin: string;
  appEnv: 'development' | 'staging' | 'production';
  errorReportingDsn: string | undefined;
}

export type EnvResult = { ok: true; env: Env } | { ok: false; invalidKeys: string[] };

function isApiOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin === value;
  } catch {
    return false;
  }
}

function isUrl(value: string): boolean {
  return URL.canParse(value);
}

const APP_ENVS = ['development', 'staging', 'production'] as const;

/** Validates the raw environment. On failure it reports key names only, never the values. */
export function parseEnv(raw: Record<string, unknown>): EnvResult {
  const {
    VITE_API_ORIGIN: rawOrigin,
    VITE_APP_ENV: rawAppEnv,
    VITE_ERROR_REPORTING_DSN: dsn,
  } = raw;
  const apiOrigin = typeof rawOrigin === 'string' && isApiOrigin(rawOrigin) ? rawOrigin : null;
  const appEnv = APP_ENVS.find((name) => name === rawAppEnv) ?? null;
  const dsnValid = dsn === undefined || (typeof dsn === 'string' && (dsn === '' || isUrl(dsn)));
  if (apiOrigin === null || appEnv === null || !dsnValid) {
    const invalidKeys = [
      ...(apiOrigin === null ? ['VITE_API_ORIGIN'] : []),
      ...(appEnv === null ? ['VITE_APP_ENV'] : []),
      ...(dsnValid ? [] : ['VITE_ERROR_REPORTING_DSN']),
    ];
    return { ok: false, invalidKeys };
  }
  return {
    ok: true,
    env: {
      apiOrigin,
      appEnv,
      errorReportingDsn: typeof dsn === 'string' && dsn !== '' ? dsn : undefined,
    },
  };
}

let cached: Env | undefined;

/** The validated configuration. `main.tsx` checks it before rendering, so this only throws in tests. */
export function getEnv(): Env {
  if (!cached) {
    const result = parseEnv(import.meta.env);
    if (!result.ok) {
      throw new Error(`Invalid configuration: ${result.invalidKeys.join(', ')}`);
    }
    cached = result.env;
  }
  return cached;
}
