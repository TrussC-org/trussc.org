#!/bin/bash
# スクショ撮影→サムネイル生成（WebP）→R2アップロード
# 使い方: ./screenshot.sh [sample1] [sample2] ... [--all] [--dry-run]
# 注意: ネイティブビルド済みである必要がある。WebP にするので cwebp が要る（brew install webp）
#
# --dry-run        撮って縮めるだけで、R2 には上げない（/tmp/trussc-samples/thumbs/ に残る）
# THUMB_WIDTH      サムネイルの幅（既定 480。一覧では 280px 前後で表示するので Retina でも足りる）
# THUMB_QUALITY    WebP の品質（既定 82）
# SHOT_DELAY       アプリが応答してから撮るまでの秒数（既定 1.5）
# STAGE_DIR=<dir>  R2 には上げず、<dir>/thumbs/{type}/{group}/{name}.webp に置く
# examples.json の item に "screenshotDelay": 秒 を書くと、その example だけ待ち時間を変えられる
# "screenshotMouse": [x, y] を書くと、撮る前にマウスをウィンドウ内のその位置（px）へ動かす
# "screenshotClick": 秒 を書くと、待ったあと screenshotMouse の位置をクリックして、その秒数だけ待ってから撮る
# "screenshotDrag": [x, y, dx, dy] を書くと、起動の 1 秒後に (x, y) から (x+dx, y+dy) まで左ボタンでドラッグしてから、待って撮る
# "screenshotWindow": 番号 を書くと、そのウィンドウを撮る（ウィンドウを複数開く example は指定が必須）

set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
source "$SCRIPT_DIR/common.sh"

# examples.json path
EXAMPLES_JSON="$SCRIPT_DIR/../examples/examples.json"

