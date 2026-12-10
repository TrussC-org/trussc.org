#!/bin/bash
# ネイティブビルド
# 使い方: ./build.sh [sample1] [sample2] ... [--all]

set -e
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
source "$SCRIPT_DIR/common.sh"

# trusscli from the framework checkout (see find_trusscli in common.sh)
TRUSSC_REPO_DIR="$TRUSSC_ROOT"
TRUSSCLI_BIN="$(find_trusscli || true)"

if [ -z "$TRUSSCLI_BIN" ]; then
    log_error "trusscli not found in $TRUSSC_ROOT/tools/bin or on PATH"
    log_error "Please build trusscli first: ./tools/build_mac.command"
    exit 1
fi

if [[ $# -eq 0 ]]; then
    echo "使い方: $0 [sample1] [sample2] ... [--all]"
    echo "例: $0 graphicsExample colorExample"
    echo "例: $0 --all"
    exit 1
fi

samples=($(parse_samples "$@"))

if [[ ${#samples[@]} -eq 0 ]]; then
    log_error "サンプルが指定されていません"
    exit 1
fi

log_info "ビルド対象: ${samples[*]}"

success_count=0
fail_count=0

for sample_input in "${samples[@]}"; do
    sample=$(sample_basename "$sample_input")
    sample_dir=$(resolve_sample_dir "$sample_input")

    if [[ -z "$sample_dir" ]]; then
        log_error "$sample_input: ディレクトリが見つかりません"
        fail_count=$((fail_count + 1))
        continue
    fi

    log_info "$sample: プロジェクト更新..."
    if ! "$TRUSSCLI_BIN" update -p "$sample_dir" --tc-root "$TRUSSC_REPO_DIR"; then
        log_error "$sample: プロジェクト更新失敗"
        fail_count=$((fail_count + 1))
        continue
    fi

    log_info "$sample: ビルド開始..."

    cd "$sample_dir"
    
    # Clean build (optional, but safer)
    rm -rf build-macos

    # This native build only feeds screenshot.sh, which needs tc_save_screenshot.
    # Since v0.8 that tool requires an MCP grant; a dev build (TRUSSC_MCP_DEV=ON)
    # grants it without touching the example's code. Web builds are unaffected.
    if cmake --preset macos -DTRUSSC_MCP_DEV=ON && cmake --build --preset macos; then
        log_success "$sample: ビルド完了"
        success_count=$((success_count + 1))
    else
        log_error "$sample: ビルド失敗"
        fail_count=$((fail_count + 1))
    fi
done

echo ""
log_info "完了: 成功 $success_count, 失敗 $fail_count"
