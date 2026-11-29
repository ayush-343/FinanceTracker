# Voice Conversation Logging Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One spoken utterance → several clean, categorised expense cards, with spoken follow-up questions for gaps, opened from a lock-screen widget.

**Architecture:** Pure, tested functions in `src/ai/quicklog/` do segmentation (model + rule fallback), safety merging, question generation and reply parsing. A pure reducer drives the listen → ask → listen → review loop; a thin hook wires it to `expo-speech-recognition` and `expo-speech`. `app/Log.tsx` shows a card list when there is more than one item. A WidgetKit accessory widget deep-links to `Log?voice=1`.

**Tech Stack:** Expo 54 / React Native 0.81, TypeScript, zod, jest, expo-speech-recognition, expo-speech (new), @bacons/apple-targets (new), SwiftUI WidgetKit.

**Spec:** `docs/superpowers/specs/2026-11-29-voice-conversation-design.md`

## Global Constraints

- No amount on any card that was not spoken (must be in `preParse(...).amountsInText`, respecting multiplicity).
- Never merge two purchases or split one; item names contain no fillers ("had", "which was", "while coming back").
- Nothing is saved without the user tapping Save all on visible cards.
- Max 3 spoken questions per session (`MAX_QUESTIONS = 3`).
- One date per utterance unless a segment has its own date phrase.
- Generic places ("restaurant", "shop", "store", "market", "cafe") are not merchant names.
- One item → today's single-entry Log form, unchanged.
- On-device only: no network calls for speech or parsing.
- Recognition is stopped before TTS speaks and restarted only after TTS finishes.
- Working tree has unrelated uncommitted changes (`app/Ask.tsx`, `src/ai/ask/*`, `src/ai/engines/local.ts`): `git add` only the files each task names.

## Review Focus

1. Same amount said twice ("tea 20 and coffee 20") — both items keep 20. → Task 2 test.
2. Quantities that aren't amounts ("2 coffees for 300", "one chocolate") — 2 is not an amount. → Task 1 test.
3. Model returns junk (empty item, duplicate amount use, more items than purchases) — dropped/nulled, no crash. → Task 2 test.
4. Recognition error or silence while answering a question — loop moves on to the next question / review, no hang. → Task 4 test.
5. Widget tapped while app is already open on Log — listening restarts. → Task 6 manual check.

---

### Task 0: Branch

- [ ] `git switch -c feature/voice-conversation` (uncommitted Ask changes travel along untouched).

### Task 1: Rule-based segmenter

**Files:**
- Create: `src/ai/quicklog/segment.ts`
- Modify: `src/ai/quicklog/preParse.ts` (export `AMOUNT_RE`, `extractDate`)
- Test: `src/ai/quicklog/__tests__/segment.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface DraftItem {
    id: string;              // 'i0', 'i1', … in spoken order
    item: string | null;     // clean noun phrase
    amount: number | null;
    merchant: string | null;
    date: string;            // yyyy-MM-dd
    categoryHint: string | null;
    sharesAmountWith: string | null; // id of the item whose amount may cover this one
  }
  export const segmentRules = (text: string, today: Date): DraftItem[];
  export const cleanItemName = (phrase: string): string | null;
  export const GENERIC_PLACES: Set<string>;
  ```

- [ ] **Step 1: Write failing tests**

```ts
const TODAY = new Date(2026, 10, 29);
const USER = 'I had pasta in the restaurant which was 260, and then while coming back the cab was 400. Also I had milk which was 25 with one chocolate';

it('splits the user example into four items', () => {
  const r = segmentRules(USER, TODAY);
  expect(r.map((x) => [x.item, x.amount])).toEqual([['pasta', 260], ['cab', 400], ['milk', 25], ['chocolate', null]]);
  expect(r[3].sharesAmountWith).toBe(r[2].id);
  expect(r.every((x) => x.merchant === null)).toBe(true); // "restaurant" is generic
});
it('strips fillers', () => expect(cleanItemName('I had chocolate for')).toBe('chocolate'));
it('quantity is not an amount', () => expect(segmentRules('2 coffees for 300', TODAY).map((x) => x.amount)).toEqual([300]));
it('keeps a named merchant', () => expect(segmentRules('coffee at Starbucks 250', TODAY)[0].merchant).toBe('Starbucks'));
it('one date for all', () => expect(new Set(segmentRules('yesterday tea 20 and auto 60', TODAY).map((x) => x.date))).toEqual(new Set(['2026-11-28'])));
it('single item still one', () => expect(segmentRules('250 uber', TODAY)).toHaveLength(1));
```

