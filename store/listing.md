# Store listing

Upload `kripto-takip-magaza.zip`. Screenshots are real, taken on 24 December 2026.

- **Privacy notice:** https://kripto-takip-sable.vercel.app/eklenti/gizlilik
- **Support page:** https://kripto-takip-sable.vercel.app/eklenti
- **Category:** Productivity
- **Languages:** the interface is in Turkish

## Name

Kripto Takip: CoinGlass™ için risk paneli

## Türkçe

**Özet**

CoinGlass Legend’da çizdiğin Long veya Short kutusunu okur ve yanında tahmini riskini gösterir.

**Açıklama**

Kripto Takip, CoinGlass Legend grafiğinin yanına bir risk paneli ekler.

Nasıl kullanılır?
1. CoinGlass Legend’ı aç. Sağ altta “Kripto Takip” düğmesi görünür.
2. Grafikte Long veya Short pozisyon kutusu çiz. İmlecin yanında küçük bir kart açılır; “Günlüğe ekle” ve büyük panel oradadır.
3. Kart giriş, hedef ve stop fiyatını kutundan okur. Kutuyu oynatırsan hesap da değişir.

Nasıl görünür?
Grafiğin sağ altında, istediğin zaman kapatabildiğin koyu renkli bir panel. İçinde şunlar var:
- Fiyatın stopa ve likidasyona değme ihtimali (tahmini)
- Tahmini likidasyon bölgeleri
- Destek veya dirençte duran coinler
- Coinin haberleri
- İşlem günlüğü

“Günlüğe ekle”ye basmadan hiçbir işlem kaydedilmez. Basarsan işlem, rastgele bir kodla sunucumuza yazılır ve sonucu izlenir. İşlem açmaz, Binance hesabına bağlanmaz, API anahtarı istemez.

Fiyatlar Binance’ten gelir; Binance’e erişilemeyen ağlarda hesap yapılamaz. Tahminler yanılabilir, yatırım tavsiyesi değildir. CoinGlass veya Binance ile bağlantısı yoktur.

## English

**Summary**

Reads the Long or Short box you draw on CoinGlass Legend and shows its estimated risk next to the chart.

**Description**

Kripto Takip adds a risk panel next to the CoinGlass Legend chart. The interface is in Turkish.

How to use it:
1. Open CoinGlass Legend. A “Kripto Takip” button appears at the bottom right.
2. Draw a Long or Short position box on the chart. A small card opens beside the pointer, with the save button and a way to the full panel.
3. The card reads the entry, target and stop from your box. Move the box and the numbers follow.

What it looks like:
A dark panel at the bottom right of the chart that you can close at any time. It shows:
- The estimated chance that the price touches your stop or liquidation price
- Estimated liquidation zones
- Coins standing at support or resistance
- News about the coin
- A trade journal

No trade is saved until you press “Günlüğe ekle” (add to journal). Then that trade is stored on our server under a random code and its result is followed. The extension places no orders, does not connect to a Binance account and never asks for API keys.

Prices come from Binance, so nothing can be calculated on networks that cannot reach it. Estimates can be wrong and are not investment advice. Not affiliated with CoinGlass or Binance.

## Notes for the reviewer

- To test: open https://www.coinglass.com/legend (no account needed), choose the Long Position tool on the left and click on the chart. Your network must be able to reach fapi.binance.com.
- All extension code is in `reader.js` and `panel.js`, neither minified nor obfuscated. `reader.js` runs in the page because the drawings only exist in the page's own state. The extension loads no external script into the page or into itself.
- The panel's content is our own website, shown in an iframe: https://kripto-takip-sable.vercel.app/eklenti/panel
- `storage`: keeps the random journal code.
- Access to `www.coinglass.com`: to read the visitor's own drawings, the coin and the timeframe, and to show the panel.
