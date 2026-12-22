/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly PUBLIC_RMG_SITE_URL?: string;
}

interface Window {
  api: (...args: unknown[]) => Promise<unknown>;
  askConfirm: (...args: unknown[]) => Promise<boolean>;
  bjson: (method: string, body?: unknown) => Record<string, unknown>;
  docStatus: (status: string) => void;
  monthStart: () => string;
  rmgConfirm: (options: Record<string, unknown>) => Promise<boolean>;
  rmgPrompt: (options: Record<string, unknown>) => Promise<string | null>;
  klyntarApi: {
    baseUrl: string;
    getToken: () => string;
    getRole: () => string;
    saveSession: (session: {
      access_token: string;
      user_id: number;
      role: string;
      account_status: string;
      clearance_level: number;
    }) => void;
    clearSession: () => void;
    request: (path: string, options?: RequestInit) => Promise<Response>;
  };
}
