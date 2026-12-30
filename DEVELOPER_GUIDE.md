# PixelDrive (Cloudreve v4) Developer Guide

> **Module:** `github.com/cloudreve/Cloudreve/v4` · **Go:** `1.26.0` · **Backend Version:** `4.14.0`  
> **Stack:** Go + Gin + Ent (SQLite / MySQL / MariaDB / PostgreSQL) + Redis/MemoStore + React/Redux/MUI (`assets` submodule)

---

## 1. Quick Start & Running Locally

### Prerequisites
- **Go 1.26+**
- Optional external tools (for media metadata, thumbnails, FTS, and remote downloads):
  - `ffmpeg` / `ffprobe` (video thumbnails & stream metadata)
  - `vips` (`vips-tools`), `libreoffice`, `libraw-tools` (thumbnails)
  - `aria2` or `qbittorrent` (remote downloads)
  - **Meilisearch** + **Apache Tika** (full-text search indexing & extraction)
  - **Redis** (optional; falls back to in-memory `MemoStore` persisted to `data/cache.gob`)

### Run from Source
```bash
# Default subcommand is "server"
go run . -c conf.ini

# Use current working directory instead of executable directory for relative paths
go run . -w -c conf.ini
```

### Run via Docker Compose
See [docker-compose.yml](docker-compose.yml) for a full PostgreSQL + Redis setup:
- Exposes `5212` (HTTP), `6888` TCP/UDP (Aria2/BitTorrent).
- Configures `CR_CONF_Database.*` and `CR_CONF_Redis.Server` via environment variables.
- Persists `/cloudreve/data`, Postgres data, and Redis data in named volumes.

---

## 2. CLI Commands (`cmd/`)

| Command | File | Purpose |
|---|---|---|
| `server` (default) | `cmd/server.go` | Starts HTTP/TLS/Unix/pprof server, background queues, cron jobs, and `NodePool`; handles graceful shutdown on `SIGINT`/`SIGTERM`/`SIGHUP`/`SIGQUIT`. |
| `migrate` | `cmd/migrate.go` | Resumable v3 → v4 migration (`--v3-conf`, `--force-reset`), saving progress to `migration_state.json`. |
| `master-key generate` | `cmd/masterkey.go` | Generates a 32-byte (256-bit) base64 master encryption key (`-o` to write to file). |
| `master-key get` | `cmd/masterkey.go` | Displays the active master key from the configured vault (`setting`, `env`, or `file`). |
| `master-key rotate` | `cmd/masterkey.go` | Re-encrypts all `Entity.props.encrypt_metadata.key` values with a new key (`-n <file>`). |
| `eject` | `cmd/eject.go` | Extracts embedded static frontend assets to disk. |

Global flags (`cmd/root.go`): `-c / --conf` (default `conf.ini`), `-w / --use-working-dir`.

---

## 3. Configuration & Settings Precedence

### `conf.ini` & `CR_CONF_*` (`pkg/conf/`)
- Sections: `[System]`, `[Database]`, `[Redis]`, `[Cors]`, `[SSL]`, `[Unix]`, `[Slave]`.
- Environment overrides: `CR_CONF_<Section>.<Field>` (e.g. `CR_CONF_Database.Type=postgres`, `CR_CONF_Redis.Server=redis:6379`).
- System modes: `master` (full DB + API + UI) or `slave` (stateless worker/storage node).

### Runtime Settings Adapter Chain (`pkg/setting/provider.go`)
- **Master mode:** `EnvOverrideStore` → `KvSettingStore` (cache) → `DbSettingStore` (`Setting` table).
- **Slave mode:** `EnvOverrideStore` → `ConfSettingStore` (`conf.ini`) → `DbDefaultStore`.
- Default overrides in env use `CR_SETTING_DEFAULT_<key>` (see `Dockerfile` for examples like `CR_SETTING_DEFAULT_thumb_ffmpeg_enabled=1`).

---

## 4. Architecture Overview

```
HTTP Request
  └─► Gin Engine & Middleware (middleware/)
        ├─► Generic Parameter Binders (routers/controllers/main.go)
        └─► Controllers (routers/controllers/)
              └─► Services (service/)
                    └─► FileManager & DBFS (pkg/filemanager/)
                          ├─► Inventory Repositories & Tx (inventory/) ──► Ent ORM (ent/)
                          ├─► Storage Drivers (pkg/filemanager/driver/)
                          ├─► LockSystem / EventHub / Encryptor
                          └─► Background Queues & Workflows (pkg/queue/, pkg/filemanager/workflows/)
```

### Dependency Injection (`application/dependency/dependency.go`)
- `dependency.Dep` is the central DI interface managing lazy singletons (`DBClient`, `KV`, `NavigatorStateKV`, `SettingProvider`, `GeneralAuth`, `TokenAuth`, `HashIDEncoder`, `LockSystem`, `CredManager`, `NodePool`, `EventHub`, `ThumbPipeline`, `MediaMetaExtractor`, `MimeDetector`, `SearchIndexer`, `TextExtractor`, `MasterEncryptKeyVault`, `EmailClient`, `WebAuthn`, and all 6 queues) and per-request repository factories (`FileClient`, `UserClient`, `ShareClient`, etc.).
- Per-request correlated logging is attached via `dep.ForkWithLogger(ctx, logger)`.
- Runtime reloadable dependencies (searcher, extractor, email, queues, node pool) respond to `ReloadCtx{}` in `context.Context`.