- [ ] **Step 2:** `npx jest src/ai/quicklog/__tests__/segment.test.ts` → FAIL (module not found).
- [ ] **Step 3: Implement.** Split clauses on `,` `.` `and then` `also` `then` `and` (only when both sides have a noun); within a clause, a bare number directly followed by a noun with another amount later in the clause is a quantity; an item noun with no amount joined by `with`/`and` to an amount-bearing noun in the same clause gets `sharesAmountWith`. Stopword list covers pronouns, auxiliaries (`had, have, was, were, is, got, took`), connectors (`which, while, coming, back, then, also, with, in, the, …`), number words (`one, two, …`). Strip `in the <generic place>` from names.
- [ ] **Step 4:** Same command → PASS; `npx jest src/ai/quicklog` → existing tests still PASS.
- [ ] **Step 5:** `git add src/ai/quicklog/segment.ts src/ai/quicklog/preParse.ts src/ai/quicklog/__tests__/segment.test.ts && git commit -m "feat(quicklog): rule-based multi-item segmenter"`

### Task 2: Model segmentation, safety merge, questions

**Files:**
- Create: `src/ai/quicklog/multi.ts`
- Modify: `src/ai/prompts.ts` (add `buildMultiLogPrompt`), `src/ai/schemas.ts` (add `MultiDraftSchema`)
- Test: `src/ai/quicklog/__tests__/multi.test.ts`

**Interfaces:**
- Consumes: `segmentRules`, `DraftItem` (Task 1); `generateJSON`, `LanguageEngine`; `QuickLogDeps` from `parse.ts`.
- Produces:
  ```ts
  export type Question =
    | { kind: 'amount'; itemId: string; text: string }   // "How much was the chocolate?"
    | { kind: 'shared'; itemId: string; withId: string; amount: number; text: string }; // "Was the 25 for the milk and the chocolate together?"
  export interface MultiResult { items: DraftItem[]; questions: Question[] }
  export const parseQuickLogMulti = (text: string, deps: QuickLogDeps): Promise<MultiResult>;
  export const mergeMulti = (text: string, today: Date, model: MultiDraft | null): DraftItem[];
  export const buildQuestions = (items: DraftItem[]): Question[];
  ```
- Schema: `MultiDraftSchema = z.object({ items: z.array(z.object({ item: optionalText, amount: z.number().positive().nullable().default(null), merchant: optionalText, date: z.string().nullable().default(null), categoryHint: optionalText, sharesAmountWith: z.number().int().nullable().default(null) /* index */ })) })`.
- Prompt rules (system): one entry per purchased thing; `item` is a short noun phrase without verbs or fillers; never invent an amount; if one amount may cover several things, set `sharesAmountWith` to the index of the priced thing and leave `amount` null; generic places are not merchants; categoryHint exactly one of the given names or null.

- [ ] **Step 1: Write failing tests** (engine stub as in `parse.test.ts`)

```ts
it('engine null → rule segmentation', async () => expect((await parseQuickLogMulti(USER, deps(null))).items).toHaveLength(4));
it('drops model amounts not spoken', () => expect(mergeMulti('tea 20', TODAY, { items: [{ item: 'tea', amount: 30, merchant: null, date: null, categoryHint: null, sharesAmountWith: null }] })[0].amount).toBeNull());
it('repeated amount used twice', () => expect(mergeMulti('tea 20 and coffee 20', TODAY, model([['tea', 20], ['coffee', 20]])).map((x) => x.amount)).toEqual([20, 20]));
it('amount spoken once cannot be used twice', () => expect(mergeMulti('tea 20 and coffee', TODAY, model([['tea', 20], ['coffee', 20]])).map((x) => x.amount)).toEqual([20, null]));
it('drops empty items', () => expect(mergeMulti('tea 20', TODAY, model([['tea', 20], [null, null]]))).toHaveLength(1));
it('model failure → rules', async () => expect((await parseQuickLogMulti(USER, deps(engineReturning(new Error('x'))))).items).toHaveLength(4));
it('questions for the user example', () => {
  const q = buildQuestions(segmentRules(USER, TODAY));
  expect(q).toEqual([{ kind: 'shared', itemId: 'i3', withId: 'i2', amount: 25, text: 'Was the 25 for the milk and the chocolate together?' }]);
});
it('missing amount question', () => expect(buildQuestions(segmentRules('milk 25 and bread', TODAY))[0]).toMatchObject({ kind: 'amount', text: 'How much was the bread?' }));
```

