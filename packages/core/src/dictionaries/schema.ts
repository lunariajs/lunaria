import { z } from 'zod';
import type { Dictionary } from './types.ts';

export const DictionarySchema: z.ZodType<Dictionary> = z.lazy(() =>
	z.record(z.string(), z.union([z.string(), DictionarySchema])),
);
