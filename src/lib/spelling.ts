import { type Slice, UNLIKELY } from "./slices";
import mistakes from "./spelling-mistakes.json";

// The Hindi reader is often one letter off on handwriting: "लेनर" for "लेबर". A bill uses a small set of words, so
// the nearest one is usually what was written. This only ever suggests: the person decides.

/** Words seen on Indian bills, by the kind of shop. Names of people are left out on purpose: any guess there is a coin toss. */
const TOPICS: Record<string, string> = {
  building: `लेबर मजदूर मजदूरी मिस्त्री राजमिस्त्री कारीगर ठेकेदार ठेका प्लंबर बढ़ई सीमेंट रेत बालू गिट्टी मुरुम ईंट ईंटें सरिया लोहा पत्थर टाइल्स मार्बल ग्रेनाइट चूना पुट्टी प्राइमर पेंट पेंटर ऑयल डिस्टेंपर ब्रश थिनर प्लास्टर प्लाईवुड लकड़ी दरवाजा खिड़की चौखट ग्रिल शटर छत दीवार फर्श नींव खुदाई ढलाई शटरिंग वेल्डिंग सेटिंग फिटिंग निर्माण भवन कंस्ट्रक्शन कांस्ट्रक्शन बिल्डिंग मटेरियल सामग्री हार्डवेयर सेनेटरी तार कील पेंच कब्जा कुंडी ताला पाइप नल टंकी सॉकेट बजरी कंक्रीट टीन चादरें पाइपें एंगल चैनल प्लाई सनमाइका फेविकोल हथौड़ा फावड़ा तसला गैंती आरी रंदा छेनी कुल्हाड़ी रस्सी तिरपाल बोल्ट नट स्क्रू वॉशर वाल्व टोंटी सिंक वॉशबेसिन कमोड टॉयलेट बाथरूम रसोई कमरा गेट जाली कांच शीशे लॉक हैंडल पॉलिश वार्निश तारपीन जिप्सम पीओपी मिक्सचर रोड़ी मिट्टी भराई तोड़फोड़ मलबा`,
  electric: `बिजली पंखा बल्ब ट्यूबलाइट लाइट स्विच बोर्ड वायर वायरिंग मोटर पंप कूलर फ्रिज टीवी मिक्सर प्रेस इन्वर्टर बैटरी चार्जर केबल प्लग होल्डर मीटर इलेक्ट्रिक इलेक्ट्रिकल इलेक्ट्रॉनिक्स मोबाइल रिचार्ज कवर गीजर हीटर मशीन कंप्यूटर प्रिंटर स्पीकर एलईडी ट्यूब तार फ्यूज एमसीबी स्टेबलाइजर रिमोट एडाप्टर ईयरफोन हेडफोन सिम टॉर्च आयरन वॉशिंग कैमरा लैपटॉप`,
  grocery: `चावल बासमती आटा गेहूं मैदा सूजी बेसन दाल अरहर मूंग मसूर उड़द चना राजमा छोले चीनी शक्कर गुड़ नमक तेल सरसों मूंगफली रिफाइंड घी मक्खन दूध दही पनीर छाछ लस्सी चाय पत्ती कॉफी मसाला हल्दी मिर्च धनिया जीरा राई मेथी सौंफ इलायची लौंग काजू बादाम किशमिश पोहा साबूदाना पापड़ अचार नमकीन बिस्कुट ब्रेड अंडा साबुन सर्फ शैंपू टूथपेस्ट माचिस अगरबत्ती झाड़ू किराना जनरल राशन अनाज सोयाबीन अजवाइन हींग तेजपत्ता दालचीनी कालीमिर्च अमचूर खसखस तिल मखाना सुपारी केसर सेवई मैगी नूडल्स सॉस जैम शहद बूरा मिश्री वनस्पति डालडा डिटर्जेंट फिनाइल हारपिक सोडा टिशू मोमबत्ती कपूर टॉफी चॉकलेट चिप्स ओट्स ज्वार बाजरा मक्का रागी चोकर इमली लोबिया`,
  produce: `सब्जी सब्जियां फल आलू प्याज टमाटर लहसुन अदरक गोभी पत्तागोभी भिंडी बैंगन लौकी करेला पालक मटर गाजर मूली खीरा नींबू कद्दू शिमला आम केला सेब संतरा अंगूर अनार पपीता तरबूज अमरूद नारियल तुरई परवल अरबी कटहल मिर्ची चुकंदर शकरकंद हरी धनिया पुदीना सहजन टिंडा ककड़ी सीताफल चीकू लीची नाशपाती आड़ू बेर जामुन मौसमी अनानास सिंघाड़ा`,
  food: `खाना भोजन थाली रोटी नान पराठा सब्ज़ी समोसा कचौरी जलेबी लड्डू बर्फी रसगुल्ला गुलाबजामुन पेड़ा मिठाई मिठाइयां चाट पकोड़ा डोसा इडली बिरयानी पुलाव रायता सलाद पानी कोल्डड्रिंक जूस आइसक्रीम होटल ढाबा रेस्टोरेंट भोजनालय भंडार कैटरिंग हलवाई पूरी सैंडविच बर्गर पिज्जा मोमोज नूडल चाउमीन मंचूरियन पनीर कढ़ी राजमा मिठाइयाँ गुलाब जामुन रबड़ी खीर हलवा गुझिया मिष्ठान स्वीट्स नाश्ता चटनी सब्ज़ियां कॉफ़ी शिकंजी शेक भटूरे पावभाजी वड़ा उपमा रसमलाई सोनपापड़ी कैफे बेकरी केक पेस्ट्री`,
  clothes: `कपड़ा कपड़े साड़ी कुर्ता कुर्ती सलवार सूट पैंट शर्ट जींस ब्लाउज पेटीकोट दुपट्टा शॉल स्वेटर जैकेट धोती लुंगी चादर तौलिया पर्दा कंबल रजाई गद्दा तकिया जूता जूते चप्पल सैंडल मोजे बेल्ट सिलाई दर्जी वस्त्रालय गारमेंट्स फैशन टेलर बटन धागा रूमाल वस्त्र पजामा पायजामा लहंगा चुन्नी लेगिंग टीशर्ट निक्कर बनियान अंडरवियर टोपी मफलर कोट टाई फ्रॉक लोअर बेडशीट गमछा अस्तर इलास्टिक जिप सिल्क सूती ऊनी रेडीमेड`,
  medical: `दवा दवाई दवाइयां गोली सिरप इंजेक्शन टैबलेट कैप्सूल मरहम पट्टी मेडिकल मेडिकोज फार्मेसी अस्पताल डॉक्टर जांच परामर्श एक्सरे खून ऑपरेशन मरीज क्लिनिक औषधि औषधालय इलाज ड्रॉप ट्यूब ओआरएस थर्मामीटर मास्क सैनिटाइजर ग्लूकोज विटामिन कैल्शियम इंसुलिन रुई पैथोलॉजी अल्ट्रासाउंड भर्ती नर्सिंग चिकित्सालय दांत चश्मा`,
  farm: `खाद बीज यूरिया कीटनाशक दवाई ट्रैक्टर ट्राली जुताई बुवाई कटाई सिंचाई डीजल पेट्रोल चारा भूसा खली कृषि केंद्र फसल गोबर डीएपी पोटाश जिंक सल्फेट स्प्रे थ्रेशर रोटावेटर हल मजदूरों पाइपलाइन ड्रिप पशु आहार`,
  vehicle: `गाड़ी साइकिल मोटरसाइकिल स्कूटर टायर ट्यूब पंचर सर्विस सर्विसिंग मरम्मत रिपेयर रिपेयरिंग इंजन क्लच चेन सीट शीशा धुलाई ऑटो पार्ट्स गैरेज वर्कशॉप किराया भाड़ा ढुलाई टैक्सी टेम्पो ट्रक ऑयल ब्रेक गियर फिल्टर बैटरी हॉर्न हेडलाइट इंडिकेटर बंपर बेयरिंग ग्रीस कूलेंट एक्सेल स्पोक हैंडल साइलेंसर पहिया मोटर्स बीमा`,
  paper: `कॉपी किताब पुस्तक पेन पेंसिल रबर रजिस्टर फाइल कागज स्टेशनरी फोटोकॉपी प्रिंटिंग छपाई बैनर पोस्टर कार्ड लिफाफा गोंद कैंची स्कूल बैग फीस नोटबुक डायरी स्केल शार्पनर मार्कर स्टेपलर टेप चार्ट पेपर फोल्डर लेमिनेशन जिल्द कम्पास स्याही यूनिफॉर्म ट्यूशन प्रवेश परीक्षा`,
  home: `बर्तन कुर्सी मेज टेबल पलंग बिस्तर अलमारी सोफा फर्नीचर प्लास्टिक बाल्टी मग डिब्बा टब कुकर कड़ाही तवा चम्मच गिलास प्लेट कटोरी स्टील एल्युमिनियम चूल्हा गैस सिलेंडर घड़ी दीवाल खिलौना खिलौने टेंट शामियाना सजावट फूल माला थाल परात भगोना कड़छी बेलन चकला छलनी चिमटा सरौता मथानी तसली सूप झाड़न पोछा वाइपर कूड़ादान बोतल जग मटका घड़ा सुराही डोरमैट कालीन दरी चटाई गद्दे रैक स्टूल खटिया चारपाई पतीला ढक्कन हैंगर मच्छरदानी बेडशीट`,
  jewel: `सोना चांदी अंगूठी चेन हार पायल बिछिया कंगन चूड़ी चूड़ियां झुमका मंगलसूत्र ज्वेलर्स आभूषण गहने सुनार नथ मांगटीका बाली कड़ा लॉकेट मोती हीरा पन्ना रत्न गिलट`,
};
/** Words any bill may have. */
const COMMON = `किराणा पेमेंट भुगतान नकद उधार बकाया जमा अग्रिम एडवांस कुल योग राशि रकम छूट टैक्स खर्च चार्ज शुल्क काम कार्य सामान लगाई लगवाई मजूरी रुपये हजार लाख लीटर किलो किलोग्राम मिलीलीटर ग्राम मीटर फुट पीस नग दर्जन पैकेट बोरी बंडल डिब्बा छोटा छोटी बड़ा बड़ी नया नई पुराना विवरण मात्रा कीमत मूल्य सामग्री वस्तु क्रमांक दिनांक नंबर ग्राहक मोबाइल पता हस्ताक्षर धन्यवाद प्रति इकाई दर्ज लाल पीला हरा नीला सफेद काला दुकान स्टोर स्टोर्स ट्रेडर्स ट्रेडिंग एंटरप्राइजेज एजेंसी इंडस्ट्रीज ब्रदर्स संस कंपनी सेंटर मार्ट बाजार प्रोविजन इंटरप्राइजेज सुपर शॉप शोरूम एंड सन्स सर्विसेज श्री और का की के`;

