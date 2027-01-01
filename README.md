# Tsushi

Offline Japanese flashcards for the iPhone Home Screen: katakana, Genki-ordered kanji and your own vocabulary, scheduled with FSRS.

The card examples here are original. Vocabulary imported from CSV stays on the phone and is never part of this repository. Not affiliated with Genki.

## Vocabulary CSV
See `example.csv`. Columns: `japanese,reading,meaning,example,chapter`.
- `chapter` is the Genki I lesson, 1 to 12.
- Optional extra columns: `kanji` (the kanji spelling of a word written in kana, shown once Lesson 3 is unlocked) and `section`.
- An English usage note in `example` is shown as a note and not read aloud.
- Put quotation marks around text that contains a comma.
- Optional furigana in examples: `学校[がっこう]に 行[い]く`. A space before a word marks where its reading starts.
- In Excel, save as "CSV UTF-8".

## Development
No build step. After any change run `npm run release` so phones receive the update, then `npm test` `node tests/e2e.cjs`, `node tests/write-e2e.cjs`, `node tests/layout.cjs`, `node tests/answer-e2e.cjs` and `node tests/fit.cjs` (needs Playwright).

Stroke data: [KanjiVG](https://kanjivg.tagaini.net), copyright Ulrich Apel, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). `data/strokes.js` is an adaptation under the same licence, made by `tools/strokes.mjs`. To add kanji, add characters there and items in `js/write.js`.

Scheduling: [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) 5.4.2, MIT license, in `vendor/`.
