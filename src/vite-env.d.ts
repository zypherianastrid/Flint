/// <reference types="vite/client" />

declare module 'emmet' {
  export type SyntaxType = 'markup' | 'stylesheet';

  export interface UserConfig {
    type?: SyntaxType;
    syntax?: string;
    text?: string | string[];
    options?: Record<string, unknown>;
  }

  export function resolveConfig(config?: UserConfig): Record<string, unknown>;
  export default function expand(abbr: string, config?: Record<string, unknown>): string;
}
