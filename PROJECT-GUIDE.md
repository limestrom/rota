# Rota: geliştirici rehberi

Depodaki bütün kayıtlar kurgusaldır.

## Nereden başlanır?

| Alan | Kaynak |
| --- | --- |
| Adresler ve sunucu | `worker/server-head.js`, `worker/server-tail.js` |
| Uygulama kabuğu ve menüleri | `worker/navigation.js`, `worker/unified-ui.js`, `worker/unified-client.js`, `worker/route-client.js` |
| Ana ekran ve operasyon | `worker/reference-dashboard.*`, `worker/ui.html` |
| Gruplar ve gün gün program | `worker/groups*.js`, `worker/groups.html` |
| Bölge, Balon, Chios | `worker/region-design.*`, `worker/calendars-*.js` |
| Transferler ve araçlar | `worker/transfer-*.js`, `worker/fleet-*.js` |
| Kontratlar ve belgeler | `worker/contracts*`, `worker/docs*` |
| Ayarlar ve diller | `worker/settings-workspace.js`, `worker/device-preferences.js`, `worker/interface-messages.json` |
| Acenteye özel listeler | `worker/catalog*.js` |
| Eksikler, silinen gruplar | `worker/check*`, `worker/trash.js` |
| Hesaplar, acenteler, düzenleme kaydı | `standalone/site.mjs`, `standalone/accounts.mjs`, `standalone/audit.mjs` |
| Renk, yazı ve ortak görünüm | `worker/tokens.css`, `worker/design-system.css` |
| Yerel ve çevrimiçi çalışma | `standalone/local.mjs`, `standalone/cloudflare.mjs`, `standalone/storage.mjs` |

Node.js 24 gerekir. İlk kez `npm run setup`, kaynak her değiştiğinde `npm run build`, açmak için `npm start` çalıştır. `scripts/build.mjs`, `worker/` içindeki dosyaları tek programda birleştirip `dist/server/index.js` dosyasını yazar. Yeni bir kaynak dosyası eklersen oradaki listeye de ekle.

Yeni örnekler açıkça uydurma olmalı: DEMO kodları, `.invalid` e-posta alanı, yapay personel ve işletme isimleri. Gerçek kaynak URL'si, hesap bilgisi veya sır commit'leme. Yerel SQLite dosyası Git dışında kalır.

Giriş ve deneme sınırı `standalone/auth.mjs`, güvenlik başlıkları `standalone/runtime.mjs`, `/api/state` ve `/api/projects` yazma kontrolleri `worker/server-tail.js` içindedir. `/api/state` mevcut bir grupta yalnız rehber, araç, not, program, kontrol kutuları ve rota alanlarını değiştirir; ekrana yeni alan eklersen `guardGroupFields` listesine de ekle.

Herkese açık demo `standalone/demo.mjs` içindedir: her ziyaretçiye `demo-` ile başlayan ayrı bir acente açar, hesap işlemlerini kapatır, boyutu sınırlar; `standalone/cloudflare-demo.mjs` bunu yayınlar ve saatte bir eski kopyaları siler. Giriş dosyasından yalnız işlev veya varsayılan nesne dışa aktar; Workers sabitleri kabul etmez.

Özel hazırlık ortamı `standalone/staging.mjs` ile açılır: ortak parola yerine Cloudflare Access imzası (`standalone/access.mjs`) doğrulanır. Sınamalar `npm test` ile çalışır.
