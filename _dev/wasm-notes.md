# WASM/Emscripten 開発メモ

このファイルはサイト運用時のトラブルシューティング用メモ。
`_dev/` ディレクトリはGitHub Pagesで公開されない。

---

## 1. Emscripten と std::mutex の問題

### 症状
WASMがロード時に以下のエラーで失敗する：
```
WebAssembly.instantiate(): Import #0 "env": module is not an object or function
```

### 原因
Emscriptenのデフォルトビルドはシングルスレッド（pthreadなし）。
`std::mutex` や `std::recursive_mutex` を使うコードをincludeすると、
pthreadシンボルが必要になりWASMインスタンス化に失敗する。

### 解決策
`trussc/include/tc/events/tcEvent.h` で `TC_MUTEX` マクロを定義：
- Emscriptenシングルスレッド時: `NullMutex`（no-op）
- それ以外: `std::recursive_mutex`

スレッド機能が必要な場合は `-pthread` フラグでビルド。

### 影響を受けるモジュール
- `tcLog.h` - tcEvent.hをincludeするため間接的に影響
- `tcThread.h`, `tcThreadChannel.h` - Web非対応（webSupported: false）
- `tcTcpClient`, `tcTcpServer`, `tcUdpSocket` - Web非対応

---

## 2. iframe内でのマイク・カメラ権限

### 構成
- 親ページ: `trussc.org/examples/player.html` (GitHub Pages)
- iframe: `wasm.trussc.org/wasm/*.html` (Cloudflare R2)

### 必要な設定

#### player.html の iframe 属性
```html
<iframe allow="autoplay; fullscreen; microphone; camera" ...>
```

#### Cloudflare Transform Rules（親ページ用）
cross-origin iframeでマイク/カメラを使うには、親ページに
`Permissions-Policy` ヘッダーが必要。

Cloudflare Dashboard で設定：
1. Rules → Transform Rules → Modify Response Header
2. 新規ルール作成：
   - When: URI Path contains `/examples/`
   - Then: Add header
     - Name: `Permissions-Policy`
     - Value: `microphone=(self "https://wasm.trussc.org"), camera=(self "https://wasm.trussc.org")`

#### 確認方法
```bash
curl -sI https://trussc.org/examples/player.html | grep -i permissions
```

### 注意
- GitHub Pagesは直接カスタムヘッダーを設定できない
- Cloudflareがプロキシとして前にいるので、Transform Rulesで追加可能

---

## 3. R2 へのアップロード用の key

`_scripts/build_web.sh`、`screenshot.sh`、`fix_content_types.sh` は `aws s3 cp` で `trussc-wasm` に上げる（`common.sh` の `r2_put`）。wrangler の login は使わない。

key は Cloudflare dashboard の R2 → Manage API Tokens で作る：
- Permissions: **Object Read & Write**
- **Apply to specific buckets only** → `trussc-wasm`
- 必要なら Client IP Address Filtering（IPv6 は /64 で入れる）

bucket を絞った token は S3 互換 API でしか通らない（wrangler が使う REST API では 403）。

置き場所は `~/.config/trussc.org/cf-r2`（`chmod 600`。別の場所なら `R2_ENV_FILE` で指定）：
```
AWS_ACCESS_KEY_ID=<Access Key ID>
AWS_SECRET_ACCESS_KEY=<Secret Access Key>
AWS_DEFAULT_REGION=auto
R2_ENDPOINT=https://<account id>.r2.cloudflarestorage.com
```

確認（一覧が出れば OK）：
```bash
( set -a; . ~/.config/trussc.org/cf-r2; set +a; aws s3 ls s3://trussc-wasm/ --endpoint-url "$R2_ENDPOINT" )
```

---

## 4. R2 CORS設定

下の `wrangler r2 bucket cors` は bucket の設定を変える操作で、上の key ではできない。dashboard（R2 → bucket → Settings → CORS Policy）でやるか、その時だけ `wrangler login` する。

`wasm.trussc.org` のCORS設定：
```bash
wrangler r2 bucket cors list trussc-wasm --remote
```

必要に応じて更新：
```json
{
  "rules": [
    {
      "allowed_origins": ["https://trussc.org", "https://www.trussc.org"],
      "allowed_methods": ["GET", "HEAD"],
      "allowed_headers": ["*"],
      "max_age_seconds": 3600
    }
  ]
}
```

---

## 5. Web非対応サンプル

`uploadsamples.sh` の `WEB_UNSUPPORTED_SAMPLES` 配列で管理：
- tcpExample
- udpExample
- videoPlayerExample（ネイティブ版）
- threadExample
- threadChannelExample
- consoleExample
- screenshotExample

これらは `samples.json` に `"webSupported": false` が自動付与される。
