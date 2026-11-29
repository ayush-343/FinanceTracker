import { z } from 'zod';

const optionalText = z.string().trim().min(1).nullable().catch(null).default(null);

/** What the language model may return for a one-line purchase. Missing keys become null. */
export const DraftTransactionSchema = z.object({
  amount: z.number().positive().nullable().default(null),
  merchant: optionalText,
  item: optionalText,
  date: z.string().nullable().default(null),
  categoryHint: optionalText,
});

export type DraftTransaction = z.infer<typeof DraftTransactionSchema>;

/** What the language model may return for a note with several purchases. */
export const MultiDraftSchema = z.object({
  items: z.array(
    z.object({
      item: optionalText,
      amount: z.number().positive().nullable().catch(null).default(null),
      merchant: optionalText,
      date: z.string().nullable().catch(null).default(null),
      categoryHint: optionalText,
      sharesAmountWith: z.number().int().nonnegative().nullable().catch(null).default(null),
    }),
  ).default([]),
});

export type MultiDraft = z.infer<typeof MultiDraftSchema>;
