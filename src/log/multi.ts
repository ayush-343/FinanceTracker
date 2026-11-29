import { keywordCategory, KnownItem, MemoryRow, suggestCategory } from '../ai/categorizer';
import type { DraftItem } from '../ai/quicklog/segment';
import { Category } from '../types';
import { applyParse, Draft, emptyDraft, Touched } from './draft';

export interface ItemCard { key: string; draft: Draft; touched: Touched }

interface CardContext {
  categories: Category[];
  memory: { rows: MemoryRow[]; items: KnownItem[] };
  validIds: Set<number>;
}

/** Category for one spoken item: what the app learned, then common words, then the model's hint. */
const guessCategory = (x: DraftItem, ctx: CardContext): Pick<Draft, 'categoryId' | 'subcategoryId' | 'categorySource'> => {
  const label = x.merchant ?? x.item ?? '';
  const learned = label ? suggestCategory(label, ctx.memory.rows, ctx.memory.items, ctx.validIds) : null;
  if (learned) return { categoryId: learned.categoryId, subcategoryId: learned.subcategoryId, categorySource: 'learned' };
  const keyword = keywordCategory([x.item, x.merchant].filter(Boolean).join(' '), ctx.categories);
  if (keyword) return { categoryId: keyword, subcategoryId: null, categorySource: 'model' };
  const hinted = x.categoryHint ? ctx.categories.find((c) => c.name.toLowerCase() === x.categoryHint!.toLowerCase()) : undefined;
  return hinted ? { categoryId: hinted.id, subcategoryId: null, categorySource: 'model' } : { categoryId: null, subcategoryId: null, categorySource: null };
};

/** One editable card per spoken item. Fields the user already edited on a card with the same key are kept. */
export const toCards = (items: DraftItem[], ctx: CardContext, prev: ItemCard[]): ItemCard[] =>
  items.map((x) => {
    const old = prev.find((p) => p.key === x.id);
    const touched = old?.touched ?? {};
    let draft = applyParse(old?.draft ?? emptyDraft(x.date), x, touched);
    if (!touched.category) draft = { ...draft, ...guessCategory(x, ctx) };
    return { key: x.id, draft, touched };
  });
