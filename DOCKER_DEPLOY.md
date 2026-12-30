# PixelDrive Docker Deployment & Branding Assets Guide

> **Image:** `ghcr.io/anantachitta/pixeldrive:4.50.0` (multi-arch: `linux/amd64`, `linux/arm64`)  
> **Workflow:** [.github/workflows/docker-ghcr.yml](.github/workflows/docker-ghcr.yml) · **Compose:** [docker-compose.yml](docker-compose.yml) · **Versioning:** [RELEASE_VERSIONING.md](RELEASE_VERSIONING.md)

---

## 1. Critical Information Required From the End User

### A. Ports
| Port | Protocol | Required | Purpose |
|---|---|---|---|
| `5212` | TCP | **Yes** | Primary HTTP API & embedded Web UI server (put behind Nginx/Caddy/Cloudflare Tunnel for HTTPS) |
| `443` | TCP | Optional | Direct TLS listener (only when `[SSL]` `CertPath` & `KeyPath` are configured) |
| `6888` | TCP / UDP | Optional | Aria2 BitTorrent / DHT peer port (only if remote downloads are enabled) |

### B. Persistent Volume
| Container Path | Required | Contents |
|---|---|---|
| `/pixeldrive/data` | **Yes** | `conf.ini`, SQLite DB (default `cloudreve.db`), `cache.gob`, `temp/` (uploads & Aria2), and local storage uploads |

> **Database Version Warning:** Do **not** point a `4.14.0` container at a database that has already been migrated by `4.20.0` (e.g., `https://cloudreve.anantachitta.com`). Always match or upgrade the backend image version before migrating production data.

### C. Environment Variables

#### Database Configuration (`CR_CONF_Database.*`)
If omitted, PixelDrive defaults to SQLite at `/pixeldrive/data/cloudreve.db`. For PostgreSQL (recommended for production) or MySQL/MariaDB:
| Variable | Example | Required | Notes |
|---|---|---|---|
| `CR_CONF_Database.Type` | `postgres` / `mysql` / `sqlite` | Prod | Database driver |
| `CR_CONF_Database.Host` | `postgresql` | Prod | DB hostname |
| `CR_CONF_Database.Port` | `5432` (PG) / `3306` (MySQL) | Prod | DB port |
| `CR_CONF_Database.User` | `pixeldrive` | Prod | DB username |
| `CR_CONF_Database.Password` | `<secret>` | Prod | DB password (required if DB does not use `trust` auth) |
| `CR_CONF_Database.Name` | `pixeldrive` | Prod | DB name |
| `CR_CONF_Database.DatabaseURL` | `postgres://...` | Optional | Alternative full DSN connection string |
| `CR_CONF_Database.SSLMode` | `disable` / `require` | Optional | PostgreSQL SSL mode |

#### Redis Cache & Sessions (`CR_CONF_Redis.*`)
Optional; if omitted, PixelDrive uses in-memory `MemoStore` persisted to `cache.gob`.
| Variable | Example | Notes |
|---|---|---|
| `CR_CONF_Redis.Server` | `redis:6379` | Redis host:port |
| `CR_CONF_Redis.Password` | `<secret>` | Redis password |
| `CR_CONF_Redis.User` | `default` | Redis ACL username |
| `CR_CONF_Redis.DB` | `0` | Redis DB index |
| `CR_CONF_Redis.UseTLS` | `true` / `false` | Enable TLS to Redis |

#### System, Security & Reverse Proxy (`CR_CONF_System.*`, `CR_CONF_Slave.*`)
| Variable | Default / Example | Notes |
|---|---|---|
| `CR_CONF_System.Mode` | `master` (or `slave`) | `master` runs full API/UI/DB; `slave` runs stateless storage/worker node |
| `CR_CONF_System.Listen` | `:5212` | Listen address |
| `CR_CONF_System.ProxyHeader` | `CF-Connecting-IP` / `X-Forwarded-For` | Required behind Cloudflare/Nginx for accurate client IP |
| `CR_CONF_System.LogLevel` | `info` | `debug`, `info`, `warning`, `error` |
| `CR_CONF_System.GracePeriod` | `0` (seconds) | Graceful shutdown timeout |
| `CR_CONF_System.Pprof` | `""` | Optional pprof listener (e.g. `localhost:6060`) |
| `CR_CONF_Slave.Secret` | *(≥64 chars)* | Required **only** in `slave` mode |
| `CR_ENCRYPT_MASTER_KEY` | *(base64 32-byte key)* | Required if master key vault is set to `env` |

