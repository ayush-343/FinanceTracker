# Voice conversation logging — design

Date: 2026-11-29 · Status: draft, awaiting approval

## Intent

Let the user log several expenses by talking naturally, starting from one tap on the lock screen. Example:

> "I had pasta in the restaurant which was 260, and then while coming back the cab was 400. Also I had milk which was 25 with one chocolate."

The app must turn this into separate expenses (pasta 260 → Food, cab 400 → Transport, milk 25 → Groceries, chocolate → ?), with clean names, never merging two purchases or splitting one. When something is missing or ambiguous it **asks out loud** and listens for the answer. Prior art the user pointed to: ChatGPT/Claude's iPhone lock-screen voice button.

## Today

- `useDictation` — on-device speech-to-text (`en-IN`). `Log?voice=1` auto-starts listening (from Today's mic).
- `preParse` — rule-based, **single purchase**: takes the first amount, strips a short filler list, so names keep junk ("had chocolate for Rs200").
- `parseQuickLog` — model prompt says "extract one purchase"; `mergeDraft` rejects amounts not in the text.
- Categorizer — learned merchant memory, then keyword groups (cab → transport, restaurant → food, milk → grocery).
- No widget, no text-to-speech.

## Goals

1. One utterance → N clean draft expenses, each with item, amount, category, date.
2. Spoken follow-up questions for gaps/ambiguity; spoken answers fill them.
3. Review cards on screen; tap to fix; "Save all".
4. Lock-screen widget opens straight into listening.

## Non-goals

- Eyes-free mode (reading the whole list back, saving by voice "yes").
- Interruptible, full-duplex conversation.
- Lock-screen Control (iOS 18) — follow-up after the widget.
- Cloud speech or cloud models.

## Anti-goals (failure even if it "works")

- An amount on a card the user never said.
- Two purchases merged into one card, or one purchase split into two.
- Filler words in item names ("had", "which was", "while coming back").
- Saving anything without the user seeing the cards.
- Endless questioning — the app must stop asking and let the user tap.

## Approaches

- **A. On-device turn-taking loop (chosen).** Listen → segment → ask about gaps via iOS TTS → listen to answer → cards → save. Reuses existing on-device dictation and engines; private, free. Trade-off: turn-by-turn, no barge-in.
- **B. Cloud realtime voice.** Most natural, but sends audio/spending off device, per-use cost, reverses the on-device AI design. Rejected.
- **C. Rules only.** Fast and predictable but breaks on casual phrasing. Kept as the fallback inside A.

## Design

### 1. Segmentation (`src/ai/quicklog/`)

New `parseQuickLogMulti(text, deps) → { items: DraftItem[], questions: Question[] }`.

- **Model path** (engine available): new prompt `buildMultiLogPrompt` asks for `{ items: [{ item, amount|null, merchant|null, date|null, categoryHint|null, sourceSpan }], ambiguities: [...] }`. New zod schema `MultiDraftSchema`. Instructions: one entry per purchased thing; item is a short noun phrase (no verbs/fillers); never invent amounts; if one amount may cover several items, report an ambiguity instead of guessing.
- **Safety merge** (extends `mergeDraft` rules): every model amount must appear in `amountsInText`; each spoken amount is used by at most one item unless the user confirms a shared amount; items whose amount was rejected become `amount: null` (→ a question). Date rules unchanged; one date for the utterance unless a phrase is attached to a segment.
- **Rule fallback** (no engine / model failure): split at clause boundaries (`and then`, `also`, `,`, `.`) and at amounts; each amount closes a segment; pull an item noun from each segment. Larger stopword list (pronouns, auxiliaries, "which was", "while coming back", "in the restaurant" → becomes merchant/context, not the name). Items with no amount become questions.
- Categories per item via the existing chain (learned → keywords → model `categoryHint`).

### 2. Questions and talk-back

- Question types: missing amount ("How much was the chocolate?"), shared amount ("Was the 25 for the milk and the chocolate together?"), unknown category only if no guess at all.
- Spoken with iOS TTS (`expo-speech`, new dependency). Recognition is stopped before speaking and restarted after TTS finishes, so the app never hears itself.
- Answer handling: parse the reply for an amount / yes / no / a category name; apply to the one item being asked about. "Skip" or silence leaves the gap highlighted on the card.
- **Max 3 questions per session**, asked in item order; the rest are shown as highlighted fields.

### 3. Review screen

- In `app/Log.tsx`: when the utterance yields more than one item, show a list of cards (item, amount, category chip, date) instead of the single-entry form. One item → today's form, unchanged.
- Tap a card field to edit; swipe/✕ to remove; "Save all" writes one transaction per card. Duplicate/large-amount warnings run per card.
- User edits always win over later parses (same `touched` rule as today, per card).
- Save teaches the categorizer memory, as single entries do today.

### 4. Lock-screen widget

- iOS 16+ accessory (circular) widget with a mic icon; tap opens `finance-tracker://Log?voice=1`. iOS requires unlock first — accepted.
- Built as a native WidgetKit extension added through an Expo config plugin (e.g. `@bacons/apple-targets`) so `expo prebuild` doesn't wipe it. Builder may choose another plugin route.

## Success criteria (tests)

- Fixture tests in `src/ai/quicklog/__tests__/` for the user's example and similar: correct item count, clean names, correct amounts, right categories, and a shared-amount question for "milk 25 with one chocolate".
- Rule fallback passes the same fixtures for count and amounts (names may be rougher).
- Property: no output amount absent from the text.
- Regression: existing single-entry `preParse`/`parse` tests still pass.
- Manual: widget on lock screen → unlock → listening within ~1 s → questions spoken → cards → saved.

## Calls I made (check these)

- Max 3 spoken questions, then stop.
- One date for the whole utterance unless a segment says otherwise.
- Generic places ("restaurant") become context, not the merchant name.
- Single-item utterances keep today's form exactly.
- `expo-speech` for TTS; a config-plugin widget target.

## Left to the builder

- Exact prompt wording and stopword list.
- Card visual design within the existing Kolam style.
- How the reply parser maps loose answers ("yeah both", "it was 40").