### Request Binding Pattern (`routers/controllers/main.go`)
Routes in `routers/router.go` bind input declaratively using generic middleware before invoking controllers:
- `controllers.FromJSON[T](ctxKey)`
- `controllers.FromQuery[T](ctxKey)`
- `controllers.FromForm[T](ctxKey)`
- `controllers.FromUri[T](ctxKey)`
- Controllers retrieve the bound struct via `controllers.ParametersFromContext[T](c, ctxKey)`.

---

## 5. Database & Domain Model (`ent/schema/`)

All schemas except `File` use `CommonMixin` (`ent/schema/common.go`), which provides `created_at`, `updated_at`, and `deleted_at` with **automatic soft-delete** interceptors and hooks. Pass `schema.SkipSoftDelete(ctx)` for hard deletes.

| Schema | Role | Key Fields & Edges |
|---|---|---|
| `File` | Virtual filesystem node (file or folder) | `type`, `name`, `size`, `owner_id`, `primary_entity`, `is_symbolic`, `props.View`; self-edge `parent`/`children` (`file_children`) with unique `(file_children, name)`; edges to `metadata`, `entities`, `shares`, `direct_links`, `storage_policies`. |
| `Entity` | Physical stored blob (decoupled from `File`) | `type` (`Version`, `Thumbnail`, `LivePhoto`), `source` (physical key/path), `size`, `reference_count`, `upload_session_id`, `props` (`unlink_only`, `encrypt_metadata`), `storage_policy`. |
| `User` | Account & storage usage | `email`, `nick`, `password`, `status`, `storage`, `two_factor_secret`, `settings` (`UserSetting`), `group`. |
| `Group` | Permissions & quotas | `max_storage`, `speed_limit`, `permissions` (`boolset.BooleanSet`), `settings` (`GroupSetting`), default `storage_policies`. |
| `StoragePolicy` | Backend storage config | `type` (`local`, `remote`, `s3`, `oss`, `cos`, `ks3`, `obs`, `qiniu`, `upyun`, `onedrive`), `server`, `bucket_name`, `dir_name_rule`, `file_name_rule`, `settings` (`PolicySetting`), optional `node`. |
| `Node` | Master/slave cluster node | `status`, `type` (`master`/`slave`), `server`, `slave_key`, `weight`, `capabilities`, `settings` (Aria2/qBittorrent + `URLValidationSetting` for SSRF). |
| `Share` | Share links | `password`, `views`, `downloads`, `expires`, `remain_downloads`, `props` (`share_view`, `show_read_me`, owner-private `note`), `user`, `file`. |
| `Metadata` | Key-value file metadata | Unique `(file_id, name)`, `value`, `is_public`. |
| `DirectLink` | Redirected permanent download links | `name`, `downloads`, `speed`, `file`. |
| `Task` | Persistent background task | `type`, `status` (`queued`, `processing`, `suspending`, `error`, `canceled`, `completed`), `public_state`, `private_state`, `correlation_id`, `user`. |
| `DavAccount` | Scoped WebDAV credentials | `uri` root, `password`, `options` (`boolset`), `owner`. |
| `OAuthClient` / `OAuthGrant` | OAuth2 / OIDC provider | `guid`, `secret`, `redirect_uris`, `scopes`, `props`, per-user consent grants. |
| `Passkey` | WebAuthn passkeys | `credential_id`, `credential`, `used_at`, `user`. |
| `FsEvent` | Persisted filesystem events | `event`, `subscriber` UUID, `user`. |
| `Setting` | Key-value runtime settings | `name`, `value`. |

---

## 6. Virtual Filesystem & Storage (`pkg/filemanager/`)

### Cloudreve URIs (`pkg/filemanager/fs/uri.go`)
All paths use `cloudreve://<id>[:<password>]@<fs>/<path>?<query>`:
- `my` (`MyNavigator`): User's personal drive.
- `share` (`ShareNavigator`): Shared link view.
- `trash` (`TrashNavigator`): Soft-deleted files.
- `shared_with_me` (`SharedWithMeNavigator`): Symbolic links to shares.
- Search parameters (`name`, `category`, `meta_*`, `exact_meta_*`, `size_*`, `created_*`, `updated_*`) are encoded in the URI query string.

### DBFS & Navigators (`pkg/filemanager/fs/dbfs/`)
- `DBFS` implements `fs.FileSystem` over Ent.
- Navigators check capabilities via `boolset`, persist traversal state via `X-Cr-Context-Hint` in `NavigatorStateKV`, run bounded BFS recursive search (`level|token` cursor), and delete large trees bottom-up in bounded batches.

