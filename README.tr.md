<div align="center">

<img src="store/icon.svg" width="88" alt="">

# Kripto Takip

**İşlemini CoinGlass grafiğine çiz, girmeden önce riskini yanında gör.**

[Site](https://kripto-takip-sable.vercel.app) · [Eklentiyi kur](https://kripto-takip-sable.vercel.app/eklenti) · [Nasıl çalışır (İngilizce)](docs/NOTES.md) · [English](README.md)

<img src="docs/images/kart.png" alt="CoinGlass grafiğinde bir Long kutusu ve yanında Kripto Takip kartı">

</div>

Kısa vadeli, kaldıraçlı kripto işlemi yapanlar için bir tarayıcı eklentisi ve site. Ailedeki bir trader için başladı: her işlemini zaten CoinGlass'a kutu olarak çiziyordu. Eklenti yeni bir alışkanlık istemez, o kutuyu okur ve işleme girmeden önce önemli olan soruları cevaplar.

- Önümüzdeki 1, 2 ve 4 saatte **fiyat stopuma değer mi?**
- Komisyon düşünce **stopta ne kaybederim, hedefte ne kazanırım?**
- **Likidasyonum stopumdan önce mi geliyor?**
- ABD enflasyon verisi ya da bu coinle ilgili bir haber gibi **fiyatı sarsabilecek bir şey yaklaşıyor mu?**

İşlem açmaz, API anahtarı istemez, "al" ya da "sat" demez.

## Neler yapar?

- **Risk kartı:** Long ya da Short kutusu çizince yanında kendiliğinden açılır. Kutuyu oynatırsan sayılar da değişir.
- **Grafiğin altındaki işaretler:** ABD verileri, beklenen ve açıklanan rakamlarıyla; takip ettiğin coinlerin haberleri, olacağı günün üstünde.
- **İşlem günlüğü:** Tek tuşla kaydeder. Hedef mi, stop mu, likidasyon mu önce geldi, bilgisayarın kapalıyken bile izler.
- **Bakmaya değer coinler:** Sık dokunulan bir desteğe ya da dirence gelen veya yaklaşan coinler.
- **Likidasyon bölgeleri:** Açık pozisyondan tahmin edilir ve tahmini olduğu yazar.
- **Türkçe ve İngilizce:** Dil, panelin üstünden değişir.

## Söz değil, ölçüm

Tahminler, görmedikleri verilerle sınanır. Yeni sınavlarda geçme kuralı önceden yazılır.

| Soru | Sonuç | Kullanılıyor mu? |
|---|---|---|
| Stopa değme ihtimali doğru mu? | Gerçekleşenle fark en fazla 2,1 puan (8 coin, bir yıl) | Evet |
| Fiyat %80'lik aralıkta kalıyor mu? | %76–83 | Evet |
| Yön tahmin edilebiliyor mu? | %47–53, yazı turadan farksız | **Hayır**, panel de bunu yazar |
| Destek ve dirençten dönüyor mu? | %49,5 | Yalnızca "buraya bak" diye |

## Kurulum

Eklenti: [kurulum sayfası](https://kripto-takip-sable.vercel.app/eklenti). Kodu çalıştırmak için Node.js 20.9 ya da yenisi gerekir:

```bash
npm install
npm run dev        # http://localhost:3000
npm test
```

## Lütfen dikkat

Tahminler yanılabilir, yatırım tavsiyesi değildir. Kaldıraçlı işlemlerde paranın tamamı kaybedilebilir. CoinGlass ve Binance ile bir bağlantısı yoktur.

[MIT](LICENSE)
