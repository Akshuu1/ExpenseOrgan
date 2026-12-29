import mistakes from "./spelling-mistakes.json";

// The Hindi reader is often one letter off on handwriting: "लेनर" for "लेबर". A bill uses a small set of words, so
// the nearest one is usually what was written. This only ever suggests: the person decides.

/** Words seen on Indian bills, by the kind of shop. Names of people are left out on purpose: any guess there is a coin toss. */
const TOPICS: Record<string, string> = {
  building: `लेबर मजदूर मजदूरी मिस्त्री राजमिस्त्री कारीगर ठेकेदार ठेका प्लंबर बढ़ई सीमेंट रेत बालू गिट्टी मुरुम ईंट ईंटें सरिया लोहा पत्थर टाइल्स मार्बल ग्रेनाइट चूना पुट्टी प्राइमर पेंट पेंटर ऑयल डिस्टेंपर ब्रश थिनर प्लास्टर प्लाईवुड लकड़ी दरवाजा खिड़की चौखट ग्रिल शटर छत दीवार फर्श नींव खुदाई ढलाई शटरिंग वेल्डिंग सेटिंग फिटिंग निर्माण भवन कंस्ट्रक्शन कांस्ट्रक्शन बिल्डिंग मटेरियल सामग्री हार्डवेयर सेनेटरी तार कील पेंच कब्जा कुंडी ताला पाइप नल टंकी सॉकेट`,
  electric: `बिजली पंखा बल्ब ट्यूबलाइट लाइट स्विच बोर्ड वायर वायरिंग मोटर पंप कूलर फ्रिज टीवी मिक्सर प्रेस इन्वर्टर बैटरी चार्जर केबल प्लग होल्डर मीटर इलेक्ट्रिक इलेक्ट्रिकल इलेक्ट्रॉनिक्स मोबाइल रिचार्ज कवर गीजर हीटर मशीन कंप्यूटर प्रिंटर स्पीकर`,
  grocery: `चावल बासमती आटा गेहूं मैदा सूजी बेसन दाल अरहर मूंग मसूर उड़द चना राजमा छोले चीनी शक्कर गुड़ नमक तेल सरसों मूंगफली रिफाइंड घी मक्खन दूध दही पनीर छाछ लस्सी चाय पत्ती कॉफी मसाला हल्दी मिर्च धनिया जीरा राई मेथी सौंफ इलायची लौंग काजू बादाम किशमिश पोहा साबूदाना पापड़ अचार नमकीन बिस्कुट ब्रेड अंडा साबुन सर्फ शैंपू टूथपेस्ट माचिस अगरबत्ती झाड़ू किराना जनरल राशन अनाज`,
  produce: `सब्जी सब्जियां फल आलू प्याज टमाटर लहसुन अदरक गोभी पत्तागोभी भिंडी बैंगन लौकी करेला पालक मटर गाजर मूली खीरा नींबू कद्दू शिमला आम केला सेब संतरा अंगूर अनार पपीता तरबूज अमरूद नारियल`,
  food: `खाना भोजन थाली रोटी नान पराठा सब्ज़ी समोसा कचौरी जलेबी लड्डू बर्फी रसगुल्ला गुलाबजामुन पेड़ा मिठाई मिठाइयां चाट पकोड़ा डोसा इडली बिरयानी पुलाव रायता सलाद पानी कोल्डड्रिंक जूस आइसक्रीम होटल ढाबा रेस्टोरेंट भोजनालय भंडार कैटरिंग हलवाई`,
  clothes: `कपड़ा कपड़े साड़ी कुर्ता कुर्ती सलवार सूट पैंट शर्ट जींस ब्लाउज पेटीकोट दुपट्टा शॉल स्वेटर जैकेट धोती लुंगी चादर तौलिया पर्दा कंबल रजाई गद्दा तकिया जूता जूते चप्पल सैंडल मोजे बेल्ट सिलाई दर्जी वस्त्रालय गारमेंट्स फैशन टेलर बटन धागा`,
  medical: `दवा दवाई दवाइयां गोली सिरप इंजेक्शन टैबलेट कैप्सूल मरहम पट्टी मेडिकल मेडिकोज फार्मेसी अस्पताल डॉक्टर जांच परामर्श एक्सरे खून ऑपरेशन मरीज क्लिनिक`,
  farm: `खाद बीज यूरिया कीटनाशक दवाई ट्रैक्टर ट्राली जुताई बुवाई कटाई सिंचाई डीजल पेट्रोल चारा भूसा खली कृषि केंद्र फसल गोबर`,
  vehicle: `गाड़ी साइकिल मोटरसाइकिल स्कूटर टायर ट्यूब पंचर सर्विस सर्विसिंग मरम्मत रिपेयर रिपेयरिंग इंजन क्लच चेन सीट शीशा धुलाई ऑटो पार्ट्स गैरेज वर्कशॉप किराया भाड़ा ढुलाई टैक्सी टेम्पो ट्रक`,
  paper: `कॉपी किताब पुस्तक पेन पेंसिल रबर रजिस्टर फाइल कागज स्टेशनरी फोटोकॉपी प्रिंटिंग छपाई बैनर पोस्टर कार्ड लिफाफा गोंद कैंची स्कूल बैग फीस`,
  home: `बर्तन कुर्सी मेज टेबल पलंग बिस्तर अलमारी सोफा फर्नीचर प्लास्टिक बाल्टी मग डिब्बा टब कुकर कड़ाही तवा चम्मच गिलास प्लेट कटोरी स्टील एल्युमिनियम चूल्हा गैस सिलेंडर घड़ी दीवाल खिलौना खिलौने टेंट शामियाना सजावट फूल माला`,
  jewel: `सोना चांदी अंगूठी चेन हार पायल बिछिया कंगन चूड़ी चूड़ियां झुमका मंगलसूत्र ज्वेलर्स आभूषण गहने सुनार`,
};
/** Words any bill may have. */
const COMMON = `पेमेंट भुगतान नकद उधार बकाया जमा अग्रिम एडवांस कुल योग राशि रकम छूट टैक्स खर्च चार्ज शुल्क काम कार्य सामान लगाई लगवाई मजूरी रुपये हजार लाख लीटर किलो ग्राम मीटर फुट पीस नग दर्जन पैकेट बोरी बंडल डिब्बा छोटा छोटी बड़ा बड़ी नया नई पुराना लाल पीला हरा नीला सफेद काला दुकान स्टोर स्टोर्स ट्रेडर्स ट्रेडिंग एंटरप्राइजेज एजेंसी इंडस्ट्रीज ब्रदर्स संस कंपनी सेंटर मार्ट बाजार प्रोविजन श्री और का की के`;

