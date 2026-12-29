// The words printed on bills around the world. Each entry turns a foreign bill word into the English
// one that parse.ts already understands, so there is one set of rules for every language.
// Latin words are written without accents, because cheap printers and photos often lose them.

export type Language = {
  name: string;
  model: string; // the reading model, "" when the English one does the job
  currency?: string; // used only when the bill prints no currency, and always marked as a guess
  words: string;
  months?: string; // January to December, "/" between months and "|" between spellings
};

export const LANGUAGES: Record<string, Language> = {
  en: { name: "English", model: "eng", words: "" },
  fr: { name: "French", model: "fra", currency: "EUR", months: "janvier|janv/fevrier|fevr|fev/mars/avril|avr/mai/juin/juillet|juil/aout/septembre|sept/octobre|oct/novembre|nov/decembre|dec", words: `
Grand Total: total ttc|montant ttc|total a payer|net a payer|montant total|montant a payer|a payer|total general|montant du|reste a payer|montant reel
Total: montant|total eur
Subtotal: sous-total|sous total|s/total|total ht|montant ht|total hors taxe
VAT: dont tva|total tva|montant tva|t.v.a|tva
Discount: remise|rabais|reduction|promotion|avantage|ristourne
Cash: especes|espece|recu
Card: carte bancaire|carte bleue|carte credit|num. carte|cb
Change: rendu monnaie|monnaie rendue|a rendre|^rendu|^monnaie
Item count: nombre d'articles|nb articles|nbre articles|nb d'articles|articles vendus
Invoice No: numero de facture|facture n|facture no|n facture|ticket n|n ticket|n de ticket|no facture|numero de ticket
Invoice: facture|ticket de caisse|recu de paiement
Date: date d'emission|date de facture
Due date: date limite de paiement|date d'echeance|echeance|payable avant|a payer avant le
Qty: quantite|qte
Price: prix unitaire|prix unit|prix/u|prix|p.u
Item: designation|articles|article|libelle|produit
Phone: telephone|tel
Cashier: caissier|caissiere|^caisse|vendeur|hotesse
Customer: client|fidelite
Thank: merci|a bientot|au revoir|bonne journee
Delivery: livraison|frais de port
Service charge: service compris
Address: siret|siren|rcs|adresse|rue|boulevard|avenue|cedex
pharmacy: pharmacie
supermarket: supermarche|hypermarche|epicerie|alimentation
restaurant: brasserie|bistrot
bakery: boulangerie|patisserie
Electricity: electricite` },
  de: { name: "German", model: "deu", currency: "EUR", months: "januar|jan|janner/februar|feb/marz|maerz|mrz/april|apr/mai/juni|jun/juli|jul/august|aug/september|sept|sep/oktober|okt/november|nov/dezember|dez", words: `
Grand Total: gesamtbetrag|gesamtsumme|endbetrag|endsumme|rechnungsbetrag|zu zahlen|zahlbetrag|zahlungsbetrag|bruttobetrag|gesamt brutto|zu bezahlen
Total: gesamt|summe|betrag|total eur
Subtotal: zwischensumme|nettobetrag|netto|gesamt netto|summe netto|warenwert
VAT: mehrwertsteuer|umsatzsteuer|mwst-betrag|mwst|ust|steuer
Discount: rabatt|nachlass|ersparnis|skonto|coupon|preisvorteil
Cash: bargeld|barzahlung|gegeben|geg. bar|^bar
Card: kartenzahlung|ec-karte|ec-cash|girocard|kreditkarte|ec-zahlung|^karte|geg. ec-cash|geg. mastercard|geg. visa
Change: ruckgeld bar|ruckgeld|rueckgeld|wechselgeld|zuruck
Item count: anzahl artikel|artikelanzahl|anzahl posten|posten:
Invoice No: rechnungsnummer|rechnungs-nr|rechnung nr|rechnungsnr|belegnummer|beleg-nr|bon-nr|belegnr|beleg nr|bonnr
Invoice: rechnung|quittung|kassenbon|kassenbeleg
Date: rechnungsdatum|belegdatum|datum
Due date: fallig am|zahlbar bis|falligkeitsdatum
Qty: menge|anzahl|stuck|stk
Price: einzelpreis|e-preis|preis
Item: bezeichnung|artikel|beschreibung|leistung
Phone: telefon|tel|fernruf
Cashier: kassierer|kassiererin|kasse|bediener|bedienung|es bediente sie|verkaufer
Customer: kunde|kundennummer|kundenbeleg
time: uhrzeit|uhr
Thank: vielen dank|danke|auf wiedersehen
Delivery: versandkosten|lieferung|versand
Address: ust-id|uid nr|uid|steuernummer|st.-nr|steuer-nr|strasse|str.
pharmacy: apotheke
supermarket: supermarkt|lebensmittel|rewe|edeka|lidl|aldi|penny|kaufland|netto marken
restaurant: gasthaus|gaststatte|gasthof
bakery: backerei|konditorei
Electricity: stromrechnung|strom` },
  es: { name: "Spanish", model: "spa", currency: "EUR", months: "enero|ene/febrero|feb/marzo|mar/abril|abr/mayo|may/junio|jun/julio|jul/agosto|ago/septiembre|setiembre|sept|sep/octubre|oct/noviembre|nov/diciembre|dic", words: `
Grand Total: total a pagar|importe total|total factura|monto total|total general|total compra|total venta|a pagar
Total: importe|monto
Subtotal: sub-total|base imponible|total neto|base imp
VAT: total iva|cuota iva|i.v.a|iva|igv|impuestos|impuesto|cuota
Discount: descuento|rebaja|dto|ahorro
Cash: efectivo|entregado|recibido
Card: tarjeta de credito|tarjeta de debito|tarjeta credito|tarjeta bancaria|tarjeta
Change: ^cambio|su cambio|vuelto|^vuelta
Item count: numero de articulos|total articulos|articulos vendidos|no. articulos
Invoice No: numero de factura|factura no|factura n|n factura|factura simplificada|folio|boleta no|ticket no
Invoice: factura|boleta|recibo
Date: fecha de emision|fecha
Due date: fecha de vencimiento|vencimiento|vence
Qty: cantidad|cant|uds|ud
Price: precio unitario|precio|p. unit|pvp
Item: descripcion|articulo|producto|concepto
Phone: telefono|tel|tfno
Cashier: cajero|cajera|caja|atendido por|le atendio|vendedor
Customer: cliente
time: hora
Thank: gracias|vuelva pronto
Delivery: envio|entrega|gastos de envio
Service charge: propina|servicio
Address: calle|avenida|nif|cif|direccion|cuit|rfc
pharmacy: farmacia
supermarket: supermercado|mercadona|alimentacion|abarrotes
restaurant: restaurante|taberna|cerveceria
bakery: panaderia
Electricity: electricidad` },
  it: { name: "Italian", model: "ita", currency: "EUR", months: "gennaio|gen/febbraio|feb/marzo|mar/aprile|apr/maggio|mag/giugno|giu/luglio|lug/agosto|ago/settembre|set/ottobre|ott/novembre|nov/dicembre|dic", words: `
Grand Total: totale complessivo|totale euro|totale da pagare|importo totale|totale documento|totale fattura|importo pagato|da pagare|importo dovuto
Total: totale|importo
Subtotal: subtotale|sub-totale|imponibile|totale imponibile
VAT: di cui iva|totale iva|i.v.a|iva|imposta
Discount: sconto|sconti|risparmio
Cash: contanti|contante|pagamento contante
Card: pagamento elettronico|carta di credito|carta di debito|bancomat|^carta
Change: ^resto
Item count: numero articoli|n. articoli|totale pezzi|n. pezzi
Invoice No: numero fattura|fattura n|documento n|documento no|scontrino n|doc. n
Invoice: fattura|scontrino|documento commerciale|ricevuta
Date: ^data
Due date: data scadenza|scadenza|entro il
Qty: quantita|qta
Price: prezzo unitario|prezzo
Item: descrizione|articolo|prodotto
Phone: telefono|tel
Cashier: cassiere|cassa|operatore
Customer: cliente
time: ^ora
Thank: grazie|arrivederci
Delivery: spedizione|consegna
Service charge: coperto
Address: ^via|^piazza|^corso|p.iva|p. iva|partita iva
pharmacy: farmacia
supermarket: supermercato|alimentari|esselunga|conad
restaurant: ristorante|trattoria|pizzeria|osteria
bakery: panificio|pasticceria` },
  pt: { name: "Portuguese", model: "por", currency: "EUR", months: "janeiro|jan/fevereiro|fev/marco|mar/abril|abr/maio|mai/junho|jun/julho|jul/agosto|ago/setembro|set/outubro|out/novembro|nov/dezembro|dez", words: `
Grand Total: total a pagar|valor total|valor a pagar|total geral|total liquido|valor pago|total da fatura
Total: montante|^valor
Subtotal: sub-total|valor liquido|incidencia
VAT: total iva|total impostos|iva|icms|tributos|imposto
Discount: desconto|descontos|poupanca
Cash: dinheiro|numerario|entregue|valor recebido
Card: cartao de credito|cartao de debito|cartao credito|cartao debito|^cartao|multibanco
Change: troco
Item count: qtd. total de itens|qtd total de itens|total de artigos|numero de artigos
Invoice No: numero da fatura|fatura n|fatura no|nota fiscal n|fatura simplificada|cupom fiscal n|recibo n
Invoice: fatura|recibo|nota fiscal|cupom fiscal|talao
Date: data de emissao|^data
Due date: data de vencimento|vencimento
Qty: quantidade|qtde|qtd
Price: preco unitario|preco|vl. unit|vl unit
Item: descricao|artigo|produto|designacao
Phone: telefone|tel
Cashier: operador|^caixa|funcionario
Customer: cliente|consumidor|contribuinte
time: hora
Thank: obrigado|obrigada|volte sempre
Delivery: entrega|frete|portes
Service charge: taxa de servico|servico
Address: rua|avenida|nif|cnpj|cpf|endereco
pharmacy: farmacia|drogaria
supermarket: supermercado|pingo doce|continente|mercado
restaurant: restaurante|churrascaria
bakery: padaria|pastelaria` },
  nl: { name: "Dutch", model: "nld", currency: "EUR", months: "januari|jan/februari|feb/maart|mrt/april|apr/mei/juni|jun/juli|jul/augustus|aug/september|sep/oktober|okt/november|nov/december|dec", words: `
Grand Total: totaalbedrag|te betalen|totaal te betalen|eindtotaal|totaal incl. btw|totaal incl btw|betaald
Total: totaal|bedrag
Subtotal: subtotaal|totaal excl. btw|totaal excl btw
VAT: waarvan btw|btw bedrag|btw-bedrag|btw
Discount: korting|uw voordeel|voordeel|^bonus
Cash: contant|contanten|ontvangen
Card: pinnen|pinbetaling|betaalpas|^kaart|^pin
Change: wisselgeld|^terug|^retour
Item count: aantal artikelen
Invoice No: factuurnummer|factuur nr|bonnummer|bonnr|bon nr
Invoice: factuur|kassabon|kwitantie
Date: factuurdatum|datum
Due date: vervaldatum|te betalen voor
Qty: aantal|hoeveelheid
Price: stuksprijs|prijs
Item: omschrijving|artikel|artikelen
Phone: telefoon|tel
Cashier: kassa|kassier|medewerker
Customer: klant|klantticket
time: tijd
Thank: bedankt|tot ziens|dank u wel
Delivery: bezorging|verzendkosten
Address: straat|kvk|btw-nr|btw nr
pharmacy: apotheek
supermarket: supermarkt|albert heijn|jumbo
bakery: bakkerij` },
  pl: { name: "Polish", model: "pol", currency: "PLN", months: "stycznia|styczen|sty/lutego|luty|lut/marca|marzec|mar/kwietnia|kwiecien|kwi/maja|maj/czerwca|czerwiec|cze/lipca|lipiec|lip/sierpnia|sierpien|sie/wrzesnia|wrzesien|wrz/pazdziernika|pazdziernik|paz/listopada|listopad|lis/grudnia|grudzien|gru", words: `
Grand Total: suma pln|do zaplaty|razem do zaplaty|kwota do zaplaty|wartosc brutto|zaplacono
Total: razem|suma|kwota
Subtotal: suma czesciowa|podsuma|wartosc netto|razem netto|sprzedaz opodatkowana|sprzed. opod
VAT: suma ptu|kwota ptu|kwota vat|ptu|podatek
Discount: rabat|opust|znizka
Cash: gotowka
Card: karta platnicza|karta kredytowa|karta
Change: reszta
Invoice No: numer faktury|faktura nr|paragon nr|nr paragonu|faktura vat nr
Invoice: faktura|paragon fiskalny|paragon|rachunek
Date: data wystawienia|data sprzedazy|^data
Due date: termin platnosci
Qty: ilosc
Price: cena jednostkowa|cena
Item: nazwa towaru|nazwa|opis|towar
Phone: telefon|tel
Cashier: kasjer|^kasa
Customer: klient|nabywca
Thank: dziekujemy|zapraszamy ponownie|zapraszamy
Delivery: dostawa|wysylka
Address: ul.|nip|regon
pharmacy: apteka
supermarket: biedronka|sklep spozywczy|zabka
restaurant: restauracja
bakery: piekarnia` },
  tr: { name: "Turkish", model: "tur", currency: "TRY", months: "ocak/subat/mart/nisan/mayis/haziran/temmuz/agustos/eylul/ekim/kasim/aralik", words: `
Grand Total: genel toplam|odenecek tutar|toplam tutar|odenecek
Total: toplam|tutar|yekun
Subtotal: ara toplam|aratoplam|matrah
VAT: toplam kdv|topkdv|kdv tutari|kdv
Discount: indirim|iskonto
Cash: nakit|alinan
Card: kredi karti|banka karti|kart
Change: para ustu
Invoice No: fatura no|fis no|belge no
Invoice: fatura|makbuz|fis
Date: tarih
Due date: son odeme tarihi|vade tarihi
Qty: miktar|adet
Price: birim fiyat|fiyat
Item: aciklama|urun|malzeme
Phone: telefon|tel
Cashier: kasiyer|kasa
Customer: musteri
time: saat
Thank: tesekkur ederiz|tesekkurler|yine bekleriz
Delivery: kargo|teslimat
Address: mah.|cad.|sok.|vergi dairesi|vkn|v.d
pharmacy: eczane
supermarket: supermarket|migros|market
restaurant: restoran|lokanta
bakery: firin` },
  ms: { name: "Malay or Indonesian", model: "", months: "januari|jan/februari|feb/maret|mac|mar/april|apr/mei/juni|jun/juli|julai|jul/agustus|ogos|agt|ags/september|sep/oktober|okt/november|nov/desember|disember|des|dis", words: `
Grand Total: jumlah keseluruhan|jumlah besar|total bayar|total belanja|total pembayaran|jumlah bayar|total harga
Total: jumlah
Subtotal: jumlah kecil|sub jumlah
VAT: ppn|pajak|pb1|cukai|pajak restoran
Discount: diskon|potongan|diskaun|hemat
Cash: tunai|dibayar|bayar
Card: kartu kredit|kartu debit|kad kredit|kad debit|kartu
Change: kembalian|kembali|baki
Item count: total item|jumlah item
Invoice No: no. struk|no struk|no. nota|no nota|no. faktur|no. resit
Invoice: faktur|struk|kuitansi|resit
Date: tanggal|tarikh|tgl
Due date: jatuh tempo
Qty: kuantiti|jml
Price: harga satuan|harga
Item: keterangan|nama barang|barang|butiran
Phone: telepon|telp|telefon
Cashier: kasir|juruwang
Customer: pelanggan
Thank: terima kasih|sila datang lagi
Delivery: ongkir|pengiriman|penghantaran
Address: jl.|npwp|jalan
pharmacy: apotek|farmasi
supermarket: indomaret|alfamart|swalayan
restaurant: rumah makan|warung|restoran` },
  vi: { name: "Vietnamese", model: "vie", currency: "VND", words: `
Grand Total: tong thanh toan|tong tien thanh toan|tong so tien|khach phai tra|thanh toan|tong cong tien thanh toan
Total: tong cong|tong tien|thanh tien
Subtotal: tam tinh|cong tien hang
VAT: thue gtgt|thue vat|tien thue|thue
Discount: giam gia|chiet khau|khuyen mai
Cash: tien mat|tien khach dua|khach dua
Card: the tin dung
Change: tien thoi lai|tien thoi|tra lai|tien thua
Invoice No: so hoa don|so hd|ma hoa don
Invoice: hoa don ban hang|hoa don thanh toan|hoa don|phieu tinh tien
Date: ngay
Qty: so luong|sl
Price: don gia
Item: ten hang|mat hang|san pham
Phone: dien thoai|sdt|dt
Cashier: thu ngan|nhan vien
Customer: khach hang
time: gio vao|gio ra|gio
Thank: cam on|hen gap lai
Address: dia chi
pharmacy: nha thuoc
supermarket: sieu thi
restaurant: nha hang|quan an` },
  sv: { name: "Swedish", model: "", currency: "SEK", months: "januari|jan/februari|feb/mars|mar/april|apr/maj/juni|jun/juli|jul/augusti|aug/september|sep/oktober|okt/november|nov/december|dec", words: `
Grand Total: att betala|totalt att betala|summa att betala|totalbelopp
Total: totalt|summa|belopp
Subtotal: delsumma
VAT: varav moms|moms
Discount: rabatt
Cash: kontant|kontanter|mottaget
Card: kontokort|bankkort|kort
Change: vaxel|tillbaka
Invoice No: fakturanummer|kvitto nr|kvittonr|kvittonummer
Invoice: faktura|kvitto
Date: fakturadatum|datum
Due date: forfallodatum|forfallodag
Qty: antal
Price: a-pris|pris
Item: beskrivning|artikel|vara
Phone: telefon|tel
Cashier: kassor|kassa
Thank: tack for besoket|valkommen ater|tack
Address: org.nr|org nr|orgnr
pharmacy: apotek
restaurant: restaurang` },
  da: { name: "Danish or Norwegian", model: "", months: "januar|jan/februar|feb/marts|mars|mar/april|apr/maj|mai/juni|jun/juli|jul/august|aug/september|sep/oktober|okt/november|nov/december|desember|dec|des", words: `
Grand Total: at betale|a betale|i alt|total dkk|total nok|sum nok
Total: totalt|belob|belop|sum
Subtotal: delsum
VAT: heraf moms|herav mva|momsbelob|moms|mva
Discount: rabat|rabatt
Cash: kontant|kontanter
Card: dankort|bankkort|kort|bankaxept
Change: byttepenge|tilbage|veksel|tilbake
Invoice No: fakturanummer|bonnr|bon nr|kvittering nr
Invoice: faktura|kvittering|salgskvittering
Date: fakturadato|dato
Due date: forfaldsdato|forfallsdato
Qty: antal|antall
Price: pris
Item: beskrivelse|varenavn|vare
Phone: telefon|tlf
Cashier: ekspedient|kasse
Thank: tak for besoget|takk for besoket|velkommen igen
Address: cvr|org.nr
pharmacy: apotek` },
  cs: { name: "Czech or Slovak", model: "", currency: "CZK", months: "ledna|leden|januar/unora|unor|februar/brezna|brezen|marec/dubna|duben|april/kvetna|kveten|maj/cervna|cerven|jun/cervence|cervenec|jul/srpna|srpen|august/zari|september/rijna|rijen|oktober/listopadu|listopad|november/prosince|prosinec|december", words: `
Grand Total: celkem k uhrade|k uhrade|celkem k platbe|celkova castka|celkom na uhradu
Total: celkem|celkom|spolu|soucet|castka|suma
Subtotal: mezisoucet|medzisucet|zaklad dane
VAT: dph|dan z pridane hodnoty
Discount: sleva|zlava
Cash: hotovost|hotove|prijato
Card: platebni karta|platobna karta|kartou|karta
Change: vraceno|vratit|vydavok
Invoice No: cislo faktury|faktura c|uctenka c|cislo uctenky|cislo dokladu
Invoice: faktura|uctenka|doklad
Date: datum vystaveni|datum
Due date: datum splatnosti|splatnost
Qty: mnozstvi|mnozstvo|pocet
Price: cena
Item: popis|nazev|zbozi|polozka
Phone: telefon|tel
Cashier: pokladni|pokladna|pokladna c
Thank: dekujeme|dakujeme
Address: dic|ico
pharmacy: lekarna|lekaren
supermarket: potraviny` },
  hu: { name: "Hungarian", model: "", currency: "HUF", months: "januar/februar/marcius/aprilis/majus/junius/julius/augusztus/szeptember/oktober/november/december", words: `
Grand Total: fizetendo|vegosszeg|osszesen fizetendo|brutto osszeg
Total: osszesen|osszeg
Subtotal: reszosszeg|reszosszesen|netto osszeg
VAT: afa
Discount: kedvezmeny
Cash: keszpenz
Card: bankkartya
Change: visszajaro
Invoice No: szamlaszam|nyugtaszam
Invoice: szamla|nyugta
Date: datum|kelt
Due date: fizetesi hatarido
Qty: mennyiseg
Price: egysegar
Item: megnevezes|termek
Phone: telefon
Cashier: penztaros|penztar
Thank: koszonjuk
Address: adoszam
pharmacy: gyogyszertar|patika
restaurant: etterem` },
  ro: { name: "Romanian", model: "", currency: "RON", months: "ianuarie|ian/februarie|feb/martie|mar/aprilie|apr/mai/iunie|iun/iulie|iul/august|aug/septembrie|sept/octombrie|oct/noiembrie|noi/decembrie|dec", words: `
Grand Total: total de plata|total lei|de plata|suma totala
Total: valoare|suma
VAT: total tva|tva
Discount: reducere
Cash: numerar
Card: card bancar
Change: ^rest
Invoice No: factura nr|bon fiscal nr|nr. bon|nr bon
Invoice: factura|bon fiscal|chitanta
Date: ^data
Due date: data scadenta|scadenta
Qty: cantitate|cant|buc
Price: pret unitar|pret
Item: denumire|descriere|produs|produse
Phone: telefon
Cashier: casier|^casa
Thank: va multumim|multumim
Address: str.|cif|cod fiscal
pharmacy: farmacie` },
  ru: { name: "Russian or Ukrainian", model: "rus", currency: "RUB", months: "января|январь|янв|січня/февраля|февраль|фев|лютого/марта|март|мар|березня/апреля|апрель|апр|квітня/мая|май|травня/июня|июнь|июн|червня/июля|июль|июл|липня/августа|август|авг|серпня/сентября|сентябрь|сен|вересня/октября|октябрь|окт|жовтня/ноября|ноябрь|ноя|листопада/декабря|декабрь|дек|грудня", words: `
Grand Total: итого к оплате|всего к оплате|к оплате|итог|до сплати|сума до сплати|разом до сплати
Total: итого|всего|сумма|разом|всього|сума
Subtotal: подытог|промежуточный итог|без ндс
VAT: в т.ч. ндс|в том числе ндс|сумма ндс|ндс|пдв
Discount: скидка|знижка
Cash: наличными|наличные|получено|готівка
Card: безналичными|банковская карта|картой|карта|карткою
Change: сдача|решта
Invoice No: номер чека|чек №|чек|счет №|счет-фактура №
Invoice: кассовый чек|товарный чек|счет|квитанция
Date: дата
Due date: срок оплаты|оплатить до
Qty: количество|кол-во|кількість
Price: цена|ціна
Item: наименование|товар|найменування
Phone: телефон|тел
Cashier: кассир|касса|касир
Customer: покупатель|клиент
time: время
Thank: спасибо за покупку|спасибо|дякуємо
Delivery: доставка
Address: адрес|инн|кпп|огрн|ул.
pharmacy: аптека
supermarket: супермаркет|продукты
restaurant: ресторан|кафе` },
  el: { name: "Greek", model: "ell", currency: "EUR", months: "ιανουαριου|ιαν/φεβρουαριου|φεβ/μαρτιου|μαρ/απριλιου|απρ/μαιου|μαι/ιουνιου|ιουν/ιουλιου|ιουλ/αυγουστου|αυγ/σεπτεμβριου|σεπ/οκτωβριου|οκτ/νοεμβριου|νοε/δεκεμβριου|δεκ", words: `
Grand Total: γενικο συνολο|πληρωτεο ποσο|πληρωτεο|τελικο συνολο
Total: συνολο|ποσο
Subtotal: μερικο συνολο|υποσυνολο|καθαρη αξια
VAT: φ.π.α|φπα
Discount: εκπτωση
Cash: μετρητα
Card: καρτα
Change: ρεστα
Invoice: αποδειξη|τιμολογιο
Date: ημερομηνια
Qty: ποσοτητα|ποσ
Price: τιμη
Item: περιγραφη|ειδος
Phone: τηλ
Cashier: ταμειο|ταμιας
Thank: ευχαριστουμε
Address: αφμ|δου` },
  ar: { name: "Arabic", model: "ara", months: "يناير|كانون الثاني/فبراير|شباط/مارس|آذار/أبريل|ابريل|نيسان/مايو|أيار/يونيو|حزيران/يوليو|تموز/أغسطس|اغسطس|آب/سبتمبر|أيلول/أكتوبر|اكتوبر|تشرين الأول/نوفمبر|تشرين الثاني/ديسمبر|كانون الأول", words: `
Grand Total: الإجمالي شامل الضريبة|الاجمالي شامل الضريبة|المبلغ الإجمالي|المبلغ الاجمالي|الإجمالي النهائي|المبلغ المستحق|المجموع الكلي|الصافي
Total: الإجمالي|الاجمالي|إجمالي|اجمالي|المجموع|مجموع|المبلغ
Subtotal: المجموع الفرعي|الإجمالي قبل الضريبة|الاجمالي قبل الضريبة|الإجمالي الفرعي|المجموع قبل الضريبة
VAT: ضريبة القيمة المضافة|قيمة الضريبة|الضريبة|ضريبة
Discount: الخصم|خصم
Cash: نقدا|نقدًا|نقدي|كاش|المدفوع
Card: بطاقة ائتمان|بطاقة|مدى|شبكة
Change: الباقي|المتبقي|باقي
Invoice No: رقم الفاتورة|رقم الإيصال|فاتورة رقم
Invoice: فاتورة ضريبية مبسطة|فاتورة ضريبية|فاتورة|إيصال
Date: تاريخ الفاتورة|التاريخ|تاريخ
Due date: تاريخ الاستحقاق
Qty: الكمية|كمية
Price: سعر الوحدة|السعر|سعر
Item: الوصف|الصنف|المنتج|البيان|اسم الصنف
Phone: هاتف|الهاتف|جوال|تلفون
Cashier: الكاشير|كاشير|البائع
Customer: العميل|الزبون
time: الوقت
Thank: شكرا لزيارتكم|شكرا|شكراً
Delivery: توصيل|التوصيل
Address: العنوان|الرقم الضريبي|شارع
pharmacy: صيدلية
supermarket: سوبرماركت|بقالة|هايبر ماركت
restaurant: مطعم|مقهى` },
  hi: { name: "Hindi or Marathi", model: "hin", currency: "INR", months: "जनवरी|जानेवारी/फरवरी|फ़रवरी|फेब्रुवारी/मार्च/अप्रैल|एप्रिल/मई|मे/जून/जुलाई|जुलै/अगस्त|ऑगस्ट/सितंबर|सितम्बर|सप्टेंबर/अक्टूबर|अक्तूबर|ऑक्टोबर/नवंबर|नवम्बर|नोव्हेंबर/दिसंबर|दिसम्बर|डिसेंबर", words: `
Grand Total: कुल राशि|कुल योग|कुल देय|देय राशि|कुल भुगतान|महायोग|एकूण रक्कम|एकूण देय
Total: कुल|योग|टोटल|राशि|एकूण|रक्कम
Subtotal: उप योग|उप-योग|उपयोग|उपकुल
CGST: सीजीएसटी
SGST: एसजीएसटी
GST: जीएसटी|कर
Discount: छूट|डिस्काउंट|सूट
Cash: नकद|नगद|रोख|कैश
Card: कार्ड
UPI: यूपीआई
Change: वापसी|बाकी|परत
Invoice No: क्रमांक|रसीद नंबर|रसीद क्रमांक|बिल नंबर|बिल नं|बिल संख्या|बिल क्रमांक|रसीद संख्या|बिल क्र
Invoice: बिल|रसीद|चालान|पावती
Date: दिनांक|तारीख|तिथि
Due date: अंतिम तिथि|देय तिथि|देय दिनांक
Qty: मात्रा|नग|प्रमाण
Price: दर|मूल्य|भाव|किंमत
Item: विवरण|सामान|वस्तु|तपशील
Phone: फोन|फ़ोन|मोबाइल|मो.|मोबाईल|दूरभाष
Customer: ग्राहक
Thank: धन्यवाद|फिर पधारें|पुन्हा या
Address: पता|मार्ग|रोड
pharmacy: मेडिकल|फार्मेसी|औषधि
supermarket: किराना|किराणा|जनरल स्टोर
restaurant: भोजनालय|रेस्टोरेंट|ढाबा|उपहार गृह
Electricity: बिजली बिल|विद्युत|वीज बिल` },
  bn: { name: "Bengali", model: "ben", months: "জানুয়ারি/ফেব্রুয়ারি/মার্চ/এপ্রিল/মে/জুন/জুলাই/আগস্ট/সেপ্টেম্বর/অক্টোবর/নভেম্বর/ডিসেম্বর", words: `
Grand Total: সর্বমোট|মোট টাকা|মোট প্রদেয়
Total: মোট
Subtotal: উপমোট
VAT: ভ্যাট|কর
Discount: ছাড়|ডিসকাউন্ট
Cash: নগদ
Card: কার্ড
Change: ফেরত
Invoice No: বিল নং|রসিদ নং|চালান নং
Invoice: বিল|রসিদ|ক্যাশ মেমো
Date: তারিখ
Qty: পরিমাণ
Price: দর|মূল্য|দাম
Item: বিবরণ|পণ্য
Phone: ফোন|মোবাইল
Thank: ধন্যবাদ
Address: ঠিকানা` },
  ta: { name: "Tamil", model: "tam", months: "ஜனவரி/பிப்ரவரி/மார்ச்/ஏப்ரல்/மே/ஜூன்/ஜூலை/ஆகஸ்ட்/செப்டம்பர்/அக்டோபர்/நவம்பர்/டிசம்பர்", words: `
Grand Total: மொத்த தொகை|மொத்தத் தொகை
Total: மொத்தம்|தொகை
Subtotal: துணை மொத்தம்|கூட்டுத்தொகை
GST: ஜிஎஸ்டி|வரி
Discount: தள்ளுபடி
Cash: ரொக்கம்|பணம்
Change: மீதி
Invoice No: பில் எண்|ரசீது எண்
Invoice: பில்|ரசீது
Date: தேதி|நாள்
Qty: அளவு|எண்ணிக்கை
Price: விலை
Item: விவரம்|பொருள்
Phone: தொலைபேசி|கைபேசி
Thank: நன்றி
Address: முகவரி` },
  te: { name: "Telugu", model: "tel", currency: "INR", months: "జనవరి/ఫిబ్రవరి/మార్చి/ఏప్రిల్/మే/జూన్/జూలై/ఆగస్టు/సెప్టెంబర్/అక్టోబర్/నవంబర్/డిసెంబర్", words: `
Grand Total: మొత్తం ధర|మొత్తం సొమ్ము
Total: మొత్తం
Subtotal: ఉప మొత్తం
GST: జిఎస్టి|పన్ను
Discount: తగ్గింపు|డిస్కౌంట్
Cash: నగదు
Invoice No: బిల్లు నెం|బిల్ నం|రసీదు నెం
Invoice: బిల్లు|రసీదు
Date: తేదీ|తేది
Qty: పరిమాణం
Price: ధర
Item: వివరాలు|వివరణ|వస్తువు
Phone: ఫోన్
Thank: ధన్యవాదాలు
Address: చిరునామా` },
  kn: { name: "Kannada", model: "kan", currency: "INR", words: `
Grand Total: ಒಟ್ಟು ಮೊತ್ತ
Total: ಒಟ್ಟು|ಮೊತ್ತ
Subtotal: ಉಪ ಮೊತ್ತ
GST: ಜಿಎಸ್ಟಿ|ತೆರಿಗೆ
Discount: ರಿಯಾಯಿತಿ
Cash: ನಗದು
Invoice No: ಬಿಲ್ ಸಂಖ್ಯೆ|ರಸೀದಿ ಸಂಖ್ಯೆ
Invoice: ಬಿಲ್|ರಸೀದಿ
Date: ದಿನಾಂಕ
Qty: ಪ್ರಮಾಣ
Price: ಬೆಲೆ|ದರ
Item: ವಿವರ|ವಸ್ತು
Phone: ದೂರವಾಣಿ
Thank: ಧನ್ಯವಾದಗಳು
Address: ವಿಳಾಸ` },
  ml: { name: "Malayalam", model: "mal", currency: "INR", words: `
Grand Total: ആകെ തുക|മൊത്തം തുക
Total: ആകെ|മൊത്തം|തുക
GST: നികുതി
Discount: കിഴിവ്
Cash: പണം
Invoice No: ബിൽ നമ്പർ
Invoice: ബിൽ|രസീത്
Date: തീയതി|തിയ്യതി
Qty: അളവ്|എണ്ണം
Price: വില
Item: വിവരണം|ഇനം
Phone: ഫോൺ
Thank: നന്ദി
Address: വിലാസം` },
  gu: { name: "Gujarati", model: "guj", currency: "INR", words: `
Grand Total: કુલ રકમ
Total: કુલ|રકમ|ટોટલ
GST: જીએસટી|કર
Discount: છૂટ|વળતર
Cash: રોકડ
Invoice No: બિલ નંબર|બિલ નં
Invoice: બિલ|રસીદ
Date: તારીખ
Qty: જથ્થો|નંગ
Price: ભાવ|કિંમત|દર
Item: વિગત|વસ્તુ
Phone: ફોન|મોબાઇલ
Thank: આભાર|ધન્યવાદ
Address: સરનામું` },
  pa: { name: "Punjabi", model: "pan", currency: "INR", words: `
Grand Total: ਕੁੱਲ ਰਕਮ
Total: ਕੁੱਲ|ਰਕਮ
GST: ਜੀਐਸਟੀ|ਟੈਕਸ
Discount: ਛੋਟ
Cash: ਨਕਦ
Invoice No: ਬਿੱਲ ਨੰਬਰ|ਬਿੱਲ ਨੰ
Invoice: ਬਿੱਲ|ਰਸੀਦ
Date: ਮਿਤੀ|ਤਾਰੀਖ
Qty: ਮਾਤਰਾ
Price: ਕੀਮਤ|ਦਰ|ਭਾਅ
Item: ਵੇਰਵਾ|ਵਸਤੂ
Phone: ਫੋਨ|ਮੋਬਾਈਲ
Thank: ਧੰਨਵਾਦ
Address: ਪਤਾ` },
  ja: { name: "Japanese", model: "jpn", currency: "JPY", words: `
Grand Total: 合計金額|お買上合計|お買上げ合計|総合計|税込合計|お会計|ご請求金額|請求金額|お支払金額|お支払い金額|領収金額
Total: 合計|合 計|金額
Subtotal: 小計|小 計|税抜合計|本体合計
Item count: 合計点数|お買上点数|お買上げ点数|買上点数
VAT including: 内消費税等|内消費税|内税額|内税|うち消費税|(内税
VAT: 消費税等|消費税額|消費税|外税額|外税
Item count: 対象額|対象
Discount: 値引|割引|クーポン
Cash: お預り金|お預かり|お預り|預り|現金|現計
Card: クレジット|カード|電子マネー
Change: お釣り|お釣|おつり|釣銭
Invoice No: レシート番号|伝票番号|レシートNo|領収書番号
Invoice: 領収書|領収証|レシート|請求書
Date: 日付|発行日|取引日
Due date: 支払期限|お支払期限
Qty: 数量|個数
Price: 単価|価格
Item: 品名|商品名|内容|品目
Phone: 電話|TEL
Cashier: 担当|レジ|責任者
Customer: 会員|お客様
Thank: ありがとうございました|ありがとうございます|またのご来店
Delivery: 送料|配送料
Address: 住所|登録番号|〒
pharmacy: 薬局
supermarket: スーパー
restaurant: レストラン|食堂|居酒屋` },
  zh: { name: "Chinese (Simplified)", model: "chi_sim", currency: "CNY", words: `
Grand Total: 应付金额|應付金額|实付金额|實付金額|应收金额|合计金额|合計金額|总金额|總金額|价税合计|應付總額|应付|实付|實付|应收|實收金額|支付金额
Total: 合计|合計|总计|總計|总额|總額|金额|金額
Subtotal: 小计|小計
Item count: 总数量|總數量|总件数|件数
VAT: 增值税|税额|稅額|营业税|營業稅|税金
Discount: 优惠|優惠|折扣|折讓|减免
Cash: 实收|實收|现金|現金|收款
Card: 银行卡|信用卡|刷卡|支付宝|微信支付|微信
Change: 找零|找回|找續
Invoice No: 发票号码|發票號碼|单号|單號|小票号|订单号|流水号|票号
Invoice: 发票|發票|收据|收據|购物小票|收银小票|账单|帳單
Date: 日期|开票日期|開票日期|交易时间|下单时间
Due date: 到期日|付款期限
Qty: 数量|數量
Price: 单价|單價|价格
Item: 商品名称|品名|商品|名称|項目|项目
Phone: 电话|電話
Cashier: 收银员|收銀員|收银|服务员
Customer: 会员|會員|顾客
time: 时间|時間
Thank: 谢谢惠顾|謝謝惠顧|欢迎再次光临|谢谢|謝謝|多謝
Delivery: 配送费|运费|運費
Service charge: 服务费|服務費
Address: 地址|税号
pharmacy: 药店|药房|藥房
supermarket: 超市|便利店
restaurant: 餐厅|餐廳|饭店|酒楼` },
  ko: { name: "Korean", model: "kor", currency: "KRW", words: `
Grand Total: 합계금액|총합계|결제금액|총 결제금액|받을금액|청구금액|판매합계|총금액|총액
Total: 합계|합 계|금액
Subtotal: 소계|과세물품가액|공급가액|과세금액
VAT: 부가가치세|부가세|부 가 세|세액
Discount: 할인|쿠폰
Cash: 받은금액|현금
Card: 신용카드|카드결제|체크카드|카드
Change: 거스름돈|거스름
Invoice No: 영수증번호|영수증 번호|승인번호|주문번호
Invoice: 영수증|계산서|세금계산서
Date: 일자|거래일시|판매일|날짜|일시
Due date: 납부기한
Qty: 수량
Price: 단가
Item: 상품명|품명|메뉴|품목
Phone: 전화번호|전화
Cashier: 계산원|담당자|캐셔
Customer: 고객|회원
Thank: 감사합니다|안녕히
Delivery: 배달비|배송비
Address: 주소|사업자번호|사업자등록번호|사업자
pharmacy: 약국
supermarket: 마트|편의점|슈퍼
restaurant: 식당|음식점` },
  th: { name: "Thai", model: "tha", currency: "THB", months: "มกราคม|ม.ค./กุมภาพันธ์|ก.พ./มีนาคม|มี.ค./เมษายน|เม.ย./พฤษภาคม|พ.ค./มิถุนายน|มิ.ย./กรกฎาคม|ก.ค./สิงหาคม|ส.ค./กันยายน|ก.ย./ตุลาคม|ต.ค./พฤศจิกายน|พ.ย./ธันวาคม|ธ.ค.", words: `
Grand Total: ยอดรวมสุทธิ|รวมทั้งสิ้น|ยอดสุทธิ|จำนวนเงินรวมทั้งสิ้น|รวมสุทธิ|ยอดชำระ
Total: ยอดรวม|รวมเงิน|รวม|จำนวนเงิน
Subtotal: รวมเป็นเงิน|มูลค่าสินค้า|ยอดรวมก่อนภาษี
VAT: ภาษีมูลค่าเพิ่ม|ภาษี
Discount: ส่วนลด
Cash: เงินสด|รับเงิน
Card: บัตรเครดิต|บัตร
Change: เงินทอน|ทอนเงิน|ทอน
Invoice No: เลขที่ใบเสร็จ|เลขที่
Invoice: ใบเสร็จรับเงิน|ใบกำกับภาษี|ใบเสร็จ
Date: วันที่
Qty: จำนวน
Price: ราคาต่อหน่วย|ราคา
Item: รายการ|สินค้า
Phone: โทรศัพท์|โทร
Cashier: พนักงาน
Thank: ขอบคุณ
Address: ที่อยู่|เลขประจำตัวผู้เสียภาษี
pharmacy: ร้านขายยา
restaurant: ร้านอาหาร` },
  he: { name: "Hebrew", model: "heb", currency: "ILS", months: "ינואר/פברואר/מרץ/אפריל/מאי/יוני/יולי/אוגוסט/ספטמבר/אוקטובר/נובמבר/דצמבר", words: `
Grand Total: סה"כ לתשלום|לתשלום|סך הכל לתשלום
Total: סה"כ|סהכ|סך הכל|סכום
Subtotal: סכום ביניים|סה"כ לפני מע"מ
VAT: מע"מ|מעמ
Discount: הנחה
Cash: מזומן
Card: כרטיס אשראי|אשראי
Change: עודף
Invoice No: מספר חשבונית|חשבונית מס'
Invoice: חשבונית מס|חשבונית|קבלה
Date: תאריך
Qty: כמות
Price: מחיר
Item: תיאור|פריט
Phone: טלפון
Thank: תודה
Address: כתובת|ח.פ` },
};

