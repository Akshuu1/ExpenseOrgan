# The model that finds the total

A bill holds many amounts. The model gives each one a chance of being the total, and the app takes the likeliest when the model is sure enough. It is multinomial logistic regression (`src/lib/ranker.ts`, about 60 lines): every clue has one learned number, a candidate's numbers are added up, and softmax turns the sums into chances.

**Clues.** The words on the line, pairs of words, the kind of label, the place on the bill, the size among all amounts, how often it is printed, whether it equals the sum of the rows, subtotal plus tax, or cash less change, and what the written rules in `src/lib/parse.ts` chose. See `totalChoices` there.

**Data.** 626 receipts of [SROIE](https://rrc.cvc.uab.es/?ch=13) (ICDAR 2019, CC BY 4.0), read from the photo by the app's own reader, mistakes included. `total-examples.json` holds only the clues: no amounts and no pictures. All receipts of one shop are in the same part, so the test is on shops the model has never seen. Receipts that were looked at while the rules were written are never in the test.

| Part | Used for |
|---|---|
| train | learning the numbers |
| validation | choosing the settings and how sure the model must be |
| test | one honest measurement at the end |

    node ml/train.mjs           # train and print the results
    node ml/train.mjs --save    # and write src/lib/total-model.json for the app

`examples.ts` makes the data again from a folder of readings and a folder of SROIE answers.

**Feedback.** In the app, `src/lib/training.ts` trains further on the user's own saved bills: the text that was read, and the total the person agreed to. It always starts from the shipped model, so a deleted bill is also unlearned. What it learned is used only if it passes two checks: cross-validation on the user's bills, and no loss on 80 validation receipts that ship with the app as clues. Item categories learn too: names the user filed by hand join the examples of the nearest-neighbour classifier. Nothing is sent anywhere.
