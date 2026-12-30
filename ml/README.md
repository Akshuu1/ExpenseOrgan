# The model that finds the total

A bill holds many amounts. The model gives each one a chance of being the total, and the app takes the likeliest when the model is sure enough. It is multinomial logistic regression (`src/lib/ranker.ts`, about 60 lines): every clue has one learned number, a candidate's numbers are added up, and softmax turns the sums into chances.

**Clues.** The words on the line, pairs of words, the kind of label, the place on the bill, the size among all amounts, how often it is printed, whether it equals the sum of the rows, subtotal plus tax, or cash less change, and what the written rules in `src/lib/parse.ts` chose. See `totalChoices` there.

**Data.** 6,744 bills, read from pictures with their mistakes included. The first 1,004 are in 13 languages. `total-examples.json.gz` holds only the clues: no amounts, no pictures, and no word that was seen at fewer than 8 shops (or 8 bills, where the shop is not known). 3,541 are photos of real receipts and tickets; the others were made by a computer. Those are cleaner than life, so the results are always printed apart.

| Language | Bills | Kind | Source | Licence |
|---|---|---|---|---|
| English | 306 | photos | [SROIE](https://rrc.cvc.uab.es/?ch=13), ICDAR 2019 | CC BY 4.0 |
| Indonesian | 98 | photos | naver-clova-ix/cord-v2 | CC BY 4.0 |
| Portuguese | 71 | photos, totals written down by hand | Francisco-Cruz/InvoicesReceiptsPT | Apache 2.0 |
| Korean | 18 | photos, totals written down by hand | HumynLabs/Korean_Receipts_Dataset | CC BY 4.0 |
| English, French, Italian, German | 20, 34, 34, 34 | made up | albertobarnabo/synthetic-receipts-ocr | Apache 2.0 |
| English (Indian GST) | 70 | made up | arpandeb/synthetic-indian-gst-invoices | not stated |
| Hindi, Kannada | 20, 20 | made up | Divya52/indian-gst-invoices | CC BY 4.0 |
| Arabic | 60 | made up | masterofaudio2077/egyptian-receipts-ocr | CC BY 4.0 |
| Spanish | 55 | made up | INIGOGGLLTN-00/invoices-es-synthetic-eval | Apache 2.0 |
| Japanese | 55 | made up | raihan-js/invoice-check-jp | CC BY 4.0 |
| Korean | 55 | made up | dongho0927/korean-receipt-synth | CC BY 4.0 |
| Thai | 54 | made up | DuckerMaster/Thai-Synth-Receipts | MIT |

| Indonesian | 779 | photos (the training part; the 98 above are from its validation part) | naver-clova-ix/cord-v2 | CC BY 4.0 |
| Mostly English | 999 | photos | mychen76/invoices-and-receipts_ocr_v1 | not stated |
| English | 484 | made up, one layout | mychen76/invoices-and-receipts_ocr_v1 | not stated |
| English | 750 | made up, 50 layouts | mathieu1256/FATURA2-invoices | not stated here |
| Many: shops, fares, tolls, hotels, phone bills, flights | 1,228, of them 397 from India | photos, read by the app's own reader | T0rl/ReceiptBench | MIT |
| Mixed, no fixed structure | 1,500 | made up by `odd.ts`: chat lines, the total first or without a word, "450/-", labels after the amount, letters misread | our own | |

Names without a link are datasets on Hugging Face. Bills whose true total is nowhere in the text were left out of the new sets, because no model can find it: for ReceiptBench 41 of 1,269. Two more were left out: Turkish (photos twice, a wrong answer, no licence) and Russian (only noisy black and white copies).

The bills are split about 70 / 15 / 15 in every set. Where the shop is known, all its bills are in the same part. In CORD, the second set and the made-up ones it is not known, so a shop or a layout can be in two parts, which makes those results a little too good.

| Part | Used for |
|---|---|
| train | learning the numbers |
| validation | choosing the settings and how sure the model must be |
| test | one honest measurement at the end |

**Results on the 975 test bills**, after the settings were chosen on the validation bills. The right total was found on:

| | Bills | Rules alone | Rules and model |
|---|---|---|---|
| All | 975 | 670 (69%) | 924 (95%) |
| Photos of real receipts | 502 | 347 (69%) | 465 (93%) |
| Made-up bills | 473 | 323 (68%) | 459 (97%) |

ReceiptBench is the hardest and the closest to daily life: 143 of 157 (91%). The test part was opened a few times while clues were being added, and some of its Indian tickets were among the misreadings that were looked at when rules were written, so read these results as slightly too good.

When the model says it is at least 90% sure, which it is on 80% of the test bills, it is right on 772 of 778 (99%). In the finished app 2 of the 975 bills got a wrong total without any warning. Most languages other than English and Indonesian have only 3 to 15 test bills, too few for a percentage of their own. Arabic is the weakest (5 of 9): the reader itself often loses the amount.

    node ml/train.mjs           # train, print train and validation
    node ml/train.mjs --test    # also open the test part
    node ml/train.mjs --save    # and write src/lib/total-model.json for the app

**Real Indian bills.** The 397 from ReceiptBench are cab, bus, train and flight tickets, tolls, fuel and food. The app now finds the right total on 373 (94%), up from 333. Only 34 of them are in the test part (28 right). Most were saved from an app or a mail, and few are paper from a small shop.

Item rows were checked on 134 photos of real medical wholesale invoices from Surat ([rajdeepsingh67/indian-pharmacy-invoices](https://huggingface.co/datasets/rajdeepsingh67/indian-pharmacy-invoices), CC BY 4.0). Of 257 medicines, 207 now come out with the right name and amount, up from 101. The rules were written while looking at these invoices, and all went to one buyer, so another shop's may do worse. They have no written-down totals, so they are not in the training data.

`examples.ts` makes the data again from a list of readings with their true totals.

**Feedback.** In the app, `src/lib/training.ts` trains further on the user's own saved bills: the text that was read, and the total the person agreed to. It always starts from the shipped model, so a deleted bill is also unlearned. What it learned is used only if it passes two checks: cross-validation on the user's bills, and 80 validation bills that ship with the app as clues. On those it may not fill in one more wrong amount, and may get at most one fewer right. Item categories learn too: names the user filed by hand join the examples of the nearest-neighbour classifier. Nothing is sent anywhere.