- [ ] **Step 2:** `npx jest src/ai/quicklog/__tests__/multi.test.ts` → FAIL.
- [ ] **Step 3: Implement.** `mergeMulti`: if `model` null or zero valid items → `segmentRules`. Else map model items in order, ids `i0…`; amounts consumed from a multiset copy of `amountsInText`; date rules same as `mergeDraft` (pre date wins when a phrase was spoken); index `sharesAmountWith` → id, dropped if out of range. `parseQuickLogMulti` mirrors `parseQuickLog` (try/catch → null).
- [ ] **Step 4:** PASS; `npx jest src/ai` all PASS.
- [ ] **Step 5:** commit those four files: `feat(quicklog): multi-item parse with safety merge and questions`.

### Task 3: Reply parsing

**Files:**
- Create: `src/ai/quicklog/reply.ts`
- Test: `src/ai/quicklog/__tests__/reply.test.ts`

**Interfaces:**
- Consumes: `DraftItem`, `Question` (Tasks 1–2), `AMOUNT_RE`.
- Produces: `export const applyReply = (items: DraftItem[], q: Question, reply: string): { items: DraftItem[]; followUp: Question | null };`

- [ ] **Step 1: Tests**

```ts
// amount question
expect(applyReply(items, amountQ('i1'), 'it was 40').items[1].amount).toBe(40);
expect(applyReply(items, amountQ('i1'), 'skip').items).toEqual(items);
// shared: yes → merge into one card "milk, chocolate" at 25, chocolate card removed
const yes = applyReply(milkChoc, sharedQ, 'yeah both');
expect(yes.items.map((x) => [x.item, x.amount])).toEqual([['milk, chocolate', 25]]);
// shared: no with amount → chocolate gets it
expect(applyReply(milkChoc, sharedQ, 'no, chocolate was 40').items[1].amount).toBe(40);
// shared: plain no → follow-up amount question
expect(applyReply(milkChoc, sharedQ, 'no').followUp).toMatchObject({ kind: 'amount', itemId: 'i1' });
```

- [ ] **Step 2:** run → FAIL. **Step 3:** implement (yes words: yes, yeah, yep, both, together, haan; no words: no, nope, separate, nahi). **Step 4:** PASS. **Step 5:** commit `feat(quicklog): parse spoken answers`.

### Task 4: Conversation loop (reducer + hook + TTS)

**Files:**
- Create: `src/voice/conversation.ts` (pure reducer), `src/hooks/useVoiceConversation.ts`
- Modify: `src/hooks/useDictation.ts` (add `onFinal` callback option, `continuous: false`), `src/hooks/index.ts`, `package.json` (`npx expo install expo-speech`)
- Test: `src/voice/__tests__/conversation.test.ts`

**Interfaces:**
- Consumes: `MultiResult`, `Question`, `applyReply`.
- Produces:
  ```ts
  export const MAX_QUESTIONS = 3;
  export type Phase = 'idle' | 'listening' | 'thinking' | 'asking' | 'answering' | 'review';
  export interface ConvState { phase: Phase; items: DraftItem[]; queue: Question[]; asked: number; current: Question | null }
  export type ConvEvent =
    | { type: 'start' } | { type: 'heard'; text: string } | { type: 'parsed'; result: MultiResult }
    | { type: 'spoken' } | { type: 'error' } | { type: 'finish' };
  export const reduce = (s: ConvState, e: ConvEvent): ConvState;
  export const useVoiceConversation: (getDeps: () => Promise<QuickLogDeps>) => { state: ConvState; start(): void; finish(): void; setItems(items: DraftItem[]): void };
  ```
  Flow: `start`→listening; `heard` in listening→thinking (hook calls `parseQuickLogMulti`); `parsed`→asking with first question, or review if none; `spoken`→answering (hook restarts recognition); `heard` in answering→`applyReply`, push `followUp` to front, next question or review; `error` in answering→skip to next question or review; `asked >= MAX_QUESTIONS`→review.

