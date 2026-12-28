import type { Metadata } from "next";
import Link from "next/link";
import { Panel } from "@/components/ui";
import manifest from "../../../extension/manifest.json";

export const metadata: Metadata = { title: "CoinGlass eklentisi" };

const STEPS = [
  <>
    <a href="/kripto-takip-eklenti.zip" download className="text-accent underline">
      Eklentiyi indir
    </a>{" "}
    (sürüm {manifest.version}). İnen dosyaya sağ tıkla, “Tümünü ayıkla” de. Klasörü silmeyeceğin bir yere koy; silinirse eklenti de
    gider.
  </>,
  <>
    Opera’da adres çubuğuna <code>opera://extensions</code> yaz. Chrome’da <code>chrome://extensions</code>, Edge’de{" "}
    <code>edge://extensions</code>.
  </>,
  <>“Geliştirici modu”nu aç.</>,
  <>“Paketlenmemiş öğe yükle”ye (İngilizcede “Load unpacked”) bas ve ayıkladığın <strong>kripto-takip-eklenti</strong> klasörünü seç. Zip dosyasını seçme, sürükleyip bırakma.</>,
  <>
    <a href="https://www.coinglass.com/legend" target="_blank" rel="noopener" className="text-accent underline">
      CoinGlass Legend
    </a>
    ’ı aç, açıksa F5 ile yenile. Sağ altta “Kripto Takip” düğmesi çıkar, kurulum tamamdır. Grafikte Long veya Short pozisyon kutusu çiz; panel sağ altta açılır.
  </>,
];

export default function Page() {
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h1 className="text-lg font-bold">CoinGlass eklentisi</h1>
      <p>
        CoinGlass’ta Long veya Short kutusu çizdiğinde yanında stopa ve likidasyona değme ihtimalini (tahmini), beklenen fiyat
        aralığını ve o coinin haberlerini gösterir. Bilgisayarda Opera, Chrome, Edge ve Brave gibi Chromium tarayıcılar içindir; Firefox’ta, Safari’de ve telefonda çalışmaz.
      </p>
      <p>
        <Link href="/eklenti/demo" className="text-accent underline">
          Nasıl çalıştığını adım adım gör
        </Link>
      </p>
      <Panel title="Kurulum">
        <ol className="list-decimal space-y-3 p-3 pl-9">
          {STEPS.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </Panel>
      <Panel title="Olmadıysa">
        <ul className="list-disc space-y-2 p-3 pl-8">
          <li>
            <strong>“Manifest dosyası yok” diyorsa:</strong> yanlış klasör seçilmiş. İçini açınca manifest.json’u doğrudan gördüğün
            klasörü seç.
          </li>
          <li>
            <strong>Düğme çıkmıyorsa:</strong> eklentinin listede açık olduğuna bak, sonra CoinGlass sekmesini F5 ile yenile. Düğme
            CoinGlass’ın her sayfasında görünür.
          </li>
          <li>
            <strong>Panel boş kalıyorsa:</strong> reklam engelleyiciyi CoinGlass için kapatıp sayfayı yenile.
          </li>
          <li>
            <strong>“Binance’e ulaşılamadı” diyorsa:</strong> kurulum tamam, ama bağlı olduğun internet Binance’i açmıyor olabilir.
            Fiyatlar Binance’ten geldiği için o ağda hesap yapılamaz.
          </li>
          <li>
            <strong>Yeni sürüm kurarken:</strong> önce eklentiler sayfasından eskisini kaldır, yoksa iki panel açılır. 1.2.0’dan eski
            sürümdeki günlüğünü taşımak için kaldırmadan önce paneldeki “Günlüğün tamamını sitede aç” linkini sakla.
          </li>
        </ul>
      </Panel>
      <Panel title="Neyi okur, neyi göndermez?">
        <ul className="list-disc space-y-2 p-3 pl-8">
          <li>Yalnızca CoinGlass’ta çalışır. Grafikteki coini, zaman dilimini ve kendi çizimlerini okur.</li>
          <li>
            “Günlüğe ekle”ye basmadan işlem kaydedilmez. Bastığında coin, zaman dilimi, giriş, hedef, stop, kaldıraç, saat,
            grafikteki diğer çizimlerin türü ve yeri, sitenin o anki yön puanı, haber havası ve likidasyon bölgeleri rastgele bir kodla sunucumuza yazılır. Aynı günlüğe elle eklediğin
            işlemler de oraya gider.
          </li>
          <li>Şifreni, bakiyeni, CoinGlass veya Binance hesabını ve başka siteleri okumaz. İşlem açmaz.</li>
          <li>
            <Link href="/eklenti/gizlilik" className="text-accent underline">
              Gizlilik bildiriminin tamamı
            </Link>
          </li>
          <li>Paneli ✕ ile kapatınca hiçbir şey çalışmaz. “Kripto Takip” düğmesine basana kadar kapalı kalır.</li>
        </ul>
      </Panel>
      <Panel title="Bilmen gerekenler">
        <ul className="list-disc space-y-2 p-3 pl-8">
          <li>Fiyatın yükselip düşeceğini söylemez, yalnızca riskini gösterir. Yatırım tavsiyesi değildir.</li>
          <li>CoinGlass’la bir bağlantımız yok. Sayfalarını değiştirirlerse okuma bozulabilir; panel o zaman bunu yazar.</li>
          <li>Kendiliğinden güncellenmez. Yeni sürüm çıkınca panelde uyarı görürsün.</li>
        </ul>
      </Panel>
    </div>
  );
}
