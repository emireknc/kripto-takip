# Store listing

Upload `kripto-takip-magaza.zip`. All pictures are real screenshots of 31 December 2026.

| | Microsoft Edge Add-ons | Opera add-ons |
|---|---|---|
| Pictures | `screenshots/en`, `screenshots/tr` (1280×800) | `screenshots/opera-en`, `screenshots/opera-tr` (800×500) |
| Logo | `logo-300.png` | `logo-300.png` |
| Category | Productivity | Productivity |
| Review | up to seven business days | not stated |

- **Privacy notice:** https://kripto-takip-sable.vercel.app/eklenti/gizlilik
- **Website and support:** https://kripto-takip-sable.vercel.app/eklenti
- **Search terms (Edge):** risk calculator, position size, stop loss, crypto futures, liquidation, trade journal
- **Collects personal data:** a saved trade under a random code, only after a button is pressed. No name, account or browsing history. Not sold.
- **Remote code:** no.

## English

**Name:** Kripto Takip: risk panel for CoinGlass™

**Summary**

Reads the Long or Short box you draw on CoinGlass Legend and shows its estimated risk beside it. Places no orders.

**Description**

See the risk of a trade before you enter it. Draw your Long or Short box on CoinGlass Legend as you always do: a small card opens beside it.

The card shows
- the estimated chance that the price touches your stop within 1, 2 and 4 hours
- what you lose at the stop and gain at the target, after fees
- how often such a trade must win to break even
- a warning when your liquidation comes before your stop

Also included
- Marks below the chart on the days of important US figures and news about your coins
- A trade journal: press one button, and the result is followed even while your computer is off
- Coins at, or nearing, support or resistance
- Estimated liquidation zones
- A short guide on the chart, in English and Turkish

Nothing is saved until you press “Add to journal”. The trade is then stored on our server under a random code. The extension places no orders, does not connect to an exchange account and never asks for API keys.

Prices come from Binance, so nothing can be calculated on networks that cannot reach it. Estimates can be wrong and are not investment advice. Not affiliated with CoinGlass or Binance.

## Türkçe

**Ad:** Kripto Takip: CoinGlass™ için risk paneli

**Özet**

CoinGlass Legend’da çizdiğin Long veya Short kutusunu okur ve tahmini riskini yanında gösterir. İşlem açmaz.

**Açıklama**

İşleme girmeden önce riskini gör. CoinGlass Legend’da Long veya Short kutunu her zamanki gibi çiz, yanında küçük bir kart açılır.

Kartta şunlar yazar:
- Fiyatın 1, 2 ve 4 saat içinde stopuna değme ihtimali (tahmini)
- Komisyon düşünce stopta ne kaybedeceğin, hedefte ne kazanacağın
- Zarar etmemek için bu tür işlemlerin yüzde kaçının kazanması gerektiği
- Likidasyonun stopundan önce geliyorsa bir uyarı

Ayrıca:
- Önemli ABD verilerinin ve coinlerinin haberlerinin gününü gösteren işaretler
- İşlem günlüğü: Tek tuşla eklersin, sonucu bilgisayarın kapalıyken bile izlenir
- Desteğe ya da dirence gelen veya yaklaşan coinler
- Tahmini likidasyon bölgeleri
- Grafiğin üstünde kısa bir eğitim, Türkçe ve İngilizce

“Günlüğe ekle”ye basmadan hiçbir işlem kaydedilmez. Basarsan işlem, rastgele bir kodla sunucumuza yazılır. Eklenti işlem açmaz, borsa hesabına bağlanmaz, API anahtarı istemez.

Fiyatlar Binance’ten gelir; Binance’e erişilemeyen ağlarda hesap yapılamaz. Tahminler yanılabilir, yatırım tavsiyesi değildir. CoinGlass veya Binance ile bağlantısı yoktur.

## Notes for the reviewer

- To test: open https://www.coinglass.com/legend (no account needed), choose the Long Position tool on the left and click on the chart. Your network must be able to reach fapi.binance.com.
- The language follows the browser. “Türkçe” / “English” in the panel’s title bar changes it.
- All extension code is in `app.js` and `bridge.js`, neither minified nor obfuscated. `app.js` runs in the page because the drawings only exist in the page’s own state. The extension loads no external script into the page or into itself.
- The panel’s content is our own website, shown in an iframe: https://kripto-takip-sable.vercel.app/eklenti/panel
- `storage`: keeps the random journal code.
- Access to `www.coinglass.com`: to read the visitor’s own drawings, the coin and the timeframe, and to show the panel.
