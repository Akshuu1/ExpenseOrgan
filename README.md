# Ownly (working name)

**Everything you spend, purchase and own. Organised in one place.**

Upload a bill as a PDF or a photo. The app reads the shop, date, items, tax and total, you check it, and it is saved. Dinner and electricity stay as spending. A fridge or a laptop can get its own page with warranty, repairs, servicing and what it has cost so far.

It runs fully in the browser. There is no account, no server and no paid AI. Bills are read on your device and stay there.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000, press **Get started**, then **Look around with sample records**.

| Command | What it does |
|---|---|
| `npm test` | Tests for bill reading, totals, dates, reports, search and reminders |
| `npm run lint` | Finds common mistakes in the code |
| `npm run build` | Makes the finished website in `out/` |
| `npm run typecheck` | Checks types (run it after a build) |

## Put it online

The build is a folder of plain files, so any static host works.

- **Vercel** (works with a private repo): import the repo and press Deploy. The settings are already in `vercel.json`. Each push to `main` then goes live by itself.
- **Cloudflare Pages** (works with a private repo): import the repo. Build command `npm run build`, output folder `out`.
- **GitHub Pages** (free only for public repos): make the repo public, then choose Settings, Pages, Source: GitHub Actions. The workflow in this repo does the rest.

## How it works

1. **Getting the text.** A normal PDF already contains its text, so `pdf.js` takes it out. A photo or scan is read by `PaddleOCR` (PP-OCRv6 small, `src/lib/paddle.ts`), two neural networks that run inside the browser: the first finds where the text is, the second reads the letters of each piece and says how sure it is. Pieces it is unsure of, such as Hindi or Tamil names, go first to a small PaddleOCR model for Hindi, then to `Tesseract` models of eight Indian scripts (`src/lib/names.ts`). If the bill still does not add up, Tesseract reads the whole photo too and the better reading is kept (`src/lib/read.ts`).
2. **Understanding the text.** Written rules first. "Grand Total" beats "Sub Total", a line with a name and an amount is an item, and so on. The items, tax and discount are then added up and compared with the total. See `src/lib/parse.ts`. Which amount is the total is then checked by a small model (logistic regression, 65 KB) trained on 697 bills in 13 languages. It can overrule the rules when it is sure enough, and it keeps learning on the device from the bills you save. See `ml/README.md`.
3. **Hindi spelling.** Names read from handwriting are often a letter off. The Hindi network gives every letter a chance at every point of the picture, so `src/lib/spelling.ts` asks how well each of about 800 words common on Indian bills fits the picture (CTC scoring), and how easily the reader makes that very mistake (learned from 520 test words). When both agree on one word, that word is used and the app asks to compare. Otherwise it is offered, and one tap accepts. A weaker match is enough when the word belongs to that kind of shop: "स्माल" in a clothes shop is "रूमाल". In the name of a shop, one doubtful word is filled in when the rest of the name is clear. Names of people elsewhere are only ever offered.
4. **Item categories.** `src/lib/classifier.ts` compares each name with about 2,150 example names in `src/lib/category-examples.ts` (English, Hindi and Hinglish) and uses the category of the closest ones. Names that look like none of them stay in Miscellaneous. There is no model file: the index is built in the browser. A category you pick by hand is remembered for that item and that shop (`src/lib/learned.ts`), and beats both.
5. **Checking.** Anything the rules are unsure of is marked. Nothing is saved until the user presses Save.
6. **Saving.** Records and original files go into IndexedDB, the browser's own database. See `src/lib/store.ts`.
7. **Security.** `vercel.json` sends a Content-Security-Policy: the browser itself blocks the app from sending anything to another site. Page visits are counted by Vercel Web Analytics on our own address (`src/components/visits.tsx`): only the page name is sent, never a record. PDFs are drawn as pictures, so nothing inside them can run.
8. **Working offline.** A service worker (`public/sw.js`) keeps a copy of the app, so it opens without internet. Each deploy gets its own copy, while the reading engines are kept until they really change. It also receives bills shared from other apps on Android.

Two rules hold everywhere: money is stored as whole paise, so there are no rounding errors, and a date is stored as `YYYY-MM-DD` text, so it never shifts with the time zone.

## What is in the folders

| Folder | Contents |
|---|---|
| `src/app` | One folder per screen |
| `src/components` | Shared pieces of the interface |
| `src/lib` | All logic, with no interface code |
| `tests` | Tests |
| `supabase` | Database for a later version with accounts and family sharing. Written and tested, **not connected to the app** |
| `docs/DECISIONS.md` | What differs from the original plan, and why |

## Limits today

- No login, no sync between devices and no family sharing yet. Use Settings, Backup to move your data.
- If browser data is cleared, records are gone. Make backups. A backup is checked row by row before anything is restored, and it is not encrypted.
- Reminders show inside the app. To be reminded while it is closed, use **Add to calendar**.
- Reading makes mistakes. On 75 photos of real receipts from shops it had never seen, the total was right on 68. On 77 made-up bills in 11 languages it was right on 69. Of the 15 others, 4 were left blank and 9 had a warning about the total. Two were wrong with a warning only about the date or the currency. The shop name was exactly right on 41 of 46 English receipts it was not tuned on (it was 40 before the latest work) and on 209 of the 260 it was tuned on (it was 122). It is still weak on Thai and on blurred Arabic and Korean bills, because the letters themselves are misread. The date was right on 285 of 306 English receipts, blank on 14 and wrong on 7. Clean PDFs read much better. Always compare with the original before saving. Handwriting is not supported.
- Bills in about 30 languages are understood (see `src/lib/words.ts`). Real photos were tested only for English, German and French; the others were tested on made-up bills, so expect more corrections there. If the language is guessed wrong, pick it on the review screen and the bill is read again.
- Records in another currency are saved, but totals and reports only add up your main currency.