/** Common names. Only ever offered, never written in: one letter makes another person. */
const NAMES = `सुधाकर रमेश सुरेश महेश दिनेश गणेश प्रकाश विजय अजय संजय मनोज राजेश मुकेश कैलाश हरीश गोपाल मोहन सोहन कृष्णा लक्ष्मी दुर्गा शंकर भोला बजरंग शिवम सत्यम अग्रवाल गुप्ता शर्मा वर्मा तिवारी मिश्रा पांडेय पाण्डेय द्विवेदी त्रिवेदी चौधरी पटेल यादव कुशवाहा विश्वकर्मा महावीर बालाजी राम श्याम सीता राधा गीता सुनीता अनीता सरिता कविता पूजा आरती ज्योति किरण अनिल सुनील राकेश नरेश महेंद्र राजेंद्र सुरेंद्र नरेंद्र धर्मेंद्र जितेंद्र रविंद्र देवेंद्र विनोद प्रमोद अशोक आलोक दीपक पंकज नीरज विकास विनय विवेक अमित सुमित रोहित मोहित राहुल रवि शिव विष्णु ब्रह्मा हनुमान सरस्वती पार्वती अन्नपूर्णा वैष्णो साईं कुमार कुमारी सिंह ठाकुर राजपूत चौहान सोनी साहू जैन खान अली अंसारी शेख पठान जोशी शुक्ला दुबे चौबे पाठक दीक्षित त्रिपाठी श्रीवास्तव सक्सेना माथुर अरोड़ा कपूर मेहता शाह देसाई पाटिल जाधव शिंदे कुलकर्णी राठौर परमार सोलंकी बंसल गोयल मित्तल जिंदल सिंघल न्यू भारत नेशनल इंडिया`;

