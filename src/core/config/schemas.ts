import { z } from 'zod';

export const ThemeModeSchema = z.enum(['dark', 'light', 'amoled', 'system']);
export const AnimationSpeedSchema = z.enum(['off', 'reduced', 'normal']);
export const LanguageCodeSchema = z.enum(['en', 'id']);
export const DefaultEncodingSchema = z.enum([
  'utf8',
  'utf8_bom',
  'utf16_le',
  'utf16_be',
  'windows1252',
  'iso88591',
  'shift_jis',
  'gbk',
  'windows1251',
]);
export const DefaultEolSchema = z.enum(['LF', 'CRLF', 'CR']);

export const ACCENT_SWATCHES = ['#7C9CFF', '#9AD69E', '#F3A07A', '#C4A7F5'] as const;

export const SettingsSchema = z.object({
  // Appearance
  theme: ThemeModeSchema,
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Accent must be a 6-digit hex color'),
  fontSize: z.number().int().min(10).max(32),
  fontFamily: z.string().min(1).max(120),
  animationSpeed: AnimationSpeedSchema,
  reduceAnimations: z.boolean(),
  language: LanguageCodeSchema,

  // Editor
  indentSize: z.number().int().min(1).max(16),
  useSpaces: z.boolean(),
  wordWrap: z.boolean(),
  showWhitespace: z.boolean(),
  showMinimap: z.boolean(),
  spellCheck: z.boolean(),
  emmetEnabled: z.boolean(),

  // Files & Encoding
  defaultEncoding: DefaultEncodingSchema,
  defaultEol: DefaultEolSchema,
  autoSave: z.boolean(),
  autoDetectEncoding: z.boolean(),
  hugeFileThresholdMb: z.number().int().min(1).max(200),
  recentFilesLimit: z.number().int().min(5).max(50),

  // Search
  searchRegexDefault: z.boolean(),
  searchMatchCaseDefault: z.boolean(),
  searchWholeWordDefault: z.boolean(),
  searchDefaultExcludeGlobs: z.string().max(400),

  // Terminal & Plugins (Phase 6 ready)
  terminalShell: z.string().min(1).max(120),
  terminalFontSize: z.number().int().min(10).max(28),
  pluginsEnabled: z.boolean(),
});

export type AppSettings = z.infer<typeof SettingsSchema>;
export type LanguageCode = z.infer<typeof LanguageCodeSchema>;

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  accentColor: '#7C9CFF',
  fontSize: 14,
  fontFamily: 'JetBrains Mono',
  animationSpeed: 'normal',
  reduceAnimations: false,
  language: 'en',

  indentSize: 2,
  useSpaces: true,
  wordWrap: false,
  showWhitespace: false,
  showMinimap: true,
  spellCheck: false,
  emmetEnabled: true,

  defaultEncoding: 'utf8',
  defaultEol: 'LF',
  autoSave: false,
  autoDetectEncoding: true,
  hugeFileThresholdMb: 10,
  recentFilesLimit: 12,

  searchRegexDefault: false,
  searchMatchCaseDefault: false,
  searchWholeWordDefault: false,
  searchDefaultExcludeGlobs: 'node_modules/**, target/**, dist/**',

  terminalShell: 'powershell.exe',
  terminalFontSize: 13,
  pluginsEnabled: true,
};

export const KeybindingOverrideSchema = z.object({
  commandId: z.string().min(1),
  shortcut: z.string().min(1).nullable(),
});

export const KeybindingsSchema = z.array(KeybindingOverrideSchema);

export type KeybindingOverride = z.infer<typeof KeybindingOverrideSchema>;

export type ParseResult<T> = { ok: true; data: T } | { ok: false; error: string };

/** Parses partial or full settings JSON and merges valid fields with defaults. */
export function parseSettingsJson(rawJson: string): ParseResult<AppSettings> {
  let raw: unknown;
  try {
    raw = JSON.parse(rawJson);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON syntax' };
  }

  const partial = SettingsSchema.partial().safeParse(raw);
  if (!partial.success) {
    return {
      ok: false,
      error: partial.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`).join('; '),
    };
  }

  const merged = { ...DEFAULT_SETTINGS, ...partial.data };
  const full = SettingsSchema.safeParse(merged);
  if (!full.success) {
    return {
      ok: false,
      error: full.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`).join('; '),
    };
  }
  return { ok: true, data: full.data };
}

/** Parses and validates `keybindings.json` array content. */
export function parseKeybindingsJson(rawJson: string): ParseResult<KeybindingOverride[]> {
  let raw: unknown;
  try {
    raw = JSON.parse(rawJson);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON syntax' };
  }

  const parsed = KeybindingsSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`).join('; '),
    };
  }
  return { ok: true, data: parsed.data };
}