LANGUAGES.zt = { ...LANGUAGES.zh, name: "Chinese (Traditional)", model: "chi_tra", currency: undefined };

// Everyday goods, only used to choose a category. The bill keeps its own words.
const GOODS = `
milk: lait|milch|leche|latte intero|leite|melk|mleko|sut|susu|mjolk|молоко|حليب|दूध|দুধ|பால்|牛乳|牛奶|우유|นม
bread: pain|baguette|brot|brotchen|pan de molde|pane|pao|brood|chleb|ekmek|roti tawar|хлеб|خبز|ब्रेड|パン|面包|빵|ขนมปัง
cheese: fromage|kase|queso|formaggio|queijo|kaas|ser zolty|peynir|keju|сыр|جبن|पनीर|チーズ|치즈
butter: beurre|mantequilla|burro|manteiga|boter|maslo|tereyag|масло|زبدة|मक्खन|バター|버터
yogurt: yaourt|joghurt|yogur|iogurte|jogurt|yoghurt|йогурт|दही
egg: oeufs|oeuf|eier|huevos|uova|ovos|eieren|jajka|yumurta|telur|яйца|بيض|अंडे|卵|鸡蛋|계란
rice: riz|reis|arroz|riso|rijst|ryz|pirinc|beras|рис|أرز|चावल|চাল|அரிசி|米
sugar: sucre|zucker|azucar|zucchero|acucar|suiker|cukier|seker|gula|сахар|سكر|चीनी|चिनी|চিনি|சர்க்கரை|白糖|설탕
flour: farine|mehl|harina|farina|farinha|bloem|un|maka|мука|आटा|小麦粉|面粉|밀가루
oil: huile|sonnenblumenol|aceite|olio|azeite|olej|yag|minyak|तेल|তেল|எண்ணெய்|食用油|식용유
fruit: pommes|pomme|apfel|bananen|banane|bananes|manzanas|platano|mele|macas|banan|fruta|obst|gemuse|legumes|tomaten|tomates|pomodori|kartoffeln|patatas|фрукты|яблоки|سبزی|फल|सब्जी|आलू|टमाटर|प्याज|りんご|バナナ|苹果|香蕉|사과|바나나
coffee: cafe creme|kaffee|cafe con leche|caffe|koffie|kawa|kahve|kopi|кофе|قهوة|कॉफी|コーヒー|咖啡|커피|กาแฟ|아메리카노
tea: the vert|tee|te verde|thee|herbata|cay|teh|чай|شاي|चाय|お茶|緑茶|茶|차
juice: jus|saft|zumo|succo|suco|sumo|sok|meyve suyu|сок|عصير|जूस|ジュース|果汁|주스
beer: biere|bier|cerveza|birra|cerveja|piwo|bira|пиво|ビール|啤酒|맥주
mineral water: eau minerale|eau|mineralwasser|wasser|agua mineral|agua|acqua|woda|su|air mineral|вода|ماء|مياه|पानी|水|생수
chocolate: chocolat|schokolade|cioccolato|czekolada|cikolata|cokelat|шоколад|チョコ|巧克力|초콜릿
biscuit: biscuits|kekse|galletas|biscotti|bolachas|ciastka|biskuvi|печенье|बिस्कुट|クッキー|饼干|과자
soap: savon|seife|jabon|sapone|sabonete|zeep|mydlo|sabun|мыло|صابون|साबुन|石鹸|肥皂|비누
shampoo: shampooing|champu|szampon|sampuan|sampo|шампунь|شامبو|शैम्पू|シャンプー|洗发水|샴푸
deodorant: desodorisant|deodorante|desodorante|дезодорант
cosmetic: cosmetiques|kosmetik|cosmetici|косметика|化粧品
incense: encens|incienso|incenso|अगरबत्ती
candle: bougie|bougies|kerze|vela|candela|свеча|キャンドル
medicine: medicament|medikament|medicamento|medicinale|лекарство|दवा|दवाई|薬|药
shirt: chemise|hemd|camisa|camicia|koszula|gomlek|kemeja|рубашка|قميص|कमीज|シャツ|衬衫|셔츠
trouser: pantalon|hose|pantalones|pantaloni|calcas|broek|spodnie|celana|брюки|パンツ|裤子|바지
shoe: chaussures|schuhe|zapatos|scarpe|sapatos|schoenen|buty|ayakkabi|sepatu|обувь|حذاء|जूते|靴|鞋|신발
petrol: essence|benzin|gasolina|benzina|super e10|super e5|benzine|benzyna|bensin|бензин|بنزين|पेट्रोल|ガソリン|レギュラー|汽油|휘발유
diesel: gazole|gasolio|gasoleo|дизель|डीज़ल|軽油|柴油|경유
refrigerator: refrigerateur|kuhlschrank|frigorifico|nevera|frigorifero|geladeira|koelkast|lodowka|buzdolabi|kulkas|холодильник|ثلاجة|फ्रिज|冷蔵庫|冰箱|냉장고
washing machine: lave-linge|waschmaschine|lavadora|lavatrice|wasmachine|pralka|camasir makinesi|mesin cuci|стиральная машина|غسالة|洗濯機|洗衣机|세탁기
television: televiseur|fernseher|televisor|televisore|телевизор|تلفزيون|テレビ|电视|텔레비전
laptop: ordinateur portable|portatil|computer portatile|ноутбук|ノートパソコン|笔记本电脑|노트북`;

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const NO_SPACES = /[\u0e00-\u0eff\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/; // scripts that do not put spaces between words

const SAME: Record<string, string> = { "ł": "l", "Ł": "L", "ø": "o", "Ø": "O", "đ": "d", "Đ": "D", "ı": "i", "İ": "I", "ß": "s", "æ": "a", "œ": "o", "ð": "d", "’": "'", "ς": "σ" };
/** Drop accents, one letter for one letter, so positions still match the original. Only Latin and Greek letters change. */
export const plain = (s: string) => s.replace(/[\u00c0-\u024f\u0370-\u03ff\u1e00-\u1fff’]/g, (c) => SAME[c] ?? (c.normalize("NFD")[0] || c));

/** Hindi, Arabic, Thai and other digits, and wide Japanese letters, to the ones we calculate with. */
export function plainDigits(s: string): string {
  const zeros = [0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xe50];
  return s
    .replace(/[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef\u0a66-\u0a6f\u0ae6-\u0aef\u0b66-\u0b6f\u0be6-\u0bef\u0c66-\u0c6f\u0ce6-\u0cef\u0d66-\u0d6f\u0e50-\u0e59]/g, (c) => {
      const code = c.charCodeAt(0);
      return String(code - zeros.filter((z) => z <= code).at(-1)!);
    })
    .replace(/[\uff01-\uff5e]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/\u066b/g, ".").replace(/[\u066c\u200e\u200f\u061c]/g, "").replace(/[\u00a0\u202f\u3000]/g, " ").replace(/\uffe5/g, "¥").replace(/(?<=^|\s)\\?[Y\\](?=\d{1,3}(?:,\d{3})*\s*\)?$)/gm, "¥");
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
type Dictionary = { re: RegExp; to: Map<string, string> };

/** One pattern for many words. Longest first, so "total a payer" wins over "total". */
function dictionary(lines: string): Dictionary {
  const to = new Map<string, string>();
  const starts = new Set<string>();
  for (const line of lines.trim().split("\n")) {
    const at = line.indexOf(": ");
    for (const word of line.slice(at + 2).split("|")) {
      const w = plain(word.replace("^", "")).toLowerCase();
      if (!w || to.has(w)) continue;
      to.set(w, line.slice(0, at));
      if (word.startsWith("^")) starts.add(w);
    }
  }
  const edge = "[\\p{L}\\p{M}]";
  const any = (list: string[]) => list.sort((a, b) => b.length - a.length).map((w) => escape(w).replace(/ /g, "\\s{1,2}")).join("|");
  const all = [...to.keys()];
  const joined = all.filter((w) => NO_SPACES.test(w));
  const whole = all.filter((w) => !NO_SPACES.test(w) && !starts.has(w));
  // Edges are checked once for the whole group, not once per word: that is what makes it fast.
  const groups = [
    joined.length && `(?:${any(joined)})`,
    whole.length && `(?<!${edge})(?:${any(whole)})(?!${edge})`,
    // "^bar" counts only at the start of a line: "Bar 20,00" is cash, "Kinder Bar 0,99" is chocolate.
    starts.size && `(?<=^[^\\p{L}\\d\\n]{0,6})(?:${any([...starts])})(?!${edge})`,
  ].filter(Boolean);
  return { re: new RegExp(groups.join("|"), "gmu"), to };
}
/** Lower case, no accents, and exactly as long as the original. */
const flat = (s: string) => {
  const p = plain(s), low = p.toLowerCase();
  return low.length === p.length ? low : p;
};
const lookup = (d: Dictionary, found: string) => d.to.get(found.toLowerCase().replace(/\s+/g, " "));

const cache = new Map<string, Dictionary>();
const wordsOf = (id: string) => {
  if (!cache.has(id)) cache.set(id, dictionary(LANGUAGES[id].words));
  return cache.get(id)!;
};
let goods: Dictionary | undefined;

const SCRIPTS: [RegExp, string][] = [
  [/[\u3040-\u30ff]/g, "ja"], [/[\uac00-\ud7af]/g, "ko"], [/[\u3400-\u9fff]/g, "zh"], [/[\u0600-\u06ff]/g, "ar"], [/[\u0900-\u097f]/g, "hi"], [/[\u0980-\u09ff]/g, "bn"],
  [/[\u0a00-\u0a7f]/g, "pa"], [/[\u0a80-\u0aff]/g, "gu"], [/[\u0b80-\u0bff]/g, "ta"], [/[\u0c00-\u0c7f]/g, "te"], [/[\u0c80-\u0cff]/g, "kn"], [/[\u0d00-\u0d7f]/g, "ml"],
  [/[\u0e00-\u0e7f]/g, "th"], [/[\u0400-\u04ff]/g, "ru"], [/[\u0370-\u03ff]/g, "el"], [/[\u0590-\u05ff]/g, "he"],
];
const OWN_SCRIPT = new Set(["zt", ...SCRIPTS.map(([, id]) => id)]);

/**
 * Which language is this bill in? Its script settles most. For Latin letters, count how many
 * different bill words of each language appear; one stray match is never enough.
 */
export function findLanguage(text: string): string {
  let best = "", most = 7;
  for (const [re, id] of SCRIPTS) {
    // Any kana means Japanese: its bills are full of Chinese characters too.
    const n = (text.match(re)?.length ?? 0) * (id === "ja" ? 4 : 1);
    if (n > most) [best, most] = [id, n];
  }
  if (best) return best;
  const low = flat(text);
  most = 1.4;
  for (const id of Object.keys(LANGUAGES)) {
    if (id === "en" || OWN_SCRIPT.has(id)) continue;
    const seen = new Set(low.match(wordsOf(id).re) ?? []);
    let score = 0;
    for (const w of seen) score += /^(total( \w+)?|tel|telefon|market|data|supermarket)$/.test(w) ? 0.2 : w.length < 4 ? 0.5 : 1;
    if (score > most) [best, most] = [id, score];
  }
  return best;
}

/** How many different bill words of this language are in the text. */
export const billWords = (text: string, language: string) => new Set(flat(text).match(wordsOf(language).re) ?? []).size;

const ENGLISH = /\b(total|subtotal|amount|cash|change|date|invoice|receipt|bill|qty|price|item|tax|gst|tel|phone|thank|card|paid|balance|rate|discount|table|customer)\b/gi;
/** Does this read like an English bill at all? If not, the letters may be another script, or the photo may be turned. */
export const looksEnglish = (text: string) => new Set((text.match(ENGLISH) ?? []).map((w) => w.toLowerCase())).size >= 2;

/** Swap the bill words of one language for English ones. Everything else on the line stays. */
export function toEnglish(line: string, language: string): string {
  if (!language || language === "en") return line;
  const d = wordsOf(language);
  const kept = plain(line);
  let out = "", at = 0;
  for (const m of flat(line).matchAll(d.re)) {
    const word = lookup(d, m[0]) ?? m[0];
    out += kept.slice(at, m.index) + (NO_SPACES.test(m[0]) ? ` ${word} ` : word);
    at = m.index + m[0].length;
  }
  return out + kept.slice(at);
}

/** Add English names for everyday goods, so "Milch 1L" is filed as dairy. */
export function goodsInEnglish(name: string): string {
  goods ??= dictionary(GOODS);
  const d = goods;
  const found = flat(name).match(d.re)?.map((w) => lookup(d, w)) ?? [];
  return found.length ? `${name} ${found.join(" ")}` : name;
}

/** Fix one misread letter in a long word we know: "CISMETIQUES" can only be "COSMETIQUES". */
export function fixSpelling(name: string): string {
  goods ??= dictionary(GOODS);
  const known = [...goods.to.keys()].filter((w) => w.length >= 8 && !w.includes(" "));
  return name.replace(/\p{L}{8,}/gu, (word) => {
    const w = plain(word).toLowerCase();
    if (goods!.to.has(w)) return word;
    const near = known.filter((k) => k.length === w.length && [...k].filter((c, i) => c !== w[i]).length === 1);
    if (near.length !== 1) return word;
    const at = [...near[0]].findIndex((c, i) => c !== w[i]);
    const letter = near[0][at];
    return word.slice(0, at) + (word === word.toUpperCase() ? letter.toUpperCase() : letter) + word.slice(at + 1);
  });
}

const monthsOf = new Map<string, { d: Dictionary; re: RegExp }>();
/** "27 mai 2014", "27 de mayo de 2014" and "2014年5月27日" to a date the English rules can read. */
export function datesToEnglish(line: string, language: string): string {
  const s = line.replace(/(\d{4})\s*[年년]\s*(\d{1,2})\s*[月월]\s*(\d{1,2})\s*[日일]?/g, "$1-$2-$3 ")
    .replace(/令和\s*(\d{1,2})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/g, (_, y: string, m: string, d: string) => `${2018 + Number(y)}-${m}-${d}`)
    .replace(/\b(\d{1,2})\. ?(\d{1,2})\. ?(\d{4})\b/g, "$1.$2.$3");
  const months = LANGUAGES[language]?.months;
  if (!months) return s;
  if (!/\d/.test(s)) return s;
  if (!monthsOf.has(language)) {
    const d = dictionary(months.split("/").map((names, i) => `${MONTH_NAMES[i]}: ${names}`).join("\n"));
    monthsOf.set(language, { d, re: new RegExp(`(\\d{1,2})[\\s.,-]*(?:de\\s+)?(${d.re.source})[\\s.,-]*(?:de\\s+|del\\s+)?(\\d{4}|\\d{2})(?!\\d)`, "gimu") });
  }
  const { d, re } = monthsOf.get(language)!;
  return plain(s).replace(re, (all, day: string, month: string, year: string) => {
    const m = lookup(d, month);
    return m ? `${day} ${m} ${year}` : all;
  });
}
