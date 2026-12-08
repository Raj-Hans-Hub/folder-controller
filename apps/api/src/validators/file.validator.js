import { z } from 'zod';

export const listFilesQuerySchema = z.object({
  folderId: z.string().min(1, 'folderId required'),
  parentPath: z.string().optional().default(''),
  search: z.string().optional(),
  type: z.enum(['file', 'folder', 'all']).optional().default('all'),
  includeDeleted: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => v === true || v === 'true'),
  limit: z
    .union([z.number(), z.string()])
    .optional()
    .transform((v) => Math.min(parseInt(v || '100', 10), 500)),
  skip: z
    .union([z.number(), z.string()])
    .optional()
    .transform((v) => Math.max(parseInt(v || '0', 10), 0))
});
const relativePath = z
  .string()
  .trim()
  .min(1)
  .max(1000)
  .refine((p) => !p.includes('\0'), 'Invalid path')
  .refine((p) => !p.split(/[\\/]/).some((seg) => seg === '..'), 'Parent traversal not allowed');

const safeName = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .refine((n) => !/[\\/]/.test(n), 'Name cannot contain path separators')
  .refine((n) => !/[<>:"|?*]/.test(n), 'Invalid characters')
  .refine((n) => n !== '.' && n !== '..', 'Invalid name');

export const renameFileSchema = z.object({
  newName: safeName
});

export const createFileSchema = z.object({
  folderId: z.string().min(1),
  parentRelativePath: z.string().optional().default(''),
  name: safeName,
  type: z.enum(['file', 'folder']).default('file'),
  content: z.string().max(1024 * 1024).optional().default('')
});

export const copyFileSchema = z.object({
  destFolderId: z.string().min(1),
  destRelativePath: z.string().optional().default(''),
  newName: safeName.nullable().optional()
});

export const moveFileSchema = z.object({
  destFolderId: z.string().min(1),
  destRelativePath: z.string().optional().default(''),
  newName: safeName.nullable().optional()
});

export const writeFileSchema = z.object({
  content: z
    .string()
    .max(1024 * 1024, 'Content too large (max 1 MB)')
});

export const uploadFileSchema = z.object({
  folderId: z.string().min(1),
  parentRelativePath: z.string().optional().default(''),
  fileName: safeName,
  base64Content: z
    .string()
    .min(1, 'File content required')
    .max(
      Math.ceil((100 * 1024 * 1024 * 4) / 3) + 1000,
      'File too large (max 100 MB)'
    ),
  overwrite: z.boolean().optional().default(false)
});