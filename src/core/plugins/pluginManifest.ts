import { z } from 'zod';

export const PluginPermissionSchema = z.enum(['editor:read', 'editor:replace', 'ui:toast']);

export const PluginCommandSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
});

export const PluginManifestSchema = z.object({
  id: z.string().min(3),
  name: z.string().min(1),
  version: z.string().min(1),
  description: z.string(),
  permissions: z.array(PluginPermissionSchema),
  commands: z.array(PluginCommandSchema).min(1),
  workerSource: z.string().min(1),
});

export type PluginManifest = z.infer<typeof PluginManifestSchema>;

export function parsePluginManifest(
  raw: unknown,
): { ok: true; data: PluginManifest } | { ok: false; error: string } {
  const parsed = PluginManifestSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
    };
  }
  return { ok: true, data: parsed.data };
}
