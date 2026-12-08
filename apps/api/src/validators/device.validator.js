import { z } from 'zod';

export const renameDeviceSchema = z.object({
  deviceName: z
    .string()
    .trim()
    .min(1, 'Device name required')
    .max(100, 'Name too long')
});