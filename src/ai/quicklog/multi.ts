import { differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';
import { generateJSON } from '../engine';
import { buildMultiLogPrompt } from '../prompts';
import { MultiDraft, MultiDraftSchema } from '../schemas';
import { QuickLogDeps } from './parse';
import { extractDate, preParse } from './preParse';
import { DraftItem, segmentRules } from './segment';

export type Question =
  | { kind: 'amount'; itemId: string; text: string }
  | { kind: 'shared'; itemId: string; withId: string; amount: number; text: string };

export interface MultiResult { items: DraftItem[]; questions: Question[] }

const MAX_DATE_DRIFT_DAYS = 366;

/** Combines the model's items with what was actually said. Each spoken amount is used at most as many times as it was said. */
export const mergeMulti = (text: string, today: Date, model: MultiDraft | null): DraftItem[] => {
  const usable = (model?.items ?? []).filter((x) => x.item || x.merchant || x.amount != null);
  if (!usable.length) return segmentRules(text, today);

  const { date: spokenDate, found } = extractDate(text, today);
  const left = [...preParse(text, today).amountsInText];
  const takeAmount = (a: number | null): number | null => {
    if (a == null) return null;
    const i = left.indexOf(a);
    if (i < 0) return null;
    left.splice(i, 1);
    return a;
  };
  const dateFor = (d: string | null): string => {
    if (found !== false || !d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return spokenDate;
    const parsed = parseISO(d);
    return isValid(parsed) && Math.abs(differenceInCalendarDays(parsed, today)) <= MAX_DATE_DRIFT_DAYS ? d : spokenDate;
  };

  const items: DraftItem[] = usable.map((x, i) => ({
    id: `i${i}`,
    item: x.item,
    amount: takeAmount(x.amount),
    merchant: x.merchant,
    date: dateFor(x.date),
    categoryHint: x.categoryHint,
    sharesAmountWith: x.sharesAmountWith != null && x.sharesAmountWith < usable.length && x.sharesAmountWith !== i ? `i${x.sharesAmountWith}` : null,
  }));

  // The model sometimes drops an amount said before the item ("150 was milk"). Borrow it from the rule split.
  const rules = segmentRules(text, today);
  for (const x of items) {
    if (x.amount != null || x.sharesAmountWith || !x.item) continue;
    const match = rules.find((r) => r.item?.toLowerCase() === x.item!.toLowerCase() && r.amount != null);
    if (match) x.amount = takeAmount(match.amount);
  }
  return items;
};

const label = (x: DraftItem) => x.item ?? x.merchant ?? 'that';

/** One question per item with no amount: "was it covered by that amount?" when it may share one, else "how much?". */
export const buildQuestions = (items: DraftItem[]): Question[] =>
  items
    .filter((x) => x.amount == null)
    .map((x): Question => {
      const priced = x.sharesAmountWith ? items.find((y) => y.id === x.sharesAmountWith && y.amount != null) : undefined;
      return priced
        ? { kind: 'shared', itemId: x.id, withId: priced.id, amount: priced.amount!, text: `Was the ${priced.amount} for the ${label(priced)} and the ${label(x)} together?` }
        : { kind: 'amount', itemId: x.id, text: `How much was the ${label(x)}?` };
    });

/** Several purchases from one spoken note. The model splits when available; any failure falls back to the rules. */
export const parseQuickLogMulti = async (text: string, deps: QuickLogDeps): Promise<MultiResult> => {
  let draft: MultiDraft | null = null;
  if (deps.engine) {
    const { system, prompt } = buildMultiLogPrompt(text, format(deps.today, 'yyyy-MM-dd'), deps.currency, deps.categoryNames);
    try {
      draft = await generateJSON(deps.engine, prompt, system, MultiDraftSchema);
    } catch (error) {
      console.warn('[QuickLog] multi model failed, using rule-based split:', error);
    }
  }
  const items = mergeMulti(text, deps.today, draft);
  return { items, questions: buildQuestions(items) };
};
