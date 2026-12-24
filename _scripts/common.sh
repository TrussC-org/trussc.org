#!/bin/bash
# 共通関数・設定

# パス設定
# TRUSSC_ROOT: the framework checkout these scripts build examples from.
# Resolved relative to this repository, since the two are cloned side by side —
# the previous default was one machine's absolute path (a Nextcloud sync copy),
# which by now is a stale, git-less snapshot on that machine and absent on every
# other. Set TRUSSC_ROOT to override.
_SITE_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TRUSSC_ROOT="${TRUSSC_ROOT:-$_SITE_ROOT/../TrussC}"
if [[ ! -d "$TRUSSC_ROOT/examples" ]]; then
    echo "ERROR: TRUSSC_ROOT does not look like a TrussC checkout: $TRUSSC_ROOT" >&2
    echo "       expected a sibling of $_SITE_ROOT, or set TRUSSC_ROOT explicitly." >&2
    exit 1
fi
EXAMPLES_DIR="$TRUSSC_ROOT/examples"
ADDONS_DIR="$TRUSSC_ROOT/addons"
SAMPLES_DIR="/tmp/trussc-samples"
WASM_BUCKET="trussc-wasm"
# Uploaded web files revalidate on every load, so a re-upload never pairs a new
# .wasm with a cached older .js (or the reverse) at the edge or in the browser.
WEB_CACHE_CONTROL="no-cache"
# R2 access key for uploads: an "Object Read & Write" R2 API token limited to
# $WASM_BUCKET. A bucket-scoped token works only through the S3-compatible API,
# so uploads go through the aws CLI, not wrangler. The file holds:
#   AWS_ACCESS_KEY_ID=...
#   AWS_SECRET_ACCESS_KEY=...
#   AWS_DEFAULT_REGION=auto
#   R2_ENDPOINT=https://<account id>.r2.cloudflarestorage.com
R2_ENV_FILE="${R2_ENV_FILE:-$HOME/.config/trussc.org/cf-r2}"

# trusscli: TRUSSCLI_BIN if set, else the one built in the framework checkout
# (tools/bin/trusscli since the Hub app; trusscli.app before it), else the one on PATH.
find_trusscli() {
    local candidate
    for candidate in "${TRUSSCLI_BIN:-}" \
        "$TRUSSC_ROOT/tools/bin/trusscli" \
        "$TRUSSC_ROOT/tools/bin/trusscli.app/Contents/MacOS/trusscli"; do
        if [[ -n "$candidate" && -x "$candidate" && ! -d "$candidate" ]]; then
            echo "$candidate"
            return 0
        fi
    done
    command -v trusscli
}

# サンプル名からディレクトリパスを取得
# 戻り値: フルパス、見つからなければ空文字
find_sample_dir() {
    local name="$1"

    # examples/{category}/{name} を検索
    for category_dir in "$EXAMPLES_DIR"/*/; do
        if [[ -d "$category_dir$name" ]]; then
            echo "$category_dir$name"
            return 0
        fi
    done

    # addons/{addon}/{name} を検索
    for addon_dir in "$ADDONS_DIR"/*/; do
        if [[ -d "$addon_dir$name" ]]; then
            echo "$addon_dir$name"
            return 0
        fi
    done

    return 1
}

# 引数を解決してサンプルディレクトリを取得
# - "name"          : 既存の find_sample_dir で検索（最初にヒットしたものを返す）
# - "addon/name"    : addons/<addon>/<name> を直接指定（重複名の対策）
resolve_sample_dir() {
    local input="$1"
    if [[ "$input" == */* ]]; then
        local full_path="$ADDONS_DIR/$input"
        if [[ -d "$full_path" ]]; then
            echo "$full_path"
            return 0
        fi
        return 1
    fi
    find_sample_dir "$input"
}

# 入力からサンプルのベース名（basename）を取り出す
sample_basename() {
    basename "$1"
}

# 入力から addon ヒント（含まれていれば addon 名、なければ空）を返す
sample_addon_hint() {
    local input="$1"
    if [[ "$input" == */* ]]; then
        dirname "$input"
    else
        echo ""
    fi
}

