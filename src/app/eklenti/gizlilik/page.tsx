import type { Metadata } from "next";
import { Panel } from "@/components/ui";

export const metadata: Metadata = { title: "Eklenti gizlilik bildirimi" };

export default function Page() {
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h1 className="text-lg font-bold">Eklenti gizlilik bildirimi</h1>
      <p className="text-sm text-muted">Son güncelleme: 31 Aralık 2026. English version below.</p>
      <Panel title="Türkçe">
        <ul className="list-disc space-y-2 p-3 pl-8">
          <li>
            <strong>Ne okur?</strong> Yalnızca www.coinglass.com’da, grafikteki borsayı, coini, zaman dilimini ve kendi çizimlerini.
            Bunları yandaki panelde hesap yapmak için kullanır.
          </li>
          <li>
            <strong>Ne saklar?</strong> “Günlüğe ekle”ye basarsan o işlemi: coin, yön, giriş, hedef, stop, yazdığın çıkış fiyatı, kaldıraç, tahmini likidasyon fiyatı, saat, zaman dilimi,
            diğer çizimlerin türü ve yeri, o anki yön puanı, haber havası ve likidasyon bölgeleri. Rastgele bir kodla sunucumuza
            yazılır. Adın, e-postan veya hesabın bu kayda eklenmez.
          </li>
          <li>
            <strong>Listen ve seçimlerin:</strong> Listene eklediğin coinler, hangi coinleri görmek istediğin ve seçtiğin dil yalnızca tarayıcında durur.
            Haberlerini getirmek için coinlerin adı sunucumuza sorulur, kaydedilmez. Eğitimin sonunda bir istek yazarsan yalnızca o
            yazı sunucumuza kaydedilir.
          </li>
          <li>
            <strong>Ne için?</strong> İşlemin sonucunu izlemek, sana kendi istatistiklerini göstermek ve ileride bunlardan öğrenen bir
            araç geliştirmek için. Satılmaz, reklam için kullanılmaz.
          </li>
          <li>
            <strong>Nasıl silinir?</strong> Günlükte “Sil”e basınca işlemin içeriği sunucudan silinir. Geri gelmesin diye yalnızca
            rastgele numarası kalır.
          </li>
          <li>
            <strong>Neyi okumaz?</strong> Şifreni, bakiyeni, CoinGlass veya Binance hesabını ve başka siteleri okumaz.
          </li>
          <li>
            <strong>Bağlandığı yerler:</strong> Eklentinin güncel kodu ve panel bu siteden gelir, fiyatları tarayıcından doğrudan Binance’ten alır. “Türkçeye
            çevir”e basarsan haber metni MyMemory’ye gider. Haberleri yorumlamak için sunucumuz haber metinlerini bir yapay zekâ hizmetine (Google Gemini ya da Groq) gönderebilir; seninle ilgili hiçbir bilgi gitmez. Her internet sitesi gibi bu hizmetler de IP adresini görebilir.
          </li>
        </ul>
      </Panel>
      <Panel title="English">
        <ul className="list-disc space-y-2 p-3 pl-8" lang="en">
          <li>
            <strong>Reads:</strong> only on www.coinglass.com, the chart’s exchange, coin, timeframe and your own drawings, to calculate
            risk in the panel.
          </li>
          <li>
            <strong>Stores:</strong> only when you press “Add to journal”, that trade: coin, side, entry, target, stop,
            the exit price you type, leverage, estimated liquidation price, time, timeframe, the type and position of your other drawings, and the site’s score, news mood and estimated
            liquidation zones at that moment. It is stored on our server under a random code, without your name, email or account.
          </li>
          <li>
            <strong>Your list, choices and language</strong> stay in your browser. To fetch news, the names of those coins are asked from our
            server and not stored. If you type a wish at the end of the guide, only that text is stored on our server.
          </li>
          <li>
            <strong>Purpose:</strong> to follow the result, show you your own statistics and later build a tool that learns from them. It
            is not sold or used for advertising.
          </li>
          <li>
            <strong>Deleting:</strong> “Delete” in the journal erases the trade’s contents from the server. Only its random number stays, so
            that the trade does not come back.
          </li>
          <li>
            <strong>Never reads</strong> passwords, balances, CoinGlass or Binance accounts, or other sites.
          </li>
          <li>
            <strong>Connects to</strong> this site for its current code and the panel, and to Binance for prices. If you press the translate button, the news
            text goes to MyMemory. To label news, our server may send news texts, and nothing about you, to an AI service (Google Gemini or Groq). Like any website, these services can see your IP address.
          </li>
        </ul>
      </Panel>
    </div>
  );
}