type Word = { word: string; key: string; topic: string };

/** One spelling for things written two ways: न् or म् before a letter is the same as the dot above, and ज़ is ज. */
export const keyOf = (w: string) => w.normalize("NFD").replace(/[\u093c\u200c\u200d]/g, "").replace(/ँ/g, "ं").replace(/[नमङञण]्(?=[क-ह])/g, "ं").replace(/[^\u0900-\u097f]/g, "");

const WORDS: Word[] = Object.entries({ ...TOPICS, "": COMMON }).flatMap(([topic, list]) => list.split(/\s+/).map((word) => ({ word, key: keyOf(word), topic })));
const KNOWN = new Set([...WORDS.map((w) => w.key), ...NAMES.split(" ").map(keyOf)]);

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

// Chosen on 765 drawn words, then checked on 520 others in fonts it had not seen: 94 put right, 3 wrong, none of the 189 good ones spoiled.
// Of 492 words that are not in the lists above, 5 were wrongly changed. So the person is always asked to compare.
const BY_MISTAKE = 4, SEEN = 1.4, SHORT = 1, APART = 0.45, ON_TOPIC = 0.4, MAYBE = 2.4;

/** Two chances added up, both kept as logarithms. */
const either = (a: number, b: number) => (a === -Infinity ? b : b === -Infinity ? a : Math.max(a, b) + Math.log1p(Math.exp(-Math.abs(a - b))));