#### Built-in Tool Defaults (Pre-set in `Dockerfile`)
| Variable | Default in Image | Purpose |
|---|---|---|
| `CR_ENABLE_ARIA2` | `1` | Enables bundled `aria2c` background daemon |
| `CR_SETTING_DEFAULT_thumb_ffmpeg_enabled` | `1` | Video thumbnails via `ffmpeg` |
| `CR_SETTING_DEFAULT_thumb_vips_enabled` | `1` | Image thumbnails via `vips` |
| `CR_SETTING_DEFAULT_thumb_libreoffice_enabled` | `1` | Office document thumbnails via `libreoffice` |
| `CR_SETTING_DEFAULT_thumb_libraw_enabled` | `1` | Camera RAW thumbnails via `libraw` |
| `CR_SETTING_DEFAULT_media_meta_ffprobe` | `1` | Audio/video stream metadata via `ffprobe` |

#### First-Run Admin Settings (Configure in Web UI after startup)
- **Site URL** (`https://pixeldrive.anantachitta.com`) — required for OAuth callbacks, passkeys/WebAuthn, direct links, and emails.
- **SMTP** credentials — required for email activation & password reset.
- **Storage Policy** — default local storage or S3/OSS/COS/OneDrive/etc.
- **TOS / Privacy Policy URLs** — default to `https://anantachitta.com/privacy-policy`.

---

## 2. Icons & Assets That Need Brand Updates

### A. Web & PWA Branding (Replace with PixelDrive artwork)
| Path | Current State | Recommended Spec |
|---|---|---|
| `assets/public/static/img/logo.svg` | Upstream Cloudreve logo (light mode) | PixelDrive SVG logo (light mode) |
| `assets/public/static/img/logo_light.svg` | Upstream Cloudreve logo (dark mode) | PixelDrive SVG logo (dark mode) |
| `assets/src/component/Frame/assets/logo.svg` | Upstream Cloudreve logo (footer/light) | PixelDrive SVG logo (light mode) |
| `assets/src/component/Frame/assets/logo_light.svg` | Upstream Cloudreve logo (footer/dark) | PixelDrive SVG logo (dark mode) |
| `assets/public/static/img/favicon.ico` | Upstream favicon | Multi-size `.ico` (16/32/48/64px) |
| `assets/public/static/img/logo192.png` | Upstream PWA icon (192×192) | PixelDrive PNG (192×192) |
| `assets/public/static/img/logo512.png` | Upstream PWA icon (512×512) | PixelDrive PNG (512×512) |
| `assets/public/static/img/cloudreve.svg` | Upstream Cloudreve illustration | PixelDrive SVG wordmark/illustration |
| `assets/public/static/img/cloudreve_ios.svg` | Upstream iOS promotion icon | PixelDrive iOS SVG badge |
| `assets/public/static/img/appstore.svg` | App Store badge (review link target) | Keep or update badge styling |
| `assets/public/static/img/lb.svg` | Decorative branding SVG | Review / replace if branded |

### B. Desktop / Microsoft Store & macOS App Store (`desktop/build-resources/`)
Currently generated placeholder **"P"** blue square icons — replace with final vector-rendered PixelDrive icons before Store submission:
| Path | Size | Purpose |
|---|---|---|
| `desktop/build-resources/icon.png` | `512×512` | Electron window, tray & macOS/Linux icon |
| `desktop/build-resources/appx/StoreLogo.png` | `50×50` | Microsoft Store tile logo |
| `desktop/build-resources/appx/Square44x44Logo.png` | `44×44` | Windows taskbar / Start list |
| `desktop/build-resources/appx/Square150x150Logo.png` | `150×150` | Windows Start medium tile |
| `desktop/build-resources/appx/Wide310x150Logo.png` | `310×150` | Windows Start wide tile |

### C. Android / Google Play & iOS App Store (`android-app/resources/`)
| Path | Size | Purpose |
|---|---|---|
| `android-app/resources/icon.png` | `1024×1024` | Source icon for `capacitor-assets generate` (currently placeholder **"P"**) |

### D. Third-Party Icons (Keep Unchanged)
No replacement needed for provider/viewer icons in `assets/public/static/img/`:
- Storage providers: `cos.png`, `ks3.png`, `local.png`, `obs.png`, `onedrive.png`, `oss.png`, `qiniu.png`, `remote.png`, `s3.png`, `upyun.png`
- Map markers: `marker-icon.png`, `marker-icon-2x.png`, `marker-shadow.png`
- Viewers: `viewers/{artplayer,gdrive,photopea}.png`, `viewers/{drawio,excalidraw,m365,monaco}.svg`