type Word = { word: string; key: string; topic: string };

/** One spelling for things written two ways: न् or म् before a letter is the same as the dot above, and ज़ is ज. */
export const keyOf = (w: string) => w.normalize("NFD").replace(/[\u093c\u200c\u200d]/g, "").replace(/ँ/g, "ं").replace(/[नमङञण]्(?=[क-ह])/g, "ं").replace(/[^\u0900-\u097f]/g, "");

const WORDS: Word[] = Object.entries({ ...TOPICS, "": COMMON }).flatMap(([topic, list]) => list.split(/\s+/).map((word) => ({ word, key: keyOf(word), topic })));
const KNOWN = new Set(WORDS.map((w) => w.key));

// How often the reader swaps, loses or adds each letter. Learned, not guessed: 520 words drawn in handwriting-like
// fonts, blurred like a phone photo, were read by the real model, and its answers compared with what was drawn.
const { seen, lost, added, swapped } = mistakes as { seen: Record<string, number>; lost: Record<string, number>; added: Record<string, number>; swapped: Record<string, Record<string, number>> };
const letters = Object.values(seen).reduce((a, b) => a + b, 0);
/** A common mistake costs little, an unheard-of one a lot. */
const cost = (times = 0, of = 0) => Math.min(1.25, Math.max(0.2, -Math.log((times + 0.4) / (of + 24)) / 4.2));

/** How unlikely it is that `word` was written when the reader says `read`. 0 is the same word. */
export function distance(read: string, word: string): number {
  let row = [0];
  for (const c of word) row.push(row.at(-1)! + cost(lost[c], seen[c]));
  for (const r of read) {
    const extra = cost(added[r], letters / 8);
    const next = [row[0] + extra];
    [...word].forEach((c, j) => next.push(Math.min(row[j] + (c === r ? 0 : cost(swapped[c]?.[r], seen[c])), row[j + 1] + extra, next[j] + cost(lost[c], seen[c]))));
    row = next;
  }
  return row.at(-1)!;
}

