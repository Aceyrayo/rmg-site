/// <reference types="astro/client" />

interface Window {
  api: (...args: unknown[]) => Promise<unknown>;
  askConfirm: (...args: unknown[]) => Promise<boolean>;
  bjson: (method: string, body?: unknown) => Record<string, unknown>;
  docStatus: (status: string) => void;
  monthStart: () => string;
  rmgConfirm: (options: Record<string, unknown>) => Promise<boolean>;
  rmgPrompt: (options: Record<string, unknown>) => Promise<string | null>;
}