### FileManager Facade (`pkg/filemanager/manager/`)
- **Upload flow (`upload.go`):**
  1. `PrepareUpload` creates placeholder `File` + `Entity` + `UploadSession` in KV (`callback_<sessionID>`).
  2. `CreateUploadSession` issues direct-to-cloud credentials (`driver.Token`) or prepares relayed upload; queues `UploadSentinelCheckTask` if the driver requires upload sentinel cleanup.
  3. Concurrent chunk uploads use `MarkChunkUploaded` (per-session mutex) so `CompleteUpload` runs exactly once when all chunks arrive.
  4. `onNewEntityUploaded` dispatches media metadata extraction and full-text indexing tasks.
- **Download / Direct Link flow (`entity.go`):** Resolves `EntitySource` and caches signed URLs in KV using `EntityUrlCacheMargin`.
- **Storage Drivers (`pkg/filemanager/driver/`):** Uniform `Handler` interface for `local`, `remote`, `s3`, `oss`, `cos`, `ks3`, `obs`, `qiniu`, `upyun`, `onedrive`.
- **Encryption (`pkg/filemanager/encrypt/`):** Streaming `AES256CTR` with counter-offset/seek support, compatible with client-side JS `EncryptedBlob`.
- **Locking (`pkg/filemanager/lock/`):** In-memory hierarchical lock manager (`MemLS`) shared across API operations and WebDAV `If` headers.
- **EventHub (`pkg/filemanager/eventhub/`):** Topic-based pub/sub for `/api/v4/file/events` SSE with debouncing and offline buffering.

---

## 7. Background Queues, Cluster & Integrations

- **Queues (`pkg/queue/`):** Worker pools with DB-backed task resumption, explicit state transitions, exponential backoff retries (`CriticalErr` bypasses retry), and timeouts:
  - Master: `ThumbQueue`, `MediaMetaQueue`, `IoIntenseQueue`, `RemoteDownloadQueue`, `EntityRecycleQueue`.
  - Slave: `SlaveQueue`, `ThumbQueue`.
- **Cluster (`pkg/cluster/`):** Capability-slotted weighted smooth round-robin `NodePool` for dispatching archive/extract and remote download tasks to slave nodes over HMAC-signed `/api/v4/slave` RPCs.
- **Auth (`pkg/auth/`):**
  - HS256 JWT access & refresh tokens with `StateHash` (invalidated on email/password/siteID changes), KV revocation list (`jwt_revoke_<rootTokenID>`), and OAuth2 scope checks (`*.Write` implies `*.Read`).
  - HMAC signatures for slave RPC, entity content URLs, and archive downloads.
- **Thumbnails (`pkg/thumb/pipeline.go`):** Priority-ordered chain (`builtin`, `ffmpeg`, `vips`, `libreoffice`, `music`, `libraw`) with pass-through and intermediate local file chaining.
- **Media Metadata (`pkg/mediameta/extractor.go`):** EXIF, music tags, `ffprobe`, and Mapbox geocoding.
- **Full-Text Search (`pkg/searcher/`):** Apache Tika text extraction + Meilisearch chunked indexing.
- **SSRF Protection (`pkg/request/ssrf.go`):** `ValidateExternalURL` blocks loopback, private, CGNAT (`100.64.0.0/10`), link-local / cloud metadata (`169.254.169.254`), and disallowed schemes (including magnet `tr=`/`ws=`/`xs=`/`as=` trackers), with per-node `URLValidationSetting` allowlists.
- **WebDAV & WOPI:** WebDAV mounted at `/dav` (`pkg/webdav/`); WOPI endpoints at `/api/v4/file/wopi/...` (`pkg/wopi/`).

---

## 8. API Route Groups (`routers/router.go`)

- **Public / Short:** `/f/:id/:name`, `/f/d/:id/:name`, `/s/:id[/:password]`, `/manifest.json`, `/api/v4/site/*`, `/api/v4/callback/*`
- **Auth & OAuth:** `/api/v4/session/token/*`, `/api/v4/session/oauth/*`, `/api/v4/session/authn/*`, `/api/v4/user/*`
- **Files & Workflows:** `/api/v4/file/*`, `/api/v4/workflow/*`, `/api/v4/share/*`
- **WebDAV & Devices:** `/api/v4/devices/dav/*`, `/dav/*`
- **Admin:** `/api/v4/admin/{summary,settings,group,tool,queue,policy,node,oauthClient,user,file,entity,share}/*`
- **Slave RPC:** `/api/v4/slave/{ping,upload,file,download,task,credential,statelessUpload}/*`

---

## 9. Testing

Run Go unit and integration tests across the repository:
```bash
go test ./...
```
Key test suites exist in `inventory/`, `middleware/`, `pkg/filemanager/fs/dbfs/`, `pkg/filemanager/driver/s3/`, `pkg/filemanager/workflows/`, `pkg/request/`, `pkg/webdav/`, `pkg/wopi/`, `routers/`, and `service/`.