/** Words that often stand together. Knowing one makes a poor reading of the other enough. */
const PAIRS = `लेबर पेमेंट/लेबर चार्ज/लेबर खर्च/मजदूरी खर्च/ऑयल पेंट/सरसों तेल/मूंगफली तेल/अरहर दाल/मूंग दाल/चना दाल/मसूर दाल/उड़द दाल/चाय पत्ती/बासमती चावल/लाल मिर्च/काला नमक/सीमेंट बोरी/ईंट भट्ठा/वायर बंडल/नल फिटिंग/बिजली फिटिंग/स्कूल बैग/स्कूल फीस/गैस सिलेंडर/दूध पैकेट/ढुलाई भाड़ा/गाड़ी भाड़ा/ट्रैक्टर भाड़ा/जनरल स्टोर/किराना स्टोर/मेडिकल स्टोर/किराना भंडार/मिष्ठान भंडार/वस्त्र भंडार/खाद बीज/बिल्डिंग मटेरियल/प्लास्टर काम/पेंट काम/टाइल्स काम/कुल योग/कुल राशि/ऑटो पार्ट्स`.split("/").map((p) => p.split(" "));

const SURE = 0.16, SURE_ON_TOPIC = 0.26, CLEARLY = 0.05, POSSIBLE = 0.3, IN_PAIR = 0.65, TOPIC_BONUS = 0.04;

/** The words this may be, best first. One answer means it is fairly sure; none, that nothing is close. */
function options(word: string, topic: string, neighbours: string[] = []): string[] {
  const key = keyOf(word);
  if (key.length < 3 || KNOWN.has(key)) return [];
  const far = (k: string) => distance(key, k) / Math.max(key.length, k.length);
  const all = WORDS.filter((w) => Math.abs(w.key.length - key.length) < 4 && w.key.length > 2)
    .map((w) => ({ ...w, far: far(w.key) - (topic && w.topic === topic ? TOPIC_BONUS : 0) }))
    .sort((a, b) => a.far - b.far)
    .filter((w, i, list) => list.findIndex((x) => x.key === w.key) === i);
  const [first, second] = all;
  if (first && first.far <= (topic && first.topic === topic ? SURE_ON_TOPIC - TOPIC_BONUS : SURE) && !(second && second.far - first.far < CLEARLY)) return [first.word];
  const partners = PAIRS.flatMap(([a, b]) => (neighbours.includes(keyOf(a)) ? [b] : neighbours.includes(keyOf(b)) ? [a] : []))
    .map((w) => ({ word: w, far: far(keyOf(w)) })).filter((w) => w.far <= IN_PAIR).sort((a, b) => a.far - b.far);
  if (partners[0] && !(partners[1] && partners[1].far - partners[0].far < CLEARLY)) return [partners[0].word];
  return all.filter((w) => w.far <= POSSIBLE && w.far - first.far < 0.12).slice(0, 3).map((w) => w.word);
}

const split = (s: string) => s.split(/([\u0900-\u097f]+)/);

const LABEL = 0.3;
const LABELS = ["क्रमांक", "दिनांक", "तारीख"].map((word) => ({ word, key: keyOf(word) }));
/** "कूमांकः 240" is "क्रमांक 240". These printed headings are put right without asking: they only tell which number is which. */
export const fixLabels = (line: string) => !/\d/.test(line) ? line : split(line).map((w) => {
  const key = keyOf(w).replace(/ः$/, ""); // the colon after a heading
  const near = key.length < 5 ? undefined : LABELS.map((l) => ({ ...l, far: distance(key, l.key) / Math.max(key.length, l.key.length) })).sort((a, b) => a.far - b.far)[0];
  return near && near.far < LABEL ? near.word : w;
}).join("");

/** What kind of shop it is, from the words on the bill that are clear. */
export function topicOf(text: string): string {
  const votes = new Map<string, number>();
  for (const key of new Set(split(text).map(keyOf))) for (const w of WORDS) if (w.topic && w.key === key) votes.set(w.topic, (votes.get(w.topic) ?? 0) + 1);
  const [a, b] = [...votes].sort((x, y) => y[1] - x[1]);
  return a && a[1] > (b?.[1] ?? 0) ? a[0] : "";
}

/** What a misread Hindi name may have been. Empty when it looks right, or when nothing is close. */
export function suggestSpelling(text: string, topic = ""): string[] {
  const parts = split(text);
  const first = parts.map((w) => options(w, topic));
  // Now that some words are settled, look at the others beside them.
  const settled = parts.map((w, i) => (first[i].length === 1 ? first[i][0] : w));
  const all = parts.map((w, i) => (first[i].length === 1 ? first[i] : options(w, topic, [keyOf(settled[i - 2] ?? ""), keyOf(settled[i + 2] ?? "")].filter(Boolean))));
  const open = all.findIndex((o) => o.length > 1);
  const write = (pick: number) => parts.map((w, i) => (all[i].length === 1 ? all[i][0] : i === open ? all[i][pick] : w)).join("");
  return (open < 0 ? [write(0)] : all[open].map((_, n) => write(n))).filter((t) => t !== text);
}
