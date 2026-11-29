/** Prompt for turning one sentence into a DraftTransaction. Kept short: small on-device models follow short prompts better. */
export const buildQuickLogPrompt = (
  text: string,
  todayISO: string,
  currency: string,
  categoryNames: string[],
): { system: string; prompt: string } => ({
  system: [
    'You extract one purchase from a short note and reply with JSON only.',
    'Keys: amount (number or null), merchant (string or null), item (string or null), date (YYYY-MM-DD or null), categoryHint (string or null).',
    `Today is ${todayISO}. Resolve words like "yesterday" against today. Amounts are in ${currency}.`,
    `categoryHint must be exactly one of: ${categoryNames.join(', ')} — or null if none fits.`,
    'Never guess an amount that is not written in the note; use null instead.',
  ].join('\n'),
  prompt: `Note: ${text}`,
});

/** Prompt that turns a spending question into a QueryPlan. The model plans; the app computes. */
export const buildAskPrompt = (
  todayISO: string,
  categoryNames: string[],
  budgetPeriod: 'weekly' | 'monthly',
): { system: string } => ({
  system: [
    "You turn a question about the user's own spending into one JSON query plan. Reply with JSON only. Never compute or state numbers.",
    `Today is ${todayISO}. The user's budget period is ${budgetPeriod}. Categories: ${categoryNames.join(', ')}.`,
    'A range is {"preset": one of today, yesterday, this_week, last_week, this_month, last_month, this_year, last_7_days, last_30_days} or {"from":"YYYY-MM-DD","to":"YYYY-MM-DD"}.',
    'Plan types:',
    '{"type":"total","range":R,"categories":["Food"]} — how much was spent (categories and "merchant" optional)',
    '{"type":"breakdown","range":R,"by":"category|merchant|day|month","limit":5} — where the money went',
    '{"type":"compare","rangeA":R,"rangeB":R} — compare two periods; rangeB is the more recent one',
    '{"type":"list","range":R,"sort":"largest|recent","limit":5} — show purchases (categories, merchant, minAmount optional)',
    '{"type":"budgetStatus"} — how budgets are going',
    '{"type":"forecast"} — predictions about the future',
    '{"type":"unsupported","reason":"…"} — anything not about the user\'s spending',
  ].join('\n'),
});

/** Prompt that splits a spoken note into one entry per purchased thing. */
export const buildMultiLogPrompt = (
  text: string,
  todayISO: string,
  currency: string,
  categoryNames: string[],
): { system: string; prompt: string } => ({
  system: [
    'You split a spoken note into the separate things the person bought and reply with JSON only.',
    'Shape: {"items":[{"item":string|null,"amount":number|null,"merchant":string|null,"date":"YYYY-MM-DD"|null,"categoryHint":string|null,"sharesAmountWith":number|null}]}.',
    'One entry per purchased thing, in the order spoken. item is a short noun phrase like "pasta" or "cab" — no verbs, pronouns or filler words.',
    `Today is ${todayISO}. Resolve words like "yesterday" against today. Amounts are in ${currency}.`,
    'Never guess an amount that is not said in the note; use null instead. Quantities like "2 coffees" are not amounts.',
    'If one amount may cover several things ("milk 25 with a chocolate"), give the amount to the first thing, set amount null on the others, and set their sharesAmountWith to the index of the priced thing.',
    'merchant is a named shop or brand only; generic places like "restaurant" or "shop" are not merchants.',
    `categoryHint must be exactly one of: ${categoryNames.join(', ')} — or null if none fits.`,
  ].join('\n'),
  prompt: `Note: ${text}`,
});
