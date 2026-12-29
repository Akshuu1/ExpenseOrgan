# The model that finds the total

A bill holds many amounts. The model gives each one a chance of being the total, and the app takes the likeliest when the model is sure enough. It is multinomial logistic regression (`src/lib/ranker.ts`, about 60 lines): every clue has one learned number, a candidate's numbers are added up, and softmax turns the sums into chances.

**Clues.** The words on the line, pairs of words, the kind of label, the place on the bill, the size among all amounts, how often it is printed, whether it equals the sum of the rows, subtotal plus tax, or cash less change, and what the written rules in `src/lib/parse.ts` chose. See `totalChoices` there.

**Data.** 1,004 bills in 13 languages, read from the picture by the app's own reader, mistakes included. `total-examples.json` holds only the clues: no amounts, no pictures, and no word that was seen at fewer than 8 shops. 493 are photos of real receipts. The other 511 were made by a computer, because free real bills with known totals do not exist for most languages. Those are cleaner than life, so the results are always printed apart.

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

Names without a link are datasets on Hugging Face. Two more were left out: Turkish (photos twice, a wrong answer, no licence) and Russian (only noisy black and white copies).

The bills are split 697 / 155 / 152, about 70 / 15 / 15 in every language. All bills of one shop are in the same part, so the test is on shops the model has never seen. Receipts that were looked at while the rules were written are never in the test.

| Part | Used for |
|---|---|
| train | learning the numbers |
| validation | choosing the settings and how sure the model must be |
| test | one honest measurement at the end |

**Results on the 152 test bills**, looked at once, after all settings were fixed. The right total was found on:

| | Bills | Rules alone | Rules and model |
|---|---|---|---|
| All | 152 | 116 (76%) | 136 (89%) |
| Photos of real receipts | 75 | 60 (80%) | 68 (91%) |
| Made-up bills | 77 | 56 (73%) | 68 (88%) |

Read again from the pictures with the finished app, 137 were right, 4 were left blank and 11 were wrong. Of those 11, 9 had a warning about the total and 2 only one about the date or the currency. Most languages have only 3 to 15 test bills, too few for a percentage of their own. Arabic is the weakest (5 of 9): the reader itself often loses the amount.

    node ml/train.mjs           # train, print train and validation
    node ml/train.mjs --test    # also open the test part
    node ml/train.mjs --save    # and write src/lib/total-model.json for the app

`examples.ts` makes the data again from a list of readings with their true totals.

**Feedback.** In the app, `src/lib/training.ts` trains further on the user's own saved bills: the text that was read, and the total the person agreed to. It always starts from the shipped model, so a deleted bill is also unlearned. What it learned is used only if it passes two checks: cross-validation on the user's bills, and 80 validation bills that ship with the app as clues. On those it may not fill in one more wrong amount, and may get at most one fewer right. Item categories learn too: names the user filed by hand join the examples of the nearest-neighbour classifier. Nothing is sent anywhere.