- [ ] **Step 1: Tests:** full user-example walk (start → heard → parsed → spoken → heard "yeah both" → review with 3 items); cap at 3 with 5 queued questions; `error` while answering advances; `finish` from any phase → review.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement reducer; hook: on entering `asking` call `ExpoSpeechRecognitionModule.stop()` then `Speech.speak(q.text, { language: 'en-IN', onDone: () => dispatch({ type: 'spoken' }) })`. **Step 4:** PASS; `npx tsc --noEmit` clean.
- [ ] **Step 5:** commit `feat(voice): spoken question loop`.

### Task 5: Multi-item review in Log

**Files:**
- Create: `src/components/VoiceItemCards.tsx`, `src/log/multi.ts`
- Modify: `app/Log.tsx`
- Test: `src/log/__tests__/multi.test.ts`

**Interfaces:**
- Consumes: `useVoiceConversation`, `DraftItem`, `suggestCategory`, `keywordCategory`.
- Produces:
  ```ts
  export interface ItemCard { key: string; draft: Draft; touched: Touched }
  export const toCards = (items: DraftItem[], ctx: { categories: Category[]; memory: { rows: MemoryRow[]; items: KnownItem[] }; validIds: Set<number> }, prev: ItemCard[]): ItemCard[];
  ```
  Category chain per item: `suggestCategory` (learned) → `keywordCategory` on item name → `categoryHint` name match. Fields the user touched in `prev` (same key) are kept.

- [ ] **Step 1: Tests:** user example → categories Food/Transport/Groceries for pasta/cab/milk; touched amount survives a re-parse.
- [ ] **Step 2:** FAIL. **Step 3:** implement; in `Log.tsx`, when `params.voice === '1'` use the conversation hook; if `state.items.length > 1` render `VoiceItemCards` (item, amount, category chip, date; tap to edit, ✕ to remove, "Save all") and a status line ("Listening…", spoken question text); "Save all" calls existing `addTransaction` + `learnCategory` per card, then `router.back()`. One item → feed today's single form (existing `applyParse`), unchanged. Duplicate/unusual warnings per card.
- [ ] **Step 4:** tests PASS; `npx tsc --noEmit` clean; in Simulator: Today mic → say the user example → hear the chocolate question → answer → 3 cards → Save all → 3 transactions on Today.
- [ ] **Step 5:** commit `feat(log): review and save several voice items`.

### Task 6: Lock-screen widget

**Files:**
- Create: `targets/voice-widget/expo-target.config.js`, `targets/voice-widget/index.swift`
- Modify: `app.json` (add `"@bacons/apple-targets"` plugin), `package.json`; `app/Log.tsx` (re-arm auto-start on new `voice` param)

- [ ] **Step 1:** `npm i -D @bacons/apple-targets`; config: `{ type: 'widget', deploymentTarget: '16.0', name: 'VoiceWidget' }`.
- [ ] **Step 2:** Swift: `StaticConfiguration` widget, `supportedFamilies([.accessoryCircular])`, view = `Image(systemName: "mic.fill")` on `AccessoryWidgetBackground()`, `.widgetURL(URL(string: "finance-tracker:///Log?voice=1"))`, timeline with one never-refreshing entry, display name "Log by voice".
- [ ] **Step 3:** In `Log.tsx`, reset `autoStarted` when the route is re-pushed with `voice=1` (Review Focus 5): listen for the incoming URL with `Linking.addEventListener('url')` and, if it contains `voice=1` while Log is mounted and not listening, call `start()` again.
- [ ] **Step 4:** `npx expo prebuild -p ios` then build in Simulator; add widget to lock screen; verify: tap → unlock → listening within ~1 s; tap again while Log is open → listening restarts.
- [ ] **Step 5:** commit `feat(widget): lock-screen voice log widget`.
