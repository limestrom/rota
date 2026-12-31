<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/kapak-koyu.jpg">
  <img src="docs/kapak-acik.jpg" alt="Rota: tur operasyonunun tamamı tek yerde">
</picture>

# Rota

[English](README.md)

Tur acenteleri için Türkçe ve İngilizce operasyon programı. Gruplar, günlük program, bölge girişleri, havalimanı transferleri, araçlar, kontratlar, teyitler, grup finansı ve ekip tek yerde durur.

**[Canlı demoyu dene](https://rota-demo.rota-v123-standalone.workers.dev)**: kayıt gerekmez. İngilizce açılır; ilk ekranda Türkçe seçebilirsin. Yönetici, operasyon veya rehber olarak gir; sana özel deneme kopyası 24 saat sonra silinir.

![Rota ana ekranı: günün hareketleri, takvim ve uyarılar](docs/ana-ekran.jpg)

Görüntüler İngilizce arayüzdendir. Buradaki ve depodaki bütün kayıtlar kurgusaldır.

## Neler var

- **Rehberler:** telefon, kokart no ve dilleriyle rehber listesi; grubun rehberi buradan seçilir, grubun dilini konuşanlar üstte çıkar
- **Rezervasyonlar:** her otel ve restorandan ne istendiği, ne yanıt geldiği, konfirme no ve son yanıt zamanı; plan değişince kayıt yeniden uyarır. Talep, değişiklik, hatırlatma ve iptal e-postaları plandan Türkçe veya İngilizce yazılır
- **Maliyetler:** otel, restoran, bilet ve diğer giderler; plandaki kişi, oda ve geceyle kendiliğinden çarpılır, fiyat kontrattan gelir; rehber ve müşteri görmez
- **Rehber ve satışlar:** rehber opsiyonel tur ve mağaza satışını telefonundan yazar; ofis hemen görür, kârı, komisyonu, rehber ücretini, avansı ve kalan hesabı izler
- **Kâr ve zarar:** kotasyondaki plan ile grubun gerçek geliri ve gideri yan yana; kurları sen girersin, sonuç tek para biriminde çıkar ve Excel olarak iner
- **Belgeler:** voucher, rehber dosyası, avans formu ve tur programı; Türkçe, İngilizce veya İspanyolca yazdırılır ya da Word olarak iner. Misafir isimleri toplu eklenir ve kopyalanır
- **Gruplar:** otel ve odalar, restoran, uçuş, günlük program, opsiyonel satış, grubu çoğaltma, başka gruptan kopyalama, Excel ile alma ve verme, silineni 30 gün içinde geri alma
- **Eksikler:** yaklaşan gruplarda rehber, araç, otel, transfer veya teyit eksiklerini tek listede gösterir
- **Transferler ve araçlar:** çakışma denetimi, gece transferleri, vardiya devri
- **Rehber sayfaları:** günün akışı ve harita bağlantıları; otel, yemek, araç ve acil irtibatıyla kendi grupları; satışları ve ofise bildirimleri. Telefona göre hazırlandı, fiyat göstermez
- **Çok kişi, çok acente:** kişi başı hesap, davet bağlantısı, üç rol, kimin neyi değiştirdiğini gösteren kayıt
- **Tur haritası:** her grup o gün hangi şehirdeyse haritada orada durur
- **Müşteri sayfası:** tur programı, gruba gönderilen özel bağlantıyla giriş yapmadan açılır. Yolcu, rehber, fiyat ve iç notlar bu sayfaya hiçbir zaman çıkmaz
- **Raporlar:** aylara, şehirlere, acentelere ve rehberlere göre yolcu ve grup sayıları, Excel'e aktarma
- **Acenteye özel listeler:** bölgeler, turlar, havalimanları ve diğer seçenekler Ayarlar'dan değişir

## Ekranlar

| Gruplar | Eksikler |
| --- | --- |
| ![Grup listesi](docs/gruplar.jpg) | ![Eksik işler listesi](docs/eksikler.jpg) |
| **Araçlar** | **Açık tema** |
| ![Araç operasyonu ve çakışma uyarıları](docs/araclar.jpg) | ![Ana ekranın açık teması](docs/ana-ekran-acik.jpg) |

<p>
  <img src="docs/telefon-ana.jpg" width="260" alt="Telefonda ana ekran">
  <img src="docs/telefon-rehber.jpg" width="260" alt="Telefonda rehber ekranı">
</p>

## Bilgisayarında dene

[Node.js 24](https://nodejs.org) gerekir.

```sh
npm run setup
npm run build
npm start
```

`http://127.0.0.1:4173` adresini aç. Program örnek kayıtlarla, giriş sormadan açılır ve yalnız kendi bilgisayarından erişilir. Kayıtlar `.rota-data/rota.sqlite` dosyasında durur.

## Cloudflare'de yayınla

Program Cloudflare Workers üzerinde çalışır, kayıtları D1 veritabanında tutar. Üç hazır yol var:

| Yol | Ayar örneği | Giriş |
| --- | --- | --- |
| Tek şifreli deneme | `wrangler.example.jsonc` | Ortak demo şifresi. Gerçek müşteri verisi için kullanma. |
| Herkese açık demo | `wrangler.demo.example.jsonc` | Giriş sormaz. Her ziyaretçiye 24 saatlik ayrı bir kurgusal kopya açar. |
| Ekip kullanımı | `wrangler.staging.example.jsonc` | Cloudflare Access ve isteğe bağlı kişi başı Rota hesabı |

**Tek şifreli deneme**

1. `npx wrangler login`
2. `npx wrangler d1 create rota-demo`; ayar örneğini `wrangler.jsonc` adıyla kopyala ve verilen veritabanı kimliğini yaz.
3. `npx wrangler d1 migrations apply DB --remote`
4. `npx wrangler secret put ROTA_DEMO_PASSWORD` (en az 24 karakter)
5. `npx wrangler deploy`; kullanıcı adı `demo`.

**Herkese açık demo**

Bilgisayarında `ROTA_DEMO=1 npm start` ile dene. Yayınlamak için yeni ve boş bir D1 veritabanı aç, ayar örneğini `wrangler.demo.jsonc` adıyla kopyala, sonra 3. ve 5. adımı `--config wrangler.demo.jsonc` ile çalıştır. Gerçek kayıtlarla aynı veritabanını kullanma.

**Ekip kullanımı**

1. Cloudflare Access'te uygulamayı oluştur ve girecek kişileri belirle.
2. Ayar örneğini `wrangler.staging.jsonc` adıyla kopyala ve `REPLACE` yazan yerleri doldur. Rota hesapları için `vars` içine `"ROTA_ACCOUNTS": "1"` ekle.
3. Şemayı kur ve yayınla; komutlara `--config wrangler.staging.jsonc` ekle.
4. `node scripts/acente-ac.mjs <kod> "<Acente adı>" <e-posta> <site adresi> <klasör>` komutu acenteyi açan SQL dosyasını ve yöneticinin tek kullanımlık bağlantısını hazırlar. SQL dosyasını `npx wrangler d1 execute DB --remote --file <dosya> --config wrangler.staging.jsonc` ile çalıştır.

`wrangler.jsonc`, `wrangler.staging.jsonc`, `wrangler.demo.jsonc`, `.rota-data/` ve `.env*` dosyaları Git dışında kalır. Şifre, bağlantı veya gerçek kayıt gönderme.

## Güvenlik

- Tarayıcı şifreyi göndermeden önce PBKDF2 ile işler; sunucu yalnız tuzlanmış özetini saklar.
- Oturum ve davet anahtarları veritabanında yalnız özet olarak durur. Davet bağlantısı bir kez çalışır.
- Hatalı girişler ağ adresine ve hesaba göre sınırlanır.
- Yetkiler her istekte sunucuda denetlenir. Rehber yalnız kendisine açılan bilgiyi alır.
- Her acentenin kaydı ayrı tutulur ve bu ayrım `tests/guvenlik.test.mjs` ile sınanır.

v1.0.0 öncesinde kod yapay zekâ yardımıyla incelendi. Bağımsız bir güvenlik denetimi yapılmadı. Açık bildirmek için: [SECURITY.md](SECURITY.md).

## Bilinen sınırlar

- Rezervasyon e-postaları Rota'dan ancak gönderen adres bağlanınca çıkar (Cloudflare Email Service: `EMAIL` bağlantısı ve `ROTA_MAIL_FROM`). Bağlı değilse kendi e-posta programında açılır. Demodan gerçek e-posta gitmez.
- Davet bağlantısı e-postayla gitmez; yönetici iletir.
- Otomatik yedek yoktur. Gerçek kullanımda D1 yedeğini kendin planla. D1 100 KB’den uzun tek komutu kabul etmez; büyük kayıtlar parça parça geri yüklenir (örnek: `tests/staging.test.mjs`).
- Çevrimdışı çalışmaz. Arayüz Türkçe ve İngilizcedir; menüler altı dilde daha vardır. İngilizce arayüzde de Excel dosyaları ve rehber kapağı Türkçedir.
- Kişisel veri işleyeceksen aydınlatma ve saklama yükümlülükleri sana aittir.

## Geliştirme

Kaynak `worker/` ve `standalone/` içindedir. `dist/` derlemede üretilir; elle değiştirme. Ayrıntı: [PROJECT-GUIDE.md](PROJECT-GUIDE.md).

```sh
npm test
```

## Haklar

© 2026 limestrom. Tüm hakları saklıdır.

Ana ekrandaki Bodrum çizimi ve bu sayfanın başındaki İstanbul çizimi Google Gemini ile üretildi. Figtree yazı tipi SIL Open Font License 1.1 ile dağıtılır: [lisans metni](worker/fonts/LICENSE-Figtree.txt).