# Get sample info from examples.json
# Args:
#   $1 sample basename (e.g. "example-basic")
#   $2 (optional) addon hint to disambiguate when name is duplicated
# Returns: type|group (e.g., "examples|graphics" or "addons|tcxBox2d")
get_sample_info() {
    local name="$1"
    local addon_hint="${2:-}"
    if [[ ! -f "$EXAMPLES_JSON" ]]; then
        echo ""
        return
    fi

    # Addon-disambiguated lookup
    if [[ -n "$addon_hint" ]]; then
        local result=$(jq -r --arg name "$name" --arg addon "$addon_hint" '
            .addons | to_entries[] |
            select(.key == $addon) |
            select(.value.items[]? | .name == $name) |
            "addons|" + .key
        ' "$EXAMPLES_JSON" | head -1)
        echo "$result"
        return
    fi

    # Search in examples
    local result=$(jq -r --arg name "$name" '
        .examples | to_entries[] |
        select(.value.items[]? | .name == $name) |
        "examples|" + .key
    ' "$EXAMPLES_JSON" | head -1)

    if [[ -n "$result" ]]; then
        echo "$result"
        return
    fi

    # Search in addons
    result=$(jq -r --arg name "$name" '
        .addons | to_entries[] |
        select(.value.items[]? | .name == $name) |
        "addons|" + .key
    ' "$EXAMPLES_JSON" | head -1)

    echo "$result"
}

# Check if auto screenshot is enabled for a sample
# Args:
#   $1 sample basename
#   $2 (optional) addon hint
is_auto_screenshot_enabled() {
    local name="$1"
    local addon_hint="${2:-}"
    if [[ ! -f "$EXAMPLES_JSON" ]]; then
        return 0
    fi

    if [[ -n "$addon_hint" ]]; then
        local val=$(jq -r --arg name "$name" --arg addon "$addon_hint" '
            .addons | to_entries[] |
            select(.key == $addon) | .value.items[]? |
            select(.name == $name) | .autoScreenshot
        ' "$EXAMPLES_JSON" | head -1)
        if [[ "$val" == "false" ]]; then
            return 1
        fi
        return 0
    fi

    # Check in examples
    local val=$(jq -r --arg name "$name" '
        .examples[]?.items[]? | select(.name == $name) | .autoScreenshot
    ' "$EXAMPLES_JSON" | head -1)

    if [[ "$val" == "false" ]]; then
        return 1
    fi

    # Check in addons
    val=$(jq -r --arg name "$name" '
        .addons[]?.items[]? | select(.name == $name) | .autoScreenshot
    ' "$EXAMPLES_JSON" | head -1)

    if [[ "$val" == "false" ]]; then
        return 1
    fi

    return 0
}

# One field of a sample's item in examples.json (empty if not set; arrays come out as "a b")
# Args:
#   $1 sample basename
#   $2 addon hint, or ""
#   $3 field name
get_item_field() {
    local name="$1"
    local addon_hint="$2"
    local field="$3"
    [[ -f "$EXAMPLES_JSON" ]] || return 0
    jq -r --arg name "$name" --arg addon "$addon_hint" --arg field "$field" '
        (if $addon != "" then [.addons[$addon].items[]?] else [.examples[]?.items[]?, .addons[]?.items[]?] end)
        | map(select(.name == $name)) | .[0][$field] // empty
        | if type == "array" then join(" ") else . end
    ' "$EXAMPLES_JSON"
}

# Shrink $1 to the PNG $2, THUMB_WIDTH wide, keeping the aspect ratio. Never enlarges.
shrink_png() {
    local src="$1" out="$2"
    if command -v sips >/dev/null 2>&1; then
        local w=$(sips -g pixelWidth "$src" 2>/dev/null | awk '/pixelWidth/ {print $2}')
        if [[ -n "$w" && "$w" -le "$THUMB_WIDTH" ]]; then
            cp "$src" "$out"
        else
            sips --resampleWidth "$THUMB_WIDTH" "$src" --out "$out" >/dev/null 2>&1
        fi
    elif command -v magick >/dev/null 2>&1; then
        magick "$src" -resize "${THUMB_WIDTH}x>" "$out"
    elif command -v convert >/dev/null 2>&1; then
        convert "$src" -resize "${THUMB_WIDTH}x>" "$out"
    else
        return 1
    fi
}

# $1 (PNG) -> $2 (WebP), shrunk to THUMB_WIDTH
make_thumb() {
    local src="$1" out="$2" small="${2%.webp}_small.png"
    shrink_png "$src" "$small" || cp "$src" "$small"
    cwebp -quiet -q "$THUMB_QUALITY" "$small" -o "$out"
    local ok=$?
    rm -f "$small"
    return $ok
}

THUMB_WIDTH="${THUMB_WIDTH:-480}"
THUMB_QUALITY="${THUMB_QUALITY:-82}"
SHOT_DELAY="${SHOT_DELAY:-1.5}"

# --dry-run is ours; the rest goes to parse_samples
dry_run=false
args=()
for arg in "$@"; do
    if [[ "$arg" == "--dry-run" ]]; then dry_run=true; else args+=("$arg"); fi
done
set -- "${args[@]}"

if [[ $# -eq 0 ]]; then
    echo "使い方: $0 [sample1] [sample2] ... [--all] [--dry-run]"
    echo "例: $0 graphicsExample colorExample"
    echo "例: $0 --all"
    exit 1
fi

if ! command -v cwebp >/dev/null 2>&1; then
    log_error "cwebp が見つかりません（macOS: brew install webp）"
    exit 1
fi

samples=($(parse_samples "$@"))

if [[ ${#samples[@]} -eq 0 ]]; then
    log_error "サンプルが指定されていません"
    exit 1
fi

# サムネイルディレクトリ
mkdir -p "$SAMPLES_DIR/thumbs"

log_info "スクショ対象: ${samples[*]}"

success_count=0
fail_count=0

for sample_input in "${samples[@]}"; do
    # Allow "addon/name" form to disambiguate duplicate sample names
    sample=$(sample_basename "$sample_input")
    addon_hint=$(sample_addon_hint "$sample_input")

    # Check if auto screenshot is disabled in examples.json
    if ! is_auto_screenshot_enabled "$sample" "$addon_hint"; then
        log_warn "$sample_input: 自動スクショ無効（autoScreenshot: false）"
        continue
    fi

    # Get sample type and group from examples.json
    sample_info=$(get_sample_info "$sample" "$addon_hint")
    if [[ -z "$sample_info" ]]; then
        log_warn "$sample_input: examples.jsonに登録されていません"
        fail_count=$((fail_count + 1))
        continue
    fi

    sample_type="${sample_info%%|*}"
    sample_group="${sample_info##*|}"

    sample_dir=$(resolve_sample_dir "$sample_input")

    if [[ -z "$sample_dir" ]]; then
        log_error "$sample: ディレクトリが見つかりません"
        fail_count=$((fail_count + 1))
        continue
    fi

    # 実行ファイルを探す
    bin_dir="$sample_dir/bin"
    app_path=""

    if [[ -d "$bin_dir/${sample}.app" ]]; then
        app_path="$bin_dir/${sample}.app/Contents/MacOS/$sample"
    elif [[ -f "$bin_dir/$sample" ]]; then
        app_path="$bin_dir/$sample"
    fi

    if [[ -z "$app_path" || ! -x "$app_path" ]]; then
        log_error "$sample: 実行ファイルが見つかりません（先にビルドしてください）"
        fail_count=$((fail_count + 1))
        continue
    fi

    log_info "$sample: スクショ撮影中... ($sample_type/$sample_group)"

    # Local paths
    local_dir="$SAMPLES_DIR/thumbs/$sample_type/$sample_group"
    mkdir -p "$local_dir"
    screenshot_path="$local_dir/${sample}.png"
    thumb_path="$local_dir/${sample}_thumb.webp"

    delay=$(get_item_field "$sample" "$addon_hint" screenshotDelay)
    mouse=($(get_item_field "$sample" "$addon_hint" screenshotMouse))
    drag=($(get_item_field "$sample" "$addon_hint" screenshotDrag))
    click_wait=$(get_item_field "$sample" "$addon_hint" screenshotClick)
    shot_window=$(get_item_field "$sample" "$addon_hint" screenshotWindow)
    window_arg="${shot_window:+,\"window\":$shot_window}"
    delay="${delay:-$SHOT_DELAY}"
    rm -f "$screenshot_path" "$thumb_path"    # a failed shot must not reuse the last run's file

    # MCP port (毎サンプルでランダム化、前回プロセスの残骸との衝突を避ける)
    mcp_port=$((8700 + RANDOM % 100))

    # アプリを起動し MCP HTTP 経由でスクショを撮る
    (
        cd "$sample_dir"
        export TRUSSC_MCP=1
        export TRUSSC_MCP_PORT=$mcp_port
        "$app_path" >/dev/null 2>&1 &
        app_pid=$!

        # HTTP サーバの立ち上がり待ち: initialize が通るまで（最大 10 秒）
        for _ in $(seq 1 20); do
            sleep 0.5
            if curl -s -f --max-time 2 -X POST "http://localhost:${mcp_port}/mcp" \
                -H "Content-Type: application/json" \
                -d '{"jsonrpc":"2.0","method":"initialize","id":1,"params":{}}' >/dev/null 2>&1; then
                break
            fi
        done

        # マウスに反応する example は、撮る前にマウスを置く（screenshotMouse）
        if [[ ${#mouse[@]} -eq 2 ]]; then
            curl -s --max-time 5 -X POST "http://localhost:${mcp_port}/mcp" \
                -H "Content-Type: application/json" \
                -d "{\"jsonrpc\":\"2.0\",\"method\":\"tools/call\",\"id\":3,\"params\":{\"name\":\"tc_mouse_move\",\"arguments\":{\"x\":${mouse[0]},\"y\":${mouse[1]}${window_arg}}}}" >/dev/null || true
        fi

        # カメラを回す example などは、撮る前にドラッグする（screenshotDrag）: 押す、10 段階で動かす、離す
        if [[ ${#drag[@]} -eq 4 ]]; then
            mcp_call() {
                curl -s --max-time 5 -X POST "http://localhost:${mcp_port}/mcp" \
                    -H "Content-Type: application/json" \
                    -d "{\"jsonrpc\":\"2.0\",\"method\":\"tools/call\",\"id\":5,\"params\":{\"name\":\"$1\",\"arguments\":{\"x\":$2,\"y\":$3,\"button\":0${window_arg}}}}" >/dev/null || true
            }
            sleep 1
            mcp_call tc_mouse_press "${drag[0]}" "${drag[1]}"
            for step in 1 2 3 4 5 6 7 8 9 10; do
                mcp_call tc_mouse_move "$((drag[0] + drag[2] * step / 10))" "$((drag[1] + drag[3] * step / 10))"
                sleep 0.03
            done
            mcp_call tc_mouse_release "$((drag[0] + drag[2]))" "$((drag[1] + drag[3]))"
        fi

        # 絵が出そろうまで待つ（既定 SHOT_DELAY、example ごとに screenshotDelay）
        sleep "$delay"

        # クリックに反応する example は、撮る直前にクリックして少し待つ（screenshotClick）
        if [[ -n "$click_wait" && ${#mouse[@]} -eq 2 ]]; then
            curl -s --max-time 5 -X POST "http://localhost:${mcp_port}/mcp" \
                -H "Content-Type: application/json" \
                -d "{\"jsonrpc\":\"2.0\",\"method\":\"tools/call\",\"id\":4,\"params\":{\"name\":\"tc_mouse_click\",\"arguments\":{\"x\":${mouse[0]},\"y\":${mouse[1]}${window_arg}}}}" >/dev/null || true
            sleep "$click_wait"
        fi

        # save_screenshot (path に特殊文字が無い前提)
        curl -s --max-time 10 -X POST "http://localhost:${mcp_port}/mcp" \
            -H "Content-Type: application/json" \
            -d "{\"jsonrpc\":\"2.0\",\"method\":\"tools/call\",\"id\":2,\"params\":{\"name\":\"tc_save_screenshot\",\"arguments\":{\"path\":\"$screenshot_path\"${window_arg}}}}" >/dev/null || true

        sleep 0.5

        # 終了 (強制kill で確実に止める。ポート解放まで少し待つ)
        kill -9 $app_pid 2>/dev/null || true
        wait $app_pid 2>/dev/null || true
        sleep 0.3
    )

    if [[ -f "$screenshot_path" ]]; then
        # サムネイル生成（WebP、幅 THUMB_WIDTH、アスペクト比維持、拡大はしない）
        if ! make_thumb "$screenshot_path" "$thumb_path"; then
            log_error "$sample: WebP にできませんでした"
            fail_count=$((fail_count + 1))
            continue
        fi

        if $dry_run; then
            log_success "$sample: 撮影のみ ($thumb_path, ${delay}s)"
            success_count=$((success_count + 1))
            continue
        fi

        # R2にアップロード (thumbs/{type}/{group}/{name}.webp)
        r2_path="thumbs/$sample_type/$sample_group/${sample}.webp"

        # STAGE_DIR: R2 には上げず、R2 のキーと同じ並びでそのフォルダーに置く（後でまとめて上げる用）
        if [[ -n "${STAGE_DIR:-}" ]]; then
            mkdir -p "$STAGE_DIR/$(dirname "$r2_path")"
            cp "$thumb_path" "$STAGE_DIR/$r2_path"
            log_success "$sample: 置きました ($STAGE_DIR/$r2_path)"
            success_count=$((success_count + 1))
            continue
        fi
        log_info "$sample: R2にアップロード ($r2_path)..."
        if wrangler r2 object put "$WASM_BUCKET/$r2_path" --file "$thumb_path" --content-type image/webp --cache-control "public, max-age=604800" --remote >/dev/null 2>&1; then
            log_success "$sample: スクショ完了"
            success_count=$((success_count + 1))
        else
            log_error "$sample: R2アップロード失敗"
            fail_count=$((fail_count + 1))
        fi
    else
        log_error "$sample: スクショ撮影失敗"
        fail_count=$((fail_count + 1))
    fi
done

echo ""
log_info "完了: 成功 $success_count, 失敗 $fail_count"