/** How likely the picture shows exactly this word (a logarithm). Every way the letters can lie over the slices counts. */
export function chanceOf(slices: Slice[], word: string, giveUp = -Infinity): number {
  // Between any two letters, and at both ends, there may be slices with nothing in them.
  const path = ["", ...[...word].flatMap((c) => [c, ""])];
  let at: number[] = path.map((_, i) => (i ? -Infinity : 0));
  for (const [t, slice] of slices.entries()) {
    const next = path.map((c, i) => {
      let from = t ? at[i] : i < 2 ? 0 : -Infinity;
      if (t && i) from = either(from, at[i - 1]);
      if (t && i > 1 && c && c !== path[i - 2]) from = either(from, at[i - 2]);
      return from === -Infinity ? from : from + Math.log(slice[c] ?? UNLIKELY / 10);
    });
    at = next;
    if (Math.max(...at) < giveUp) return -Infinity;
  }
  return either(at.at(-1)!, at.at(-2) ?? -Infinity);
}

const SCREENED = [...WORDS, ...NAMES.split(" ").map((word) => ({ word, key: keyOf(word), topic: "name" }))].filter((w) => w.key.length > 2);

/**
 * The words the picture allows, best first. Two witnesses must agree: how well the word fits the picture, and how
 * easily the reader makes this very mistake. `sure` when one word stands out so clearly that it is what was written.
 */
export function wordsSeen(slices: Slice[], read: string, topic = ""): { sure: boolean; words: string[] } {
  const key = keyOf(read);
  if (key.length < 3 || KNOWN.has(key)) return { sure: false, words: [] };
  const own = chanceOf(slices, read.normalize("NFD"));
  const all: { word: string; key: string; topic: string; far: number }[] = [];
  for (const w of SCREENED) {
    const size = Math.max(key.length, w.key.length);
    if (Math.abs(w.key.length - key.length) > 3) continue;
    const room = MAYBE + ON_TOPIC - (BY_MISTAKE * distance(key, w.key)) / size;
    if (room < -0.5) continue; // too different to look at the picture for
    const far = (own - chanceOf(slices, w.word.normalize("NFD"), own - (room + 0.5) * size)) / size + (BY_MISTAKE * distance(key, w.key)) / size - (topic && w.topic === topic ? ON_TOPIC : 0);
    if (far <= MAYBE) all.push({ ...w, far });
  }
  all.sort((a, b) => a.far - b.far);
  const list = all.filter((w, i) => all.findIndex((x) => x.key === w.key) === i);
  const [first, second] = list;
  if (!first) return { sure: false, words: [] };
  const alone = !second || second.far - first.far > APART;
  // A word of this very kind of shop needs less proof: "स्माल" in a clothes shop is "रूमाल".
  const fits = topic !== "" && first.topic === topic;
  return { sure: alone && first.topic !== "name" && (fits || first.far <= (key.length < 4 ? SHORT : SEEN)), words: (alone ? [first] : list.filter((w) => w.far - first.far < APART).slice(0, 3)).map((w) => w.word) };
}

