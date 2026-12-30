# What differs from the original plan, and why

| Plan | What was built | Why |
|---|---|---|
| Python server reading bills | Reading happens in the browser | Costs nothing, and private bills never leave the device. PyMuPDF is also AGPL or paid, which is a risk for a closed product |
| Login first | Works with no login | People can try it at once. Login is needed only for sync and sharing |
| Separate Expenses and Transactions screens | One Bills screen with filters | They showed the same records twice |
| Separate Warranties and Repairs screens | Tabs inside Products, plus each product's page | They only make sense next to the product |
| Product pictures from a catalogue | The user's own photo, or a drawing of the type of product | There is no free, reliable catalogue, and a wrong picture is worse than none |
| Push reminders | Reminders in the app, plus a calendar file | Push to a closed app needs a server |
| Total found by the word "Total" | Every hint votes: total lines, cash minus change, subtotal plus tax, sum of rows | One misread word or a lost decimal point no longer decides the amount |
| Products and reminders added by hand | Saving a bill pre-ticks things you keep, and monthly bills, and deleting it offers to remove both | One entry should fill every screen, and a wrong one should be easy to undo |
| One language and rupees | Bill words of about 30 languages are swapped for English ones first, then one set of rules reads them all. Reading models are 1 to 4 MB each and download only when a bill needs one | Adding a language is adding a word list, not new code |
| Handwritten bills | Numbers proved by arithmetic | Quantity x rate and the total settle a misread digit ("2H80" is 2480, "1515/-" is not 15151), and only when one answer fits. When quantity x rate = amount on every row, and the rows add up to the total, the numbers are filled in and the user is asked to type the names. Free models cannot read handwritten Indian words reliably, so names that stay unclear are left for the user |
| Big vision models (VLM) in the app | Not used | Tested on a real handwritten Hindi bill: GLM-OCR (0.7 GB), Qwen3.5-0.8B (0.7 GB) and Qwen3-VL-2B (1.5 GB) took 80 to 130 seconds and 3 to 4 GB of memory on a computer, and all misread the numbers or made some up. An 8 MB Hindi model did better in 2 seconds |
| Hindi spelling | Fit with the picture (CTC) plus learned letter mistakes, a word list, the kind of shop and the neighbouring word | Of 520 blurred test words in fonts it was not tuned on, 189 were read right at first and 308 after; 6 wrong readings became another wrong word and no right one was spoiled. Of 492 words outside the list, 5 were changed wrongly, so the app still asks to compare. Text alone, the earlier way, could only suggest |
| Shop name | Rules: the seller stands above its own address, a legal ending such as "Pvt Ltd" or "Sdn Bhd" marks it, what follows "Bill to" is the buyer, and a name split over two lines is joined | Rules can be read and explained, and a wrong one can be traced. On 260 English receipts used to write them, exact names rose from 122 to 209; on 46 kept aside from 40 to 41. Where only a buyer or items can be read, the box stays empty |
| Item categories | Nearest neighbours over pieces of 3 and 4 letters, then keyword rules | On 654 real shop product names, right answers went from 298 to 467, and wrong ones from 56 to 46. On 235 everyday English and Hindi names written for this test, from 54 to 207. The author of the examples also wrote those 235, and the cut-off was chosen on both sets, so new bills may do a little worse. Logistic regression on the same examples was no better and needed about a second of training. |
| Learning from the user | The saved bills are the memory: a category picked by hand carries the time it was picked | No second store to back up or keep in step. Deleting the bill or picking again changes what is remembered. Our own guesses are never learned from. A shop filed two different ways lately is judged by its items instead. |
| Which amount is the total | Rules, then a small trained model (softmax ranking of all amounts) | On 975 test bills the right total went from 670 to 924; on the 502 of them that are photos of real receipts from 347 to 465. Rules stay as one of its clues and as the answer when it is unsure. A few hundred numbers can be read and explained, and training on 20 bills took about 0.03 seconds on a computer |
| Training the model on the user's bills | Started again from the shipped model each time, and used only after two checks | A handful of odd bills must not spoil the reader for all others, so 80 bills ship inside the app as an exam |
| White letters on a coloured bar | Found by shape and turned black before reading | Many invoices print the final total this way, and the reader saw nothing there |
| Photo reader | PaddleOCR first, Tesseract second. Both run in the browser, about 40 MB downloaded once and then kept for offline use | On 72 real receipts the right total went from 52 with Tesseract alone to 65. Tesseract now runs only when the first reading is not clear, up to 4 processor cores are used, and the network picks the best letter itself, which roughly halved the waiting |
| Backup file | One line of JSON per bill, checked before restoring | One big JSON value needs room for every photo at once, which a phone may not have. Every row is checked first, because one damaged row could stop a whole screen from opening |
| Bills shared from another app | They wait in their own cache and leave it only once saved | Before, a reload in the middle of reading lost the bill |
| Engines and app cached apart | The engine cache is named after a hash of its files | A new deploy no longer mixes new code with old models, and phones do not download 40 MB again for a small change |
| Paid plans | Not built | Charging needs a payment gateway, which the plan excludes |

## Changes to the planned database

The corrected version is in `supabase/migrations/0001_schema.sql`.

- `transactions` gains category, invoice number, due date, billing period, a link to its recurring bill and a link from a refund to its purchase.
- `merchants` gains an owner. One shared list would show every user where others shop.
- `document_links` is new, so a manual or warranty card can belong to a product.
- `household_invites` is new. It stores only a hash of each invitation code.
- Repairs and servicing link to the bill instead of storing their own cost, so money is never counted twice.
- A record is private unless its owner shares it with the household. The database itself enforces this with Row Level Security. `supabase/tests/run.sh` checks it with four users: owner, member, viewer and stranger.
