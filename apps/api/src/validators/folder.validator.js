import { z } from 'zod';

const normalizedPath = (p) => p.replace(/\\/g, '/').toLowerCase();

export const addFolderSchema = z.object({
  deviceId: z.string().min(1, 'Device ID required'),
  path: z
    .string()
    .trim()
    .min(3, 'Path too short')
    .max(500, 'Path too long')
    .refine((p) => !p.includes('\0'), 'Invalid path'),
  label: z.string().trim().min(1, 'Label required').max(100, 'Label too long')
});

export const updateFolderSchema = z.object({
  label: z.string().trim().min(1).max(100).optional(),
  status: z.enum(['active', 'paused']).optional(),
  exclusions: z
    .object({
      paths: z.array(z.string()).optional(),
      extensions: z.array(z.string()).optional()
    })
    .optional()
});

export const folderIdParamSchema = z.object({
  folderId: z.string().min(1)
});

export { normalizedPath };