const HINDI = /[\u0900-\u0963\u0971-\u097f]/;

/** One piece of a bill, its words compared with the picture. `maybe` holds what an unclear word may be, to offer to the person. */
export function mendReading<R extends { text: string; sure: number; slices: Slice[] }>(r: R, topic = ""): R & { mended: boolean; maybe: Record<string, string[]> } {
  const maybe: Record<string, string[]> = {};
  const same = { ...r, mended: false, maybe };
  if (!HINDI.test(r.text)) return same;
  // Which letter was read in which slice.
  const letters: { c: string; at: number }[] = [];
  let before = "";
  r.slices.forEach((slice, at) => {
    const c = Object.entries(slice).reduce((a, b) => (b[1] > a[1] ? b : a), ["", 0] as [string, number])[0];
    if (c && c !== before) letters.push({ c, at });
    before = c;
  });
  // Cut into words, each with the slices up to the space on either side.
  let mended = false, clear = true, text = "", i = 0;
  while (i < letters.length) {
    let j = i;
    while (j < letters.length && HINDI.test(letters[j].c)) j++;
    if (j === i) { text += letters[i++].c; continue; }
    const word = letters.slice(i, j).map((l) => l.c).join("");
    const read = apart(tidyVowels(word));
    if (/^[\u0900-\u0903\u093a-\u094f]+$/.test(read)) { // a dot or a sign with no letter to stand on is a speck
      [mended, text] = [true, text.trimEnd()];
      i = j;
      continue;
    }
    const seen = read.includes(" ") ? { sure: false, words: [] } : wordsSeen(r.slices.slice(i ? letters[i - 1].at + 1 : 0, j < letters.length ? letters[j].at : undefined), read, topic);
    if (seen.sure) [text, mended] = [text + seen.words[0], true];
    else {
      text += read;
      if (seen.words.length) maybe[read] = seen.words;
      if (read !== tidyVowels(word)) mended = true;
      else if (!KNOWN.has(keyOf(read))) clear = false;
    }
    i = j;
  }
  // A word that both the picture and the list agree on is a good reading, however unsure the network was of its letters.
  return mended ? { ...r, text: text.trim(), sure: clear ? Math.max(r.sure, 0.9) : r.sure, mended, maybe } : { ...same, maybe };
}

const SHOP_WORDS = new Set(WORDS.map((w) => w.key));
/** "न्यूफैशन": two words of the lists with the space lost. */
function apart(word: string): string {
  if (KNOWN.has(keyOf(word))) return word;
  for (let i = 3; i <= word.length - 3; i++) {
    const [a, b] = [word.slice(0, i), word.slice(i)];
    if (/^[\u0904-\u0939]/.test(b) && KNOWN.has(keyOf(a)) && keyOf(b).length > 2 && SHOP_WORDS.has(keyOf(b))) return `${a} ${b}`;
  }
  return word;
}

/** A stroke that no Hindi word can have: a halant straight after a vowel sign or a full vowel. */
export const tidyVowels = (s: string) => s.replace(/([\u0904-\u0914\u093e-\u094c])\u094d/g, "$1")
  // "कृिष": the ि is drawn before its letter, and was read before it too. It can never follow another vowel sign.
  .replace(/([\u093e\u0940-\u094c])\u093f([\u0915-\u0939](?:\u094d[\u0915-\u0939])*)/g, "$1$2\u093f");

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
export function suggestSpelling(text: string, topic = "", seen: Record<string, string[]> = {}): string[] {
  const parts = split(text);
  // What the picture allowed counts for more than the letters alone.
  const first = parts.map((w) => seen[w] ?? options(w, topic));
  // Now that some words are settled, look at the others beside them.
  const settled = parts.map((w, i) => (first[i].length === 1 ? first[i][0] : w));
  const all = parts.map((w, i) => (first[i].length === 1 || seen[w] ? first[i] : options(w, topic, [keyOf(settled[i - 2] ?? ""), keyOf(settled[i + 2] ?? "")].filter(Boolean))));
  const open = all.findIndex((o) => o.length > 1);
  const write = (pick: number) => parts.map((w, i) => (all[i].length === 1 ? all[i][0] : i === open ? all[i][pick] : w)).join("");
  return (open < 0 ? [write(0)] : all[open].map((_, n) => write(n))).filter((t) => t !== text);
}
