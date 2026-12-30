import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Panel } from "@/components/ui";
import card from "./kart.png";
import manifest from "../../../extension/manifest.json";

export const metadata: Metadata = { title: "CoinGlass eklentisi" };

const STEPS = [
  <>
    <a href="/kripto-takip-eklenti.zip" download className="text-accent underline">
      Eklentiyi indir
    </a>{" "}
    (sürüm {manifest.version}). İnen dosyayı aç, içindeki <strong>kripto-takip</strong> klasörünü silmeyeceğin bir yere çıkar; silinirse eklenti de gider.
  </>,
  <>
    Opera’da adres çubuğuna <code>opera://extensions</code> yaz. Chrome’da <code>chrome://extensions</code>, Edge’de{" "}
    <code>edge://extensions</code>.
  </>,
  <>“Geliştirici modu”nu aç.</>,
  <>“Paketlenmemiş öğe yükle”ye (İngilizcede “Load unpacked”) bas ve çıkardığın <strong>kripto-takip</strong> klasörünü seç. Zip dosyasını seçme, sürükleyip bırakma.</>,
  <>
    <a href="https://www.coinglass.com/legend" target="_blank" rel="noopener" className="text-accent underline">
      CoinGlass Legend
    </a>
    ’ı aç, açıksa F5 ile yenile. Sağdaki coin kutusunda “Kripto Takip” düğmesi çıkar, kurulum tamamdır. Soldaki araçlardan Long Position’ı seç, grafikte bir yere tıkla; imlecin yanında küçük bir kart açılır.
  </>,
];

export default function Page() {
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h1 className="text-lg font-bold">CoinGlass eklentisi</h1>
      <p>
        CoinGlass’ta Long veya Short kutusu çizdiğinde imlecin yanında küçük bir kart açar: 1, 2 ve 4 saatte stopa değme ihtimali
        (tahmini), stopta kaybın, hedefte kazancın ve tek tıkla “Günlüğe ekle”. Likidasyon bölgeleri, haberler ve günlük büyük panelde durur. Bilgisayarda Opera, Chrome, Edge ve Brave gibi Chromium tarayıcılar içindir; Firefox’ta, Safari’de ve telefonda çalışmaz.
      </p>
      <p>
        <Link href="/eklenti/demo" className="text-accent underline">
          Nasıl çalıştığını adım adım gör
        </Link>
      </p>
      <Image src={card} alt="CoinGlass grafiğinde çizilen Long kutusu ve yanında açılan Kripto Takip kartı" className="rounded-lg border border-line" priority />
      <p className="text-sm text-muted">
        Eklenti Türkçe ve İngilizce konuşur; dili panelin üstünden değiştirirsin.{" "}
        <a href="#english" className="text-accent underline" lang="en">
          Installation in English
        </a>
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
            <strong>2.0.1’den eski sürümün varsa</strong> son bir kez elle güncelle: eskisini kaldırma, kaldırırsan günlüğünün kodu silinir. Yeni
            <strong> kripto-takip</strong> klasörünün içindekileri eski klasörün üzerine kopyala, eklentiler sayfasında Kripto Takip’in yenile (↻) düğmesine bas, sonra CoinGlass’ı F5 ile yenile.
            Garanti olsun dersen önce büyük paneldeki “Günlüğün tamamını sitede aç” linkini sakla.
          </li>
        </ul>
      </Panel>
      <Panel title="Neyi okur, neyi göndermez?">
        <ul className="list-disc space-y-2 p-3 pl-8">
          <li>Yalnızca CoinGlass’ta çalışır. Grafikteki coini, zaman dilimini ve kendi çizimlerini okur.</li>
          <li>
            “Günlüğe ekle”ye basmadan işlem kaydedilmez. Bastığında coin, zaman dilimi, giriş, hedef, stop, yazdığın çıkış fiyatı, kaldıraç, tahmini likidasyon fiyatı, saat,
            grafikteki diğer çizimlerin türü ve yeri, sitenin o anki yön puanı, haber havası ve likidasyon bölgeleri rastgele bir kodla sunucumuza yazılır. Aynı günlüğe elle eklediğin
            işlemler de oraya gider.
          </li>
          <li>Şifreni, bakiyeni, CoinGlass veya Binance hesabını ve başka siteleri okumaz. İşlem açmaz.</li>
          <li>
            <Link href="/eklenti/gizlilik" className="text-accent underline">
              Gizlilik bildiriminin tamamı
            </Link>
          </li>
          <li>✕ ile kapatınca hiçbir şey çalışmaz. Yeniden kutu çizene, bir kutuya tıklayana ya da “Kripto Takip” düğmesine basana kadar kapalı kalır.</li>
        </ul>
      </Panel>
      <Panel title="Bilmen gerekenler">
        <ul className="list-disc space-y-2 p-3 pl-8">
          <li>Fiyatın yükselip düşeceğini söylemez, yalnızca riskini gösterir. Yatırım tavsiyesi değildir.</li>
          <li>CoinGlass’la bir bağlantımız yok. Sayfalarını değiştirirlerse okuma bozulabilir; panel o zaman bunu yazar.</li>
          <li>
            Bir kez kurulur, sonra kendiliğinden güncellenir: her açılışta güncel kodunu bu siteden alır. Site açılmazsa kurduğun
            günkü haliyle çalışır. Tarayıcının kuralları değişirse nadiren yeniden kurmak gerekebilir; panel o zaman bunu yazar.
          </li>
        </ul>
      </Panel>
      <div id="english" lang="en">
        <Panel title="Installation in English">
          <ol className="list-decimal space-y-3 p-3 pl-9">
            <li>
              <a href="/kripto-takip-eklenti.zip" download className="text-accent underline">
                Download the extension
              </a>{" "}
              and unpack the folder <strong>kripto-takip</strong> to a place where you will keep it.
            </li>
            <li>
              Open <code>edge://extensions</code>, <code>chrome://extensions</code> or <code>opera://extensions</code> and turn on
              developer mode.
            </li>
            <li>
              Press “Load unpacked” and choose the folder <strong>kripto-takip</strong>.
            </li>
            <li>
              Open{" "}
              <a href="https://www.coinglass.com/legend" target="_blank" rel="noopener" className="text-accent underline">
                CoinGlass Legend
              </a>
              , or reload it. Draw a Long or Short box: a small card opens beside it.
            </li>
          </ol>
          <p className="px-3 pb-3 text-sm text-muted">
            It shows an estimated risk, never a direction, places no orders and is not affiliated with CoinGlass or Binance. This is
            not investment advice.{" "}
            <Link href="/eklenti/gizlilik" className="text-accent underline">
              Privacy notice
            </Link>
          </p>
        </Panel>
      </div>
    </div>
  );
}
