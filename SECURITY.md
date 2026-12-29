# Security

## Reporting a vulnerability

Do not open a public issue. Use **Report a vulnerability** in this repository's **Security** tab. If you cannot see the button, open an issue that only asks for contact, without details. Never share real customer data, passwords or session keys. Only the latest version gets fixes.

## The page that opens without signing in

The customer page (`/program`) is the only place that shows records without signing in. Its key is 32 random bytes placed after `#` in the address; only a hash is stored. It shows the tour name, dates, cities, daily programme and, if chosen, hotels and flights. The link stops 7 days after the tour ends or when the agency closes it.

## Güvenlik (Türkçe)

Bir açık bulursan herkese açık konu (issue) açma. Bu deponun **Security** sekmesindeki **Report a vulnerability** düğmesiyle özel olarak bildir. Düğme görünmüyorsa, ayrıntı yazmadan yalnız iletişim isteyen bir konu aç.

Bildirimde gerçek müşteri verisi, şifre veya oturum bilgisi paylaşma. Yalnız son sürüm için düzeltme yayınlanır.

### Girişsiz açılan sayfa

Müşteri sayfası (`/program`) giriş istemeden kayıt gösteren tek yerdir. Bağlantının anahtarı 32 rastgele bayttır, adreste `#` işaretinden sonra durur ve veritabanında yalnız özeti saklanır. Sayfa tur adı, tarih, şehir, günlük program ve istenirse otel ile uçuş gösterir. Bağlantı turun dönüşünden 7 gün sonra veya acente kapatınca çalışmaz.