# サンプルのカテゴリを取得
get_sample_category() {
    local sample_dir="$1"
    local parent=$(dirname "$sample_dir")
    local category=$(basename "$parent")

    case "$category" in
        3d|graphics|sound|video|input_output|communication|utils|threads|windowing|tools|events|gui|math|network|node|animation|ImGui|templates)
            echo "$category"
            ;;
        *)
            echo ""
            ;;
    esac
}

# サンプルのアドオン名を取得
get_sample_addon() {
    local sample_dir="$1"

    if [[ "$sample_dir" == *"/addons/"* ]]; then
        local parent=$(dirname "$sample_dir")
        basename "$parent"
    else
        echo ""
    fi
}

# 全サンプルのリストを取得
get_all_samples() {
    local samples=()

    # examples
    for category_dir in "$EXAMPLES_DIR"/*/; do
        for sample_dir in "$category_dir"*/; do
            if [[ -d "$sample_dir" && -f "$sample_dir/CMakeLists.txt" ]]; then
                samples+=("$(basename "$sample_dir")")
            fi
        done
    done

    # addons: "<addon>/<name>", so each sample builds from its own addon's
    # directory (many addons share names such as example-basic)
    for addon_dir in "$ADDONS_DIR"/*/; do
        for sample_dir in "$addon_dir"*/; do
            if [[ -d "$sample_dir" && -f "$sample_dir/CMakeLists.txt" ]]; then
                samples+=("$(basename "$addon_dir")/$(basename "$sample_dir")")
            fi
        done
    done

    echo "${samples[@]}"
}

# 引数をパースしてサンプルリストを返す
# --all があれば全サンプル、なければ指定されたサンプル
parse_samples() {
    local samples=()
    local all_flag=false

    for arg in "$@"; do
        if [[ "$arg" == "--all" ]]; then
            all_flag=true
        else
            samples+=("$arg")
        fi
    done

    if $all_flag; then
        get_all_samples
    else
        echo "${samples[@]}"
    fi
}

# ログ出力
log_info() {
    echo -e "\033[36m[INFO]\033[0m $1"
}

log_success() {
    echo -e "\033[32m[OK]\033[0m $1"
}

log_error() {
    echo -e "\033[31m[ERROR]\033[0m $1"
}

log_warn() {
    echo -e "\033[33m[WARN]\033[0m $1"
}

# Fail before a long build when an upload could not work.
r2_check() {
    if [[ ! -r "$R2_ENV_FILE" ]]; then
        log_error "R2 key file not found: $R2_ENV_FILE (see _dev/wasm-notes.md)"
        return 1
    fi
    if ! command -v aws >/dev/null; then
        log_error "aws CLI not found; uploads to R2 use 'aws s3 cp'"
        return 1
    fi
}

# r2_put <key> <file> <content-type> <cache-control>
# Uploads one file to $WASM_BUCKET. The key file is read in a subshell so the
# credentials do not reach the builds these scripts run. Errors from aws are
# shown: a 403 here usually means the token's IP filter or bucket list.
r2_put() {
    local key="$1" file="$2" content_type="$3" cache_control="$4"
    r2_check || return 1
    (
        set -a
        # shellcheck disable=SC1090
        source "$R2_ENV_FILE"
        set +a
        # aws CLI 2.23+ adds CRC checksums by default; send them only when required.
        export AWS_REQUEST_CHECKSUM_CALCULATION=when_required
        export AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
        aws s3 cp "$file" "s3://$WASM_BUCKET/$key" \
            --endpoint-url "$R2_ENDPOINT" \
            --content-type "$content_type" \
            --cache-control "$cache_control" \
            --only-show-errors
    )
}
