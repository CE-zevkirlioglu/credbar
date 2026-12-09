<div align="center">

<p align="right"><a href="README.md">🇬🇧 English</a> · <b>🇹🇷 Türkçe</b></p>

<img src="docs/assets/icon.png" width="112" alt="Credbar ikonu" />

# Credbar

**Test hesapların, şifrelerin ve API key'lerin menü çubuğunda.<br/>Proje → ortam bazında, şifreli, tek tıkla kopyala.**

<sub>Project-scoped test credentials in your menu bar: encrypted, local-first, one keystroke away.</sub>

<br/>

[![macOS](https://img.shields.io/badge/macOS-11%2B-000000?style=for-the-badge&logo=apple&logoColor=white)](#-i̇ndir)
[![Windows](https://img.shields.io/badge/Windows-10%2B-0078D4?style=for-the-badge&logo=windows&logoColor=white)](#-i̇ndir)
[![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)](https://tauri.app)
[![Rust](https://img.shields.io/badge/Rust-stable-CE422B?style=for-the-badge&logo=rust&logoColor=white)](https://www.rust-lang.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)

[![AES-256-GCM](https://img.shields.io/badge/şifreleme-AES--256--GCM-5B5BF0?style=flat-square&logo=letsencrypt&logoColor=white)](#%EF%B8%8F-güvenlik-modeli)
[![Local-first](https://img.shields.io/badge/ağ_isteği-sıfır-10B981?style=flat-square)](#%EF%B8%8F-güvenlik-modeli)
[![Testler](https://img.shields.io/badge/testler-62_geçiyor-22C55E?style=flat-square&logo=vitest&logoColor=white)](#-testler)
[![Diller](https://img.shields.io/badge/dil-TR_·_EN-EC4899?style=flat-square)](#-özellikler)
[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-F59E0B?style=flat-square)](LICENSE)

<br/>

<a href="https://github.com/CE-zevkirlioglu/credbar/releases/latest/download/Credbar_0.1.1_aarch64.dmg"><img src="https://img.shields.io/badge/macOS_için_indir-.dmg-111111?style=for-the-badge&logo=apple&logoColor=white" alt="macOS için indir" height="40" /></a>
&nbsp;
<a href="https://github.com/CE-zevkirlioglu/credbar/releases/latest/download/Credbar_0.1.1_x64-setup.exe"><img src="https://img.shields.io/badge/Windows_için_indir-.exe-0078D4?style=for-the-badge&logo=windows&logoColor=white" alt="Windows için indir" height="40" /></a>

<br/><br/>

<img src="docs/assets/screenshot-tr-light.png" width="420" alt="Credbar açık tema" />&nbsp;&nbsp;<img src="docs/assets/screenshot-tr-dark.png" width="420" alt="Credbar koyu tema" />

</div>

---

## 🤔 Neden Credbar?

Test kullanıcıları not dosyalarında, Slack mesajlarında, `.txt`'lerde dağınık durur. *"Staging'deki satıcı hesabının şifresi neydi?"* sorusu günde onlarca kez sorulur.

Credbar hepsini **proje → ortam** düzeninde tek bir şifreli kasada toplar ve menü çubuğuna yerleştirir:

<div align="center">

**`⌥⌘P`** &nbsp;→&nbsp; yaz &nbsp;→&nbsp; **`⏎`** &nbsp;→&nbsp; ✅ kopyalandı, 30 sn sonra panodan silinir

</div>

## ✨ Özellikler

<table>
<tr>
<td width="50%" valign="top">

### 🔐 Gerçekten şifreli
Kasa diskte her zaman **AES-256-GCM** ile şifreli durur. Anahtar macOS **Anahtar Zinciri**'nde veya Windows **Kimlik Bilgisi Yöneticisi**'nde tutulur; düz metin hiçbir yere yazılmaz.

</td>
<td width="50%" valign="top">

### ⚡ Klavyeyle 2 saniye
Global kısayol, bulanık arama (Türkçe karakter duyarlı), ok tuşları, `⏎` ile kopyala. Fareye hiç dokunmadan çalışır.

</td>
</tr>
<tr>
<td valign="top">

### 🗂️ Proje → Ortam
Her proje için 🟢 **Dev**, 🟡 **Staging**, 🔴 **Prod** ve özel ortamlar. Prod sekmesi kırmızı bir uyarı şeridiyle hemen fark edilir.

</td>
<td valign="top">

### 🧹 Pano kendini temizler
Kopyalanan değer 15/30/60/120 sn sonra silinir, ama **yalnızca pano hâlâ aynı değeri tutuyorsa**. Arada başka bir şey kopyaladıysan dokunulmaz.

</td>
</tr>
<tr>
<td valign="top">

### 📥 İçe / dışa aktarma
`.env`, `.csv` ve Credbar `.json` dosyalarını sürükle-bırak ile içe aktar; önizleme ve çakışma raporu ile. İstersen bir klasörü izlet, yeni dosya gelince sorsun.

</td>
<td valign="top">

### 🌐 Sıfır ağ isteği
Sunucu yok, hesap yok, telemetri yok. CSP `default-src 'self'`; uygulamanın kendisi internete hiç çıkmaz.

</td>
</tr>
<tr>
<td valign="top">

### 🧩 Dört kayıt türü
👤 **Hesap** (kullanıcı adı, şifre, rol, URL) · 🔑 **Secret** (API key, token) · 📝 **Gizli not** · 🔗 **URL**

</td>
<td valign="top">

### 🎨 Yerel görünüm
macOS'ta vibrancy'li popover, Windows'ta sistem tepsisi paneli. Açık/koyu tema ve **Türkçe / İngilizce** arayüz sisteme göre otomatik; Ayarlar'dan değiştirilebilir.

</td>
</tr>
</table>

## 📦 İndir

Yukarıdaki butonlarla ya da **[Releases](https://github.com/CE-zevkirlioglu/credbar/releases/latest)** sayfasından indirebilirsin:

| Platform | Dosya | Kurulum |
|:--|:--|:--|
| 🍎 **macOS** (Apple Silicon) | `Credbar_0.1.1_aarch64.dmg` | `.dmg`'yi aç, Credbar'ı **Uygulamalar**'a sürükle |
| 🪟 **Windows** (x64) | `Credbar_0.1.1_x64-setup.exe` | Kurulumu çalıştır; Credbar sistem tepsisine yerleşir |

> [!NOTE]
> Derlemeler ad-hoc imzalı ama henüz Apple tarafından noter onaylı değil.
> - **macOS:** Credbar'ı **Uygulamalar** klasörüne sürükle. macOS uygulamayı doğrulayamadığını söylerse **Sistem Ayarları → Gizlilik ve Güvenlik**'e gidip **Yine de Aç**'a tıkla. Ya da Terminal'de bir kez şunu çalıştır:
>   ```bash
>   xattr -dr com.apple.quarantine /Applications/Credbar.app
>   ```
> - **Windows:** SmartScreen uyarısında **Ek bilgi → Yine de çalıştır**'a tıkla.

## ⌨️ Kısayollar

| İşlem | 🍎 macOS | 🪟 Windows |
|:--|:--:|:--:|
| Paneli aç, aramaya odaklan *(ayarlanabilir)* | `⌥⌘P` | `Ctrl+Alt+P` |
| Kayıt seç | `↑` `↓` | `↑` `↓` |
| Ana değeri kopyala (şifre / secret / not) | `⏎` | `Enter` |
| Kullanıcı adını kopyala | `⌘⏎` | `Ctrl+Enter` |
| Ortam değiştir | `⌘1` … `⌘9` | `Ctrl+1` … `Ctrl+9` |
| Yeni kayıt | `⌘N` | `Ctrl+N` |
| Seçili kaydı düzenle | `⌘E` | `Ctrl+E` |
| Aramaya odaklan | `⌘F` veya `/` | `Ctrl+F` veya `/` |
| Ayarlar | `⌘,` | `Ctrl+,` |
| Geri / aramayı temizle / paneli kapat | `Esc` | `Esc` |

💡 Değere tıklamak da kopyalar. Sağ tık veya `⋯` menüsünden: düzenle, tüm alanları kopyala, sabitle, başka ortama taşı, çoğalt, sil.

## 🛡️ Güvenlik modeli

```mermaid
flowchart LR
    UI["🖥️ Arayüz<br/>(React)"] -- "copy_field(id, alan)" --> R["🦀 Rust çekirdeği"]
    R -. "özet (hassas alan yok)" .-> UI
    R -- "değer" --> CB["📋 Pano<br/>⏱ süre dolunca temizlenir"]
    R <-- "AES-256-GCM" --> V[("🔒 vault.credbar")]
    R <-- "32 byte anahtar" --> K["🔑 Anahtar Zinciri /<br/>Kimlik Bilgisi Yöneticisi"]
```

- **Arayüz hassas değerleri hiç görmez.** `get_vault_summary` şifreleri, secret'ları ve gizli notları içermez; yalnızca hangi alanların dolu olduğunu ve `sk_test_`, `ghp_` gibi gizli olmayan önekleri bildirir.
- **Kopyalama Rust tarafında yapılır** (`copy_field`); değer webview'a taşınmaz. "Göster"e basınca yalnızca o tek değer gelir ve 20 sn sonra ya da panel odağı kaybedince yeniden maskelenir.
- **Bellek temizliği:** Çözülmüş veri ve kayıt alanları `zeroize` ile sıfırlanır.
- **Hassas değerler asla loglanmaz**, hata mesajlarına konmaz.
- **Anahtar kaybolursa yeni anahtar üretilmez;** uygulama hata gösterir, verin sessizce erişilemez hâle gelmez.

### 📍 Veriler nerede duruyor?

| | 🍎 macOS | 🪟 Windows |
|:--|:--|:--|
| Şifreli kasa | `~/Library/Application Support/com.credbar.app/vault.credbar` | `%APPDATA%\com.credbar.app\vault.credbar` |
| Yedek | aynı klasörde `vault.credbar.bak` | aynı klasörde `vault.credbar.bak` |
| Şifreleme anahtarı | **Anahtar Zinciri** → `com.credbar.app` / `vault-key` | **Kimlik Bilgisi Yöneticisi** → `com.credbar.app` |

Dosya biçimi: `[4 byte "CRDB"][1 byte sürüm][12 byte nonce][şifreli veri + 16 byte GCM etiketi]`. Başlık *associated data* olarak bağlanır; tek bir byte değişse bile çözme başarısız olur. Yazma işlemi atomiktir (`.tmp` → `fsync` → `.bak` → `rename`), dosyalar `0600` izinle oluşturulur.

## 🛠️ Kaynaktan derleme

**Gereksinimler:** [Rust](https://rustup.rs) (stable) · Node.js 20+ · macOS'ta Xcode Command Line Tools · Windows'ta [WebView2 ve MSVC](https://tauri.app/start/prerequisites/)

```bash
git clone https://github.com/CE-zevkirlioglu/credbar.git
cd credbar
npm install
```

| Komut | Ne yapar |
|:--|:--|
| `npm run tauri dev` | Uygulamayı geliştirme modunda başlatır |
| `npm run dev` | Yalnızca arayüzü tarayıcıda açar (`localhost:1420`), demo verili **mock backend** ile |
| `npm run tauri build` | Mevcut platform için sürüm derlemesi (`.app` + `.dmg` ya da `.exe`) |

<details>
<summary><b>🪟 macOS'tan Windows <code>.exe</code> derlemek</b></summary>

<br/>

```bash
rustup target add x86_64-pc-windows-msvc
brew install llvm lld makensis
cargo install --locked cargo-xwin

export PATH="$(brew --prefix llvm)/bin:$(brew --prefix lld)/bin:$PATH"
# makensis, yerel ayar tanımsızken çöküyor; İngilizce yerel ayar ver:
export LC_ALL=en_US.UTF-8 LANG=en_US.UTF-8
npm run tauri build -- --runner cargo-xwin --target x86_64-pc-windows-msvc --bundles nsis
```

Çıktı: `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/Credbar_0.1.1_x64-setup.exe`

</details>

## 🧪 Testler

| Komut | Kapsam |
|:--|:--|
| `cd src-tauri && cargo test` | 🦀 36 Rust testi: şifreleme, yanlış anahtar, bozuk dosya, atomik yazma, `.env` / CSV / JSON içe-dışa aktarma |
| `npm test` | ⚛️ 26 arayüz testi: bulanık arama, sıralama, kısayollar, klavyeyle kopyalama, panel kapanınca korunan taslaklar, özette hassas veri olmaması, TR/EN çeviri bütünlüğü |
| `npm run typecheck` | TypeScript `strict` |
| `cd src-tauri && cargo clippy --all-targets` | Rust lint |

## 🗺️ Proje yapısı

```
src/                     ⚛️  React arayüzü
├─ components/           ProjectSelector, EnvironmentTabs, EntryList, EntryForm, Settings…
├─ store/vaultStore.ts   Zustand store
├─ lib/                  tipli komutlar, mock backend, arama, biçimlendirme
├─ hooks/                klavye gezintisi
└─ i18n/                 Türkçe ve İngilizce sözlükler
src-tauri/src/           🦀  Rust çekirdeği
├─ vault/                model, crypto (AES-GCM), keystore, storage, VaultService
├─ import_export/        json, csv, dotenv
├─ tray.rs               menü çubuğu / sistem tepsisi (platforma özel kod burada)
├─ clipboard.rs          kopyalama + koşullu zamanlı temizleme
├─ watcher.rs            içe aktarma klasörü izleme
├─ i18n.rs               tepsi menüsü ve hata mesajları için TR/EN
└─ commands.rs           tüm Tauri komutları
```

<details>
<summary><b>🎯 Tasarım kararları</b></summary>

<br/>

1. **Veri klasörü** Tauri'nin `app_data_dir()` fonksiyonundan gelir; bu yüzden yol bundle kimliğini (`com.credbar.app`) içerir. Hiçbir yol sabit kodlanmadı.
2. **Token öneki:** Maskeli secret'larda `sk_test_••••` gösterimi için yalnızca gizli olmayan önek (en fazla 10 karakter ve değerin en fazla üçte biri, `_`/`-` ile biten) özete eklenir.
3. **"Değerleri maskele" kapalıyken** değerler toplu gönderilmez; görünen her satır kendi değerini tek tek ister.
4. **Son kullanılana göre sıralama** panel her açıldığında güncellenir; kopyaladığın anda satırlar imlecin altından kaymaz.
5. **Esc** önce formdan/ayarlardan çıkar, sonra aramayı temizler, en son paneli kapatır (Spotlight gibi).
6. **Arama** tüm ortamlarda yapılır ve sonuçlarda ortam rozeti görünür; aktif ortam hafifçe öne alınır. Türkçe karakterler katlanır (`ı`→`i`).
7. **Son ortam silinemez:** Her projede en az bir ortam kalır.
8. **CSV:** Ortam türü addan tahmin edilir (`dev/local` → Dev, `staging/qa/uat` → Staging, `prod/live` → Prod).
9. **.env:** Aynı adlı secret varsa güncellenir, kopya oluşmaz. `export`, yorumlar, tek/çift tırnak ve çok satırlı değerler desteklenir.
10. **JSON:** Kayıtlar `id` ile eşleşir; aynı kayıtta `updatedAt` daha yeni olan kazanır.
11. **İzlenen klasör:** Yeni dosya gelince panel açılıp önizleme gösterir; içe aktarılan dosya silinmez, `imported/` alt klasörüne taşınır.
12. **Oturum açılışında başlat** debug derlemelerinde uygulanmaz.
13. **Panel** odak kaybında gizlenir; dosya seçici açıkken gizlenmez. Tepsi ikonuna tıklamadaki 250 ms'lik koruma, panelin kapanıp hemen yeniden açılmasını engeller.
14. **macOS:** `popover` vibrancy, 12 px yuvarlak köşe, şablon (template) tepsi ikonu, sağ üstte yedek konum.
15. **Windows:** Opak panel yüzeyi, renkli tepsi ikonu, gölgesiz pencere, sağ altta yedek konum, varsayılan kısayol `Ctrl+Alt+P`.
16. **Dil:** Varsayılan "Sistem"; sistem dili Türkçeyse Türkçe, değilse İngilizce. Dil hem arayüze hem Rust tarafına (tepsi menüsü, hata mesajları) uygulanır.
17. **Geliştirici bağlantısı** Rust tarafında sabittir; arayüz rastgele bir adres açtıramaz. Bağlantı yalnızca tıklanınca varsayılan tarayıcıda açılır.

</details>

## 🤝 Katkı

Hata bildirimlerine, önerilere ve pull request'lere açığım!

1. Repoyu fork'la ve bir dal aç: `git checkout -b ozellik/harika-fikir`
2. Değişikliğini yap, testleri çalıştır: `npm test && (cd src-tauri && cargo test)`
3. Commit'le ve pull request aç 🚀

Güvenlikle ilgili bir açık bulursan lütfen herkese açık issue yerine doğrudan benimle iletişime geç.

## 📄 Lisans

[MIT](LICENSE) © Coşkun Emre Zevkirlioğlu · [cezevkirlioglu.com](https://cezevkirlioglu.com)

<div align="center">
<br/>
<sub>Beğendiysen bir ⭐ bırakmayı unutma!</sub>
</div>
