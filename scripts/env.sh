#!/usr/bin/env bash
# =============================================================================
# scripts/env.sh — MAIsland Studio（万事岛）工作区环境封装
# -----------------------------------------------------------------------------
# 用途：把 Node / pnpm / 缓存 / 临时目录 / pnpm store / Playwright 浏览器目录
#       全部收拢到项目工作区内，使开发环境在本机不自带 node、npm、Docker、
#       Chrome、PostgreSQL 的前提下依然可复现。
#
# 用法（必须在项目根目录，或任意目录但脚本可被定位）：
#     source scripts/env.sh
#
# 兼容：bash 与 zsh（本机默认 shell 为 zsh，两者都必须可用）。
#
# 边界：
#   - 只修改【当前 shell 会话】的环境变量与函数，不写入任何用户级/系统级配置。
#   - 不修改 ~/.zshrc、~/.bashrc、~/.npmrc、~/.gitconfig。
#   - 不安装任何东西。
#
# 版本来源：M0-1 / M0-2 实测（Node v24.21.0，pnpm 11.28.5）。
# 决策依据：03_DECISION_LOG.md D-002（运行时）与 D-007（目录内聚）。
# =============================================================================

# -----------------------------------------------------------------------------
# 0. 前置检查：必须被 source，而不是被直接执行
# -----------------------------------------------------------------------------
_maisland_sourced=0
if [ -n "${BASH_SOURCE:-}" ]; then
  if [ "${BASH_SOURCE[0]}" != "$0" ]; then _maisland_sourced=1; fi
elif [ -n "${ZSH_VERSION:-}" ]; then
  case "${ZSH_EVAL_CONTEXT:-}" in
    *:file*) _maisland_sourced=1 ;;
  esac
fi

if [ "$_maisland_sourced" -ne 1 ]; then
  printf '[env.sh] 错误：本脚本必须通过 source 加载。\n' >&2
  printf '[env.sh]       正确用法：cd <项目根目录> && source scripts/env.sh\n' >&2
  exit 1
fi

_maisland_err()  { printf '[env.sh] 错误：%s\n' "$1" >&2; }
_maisland_warn() { printf '[env.sh] 警告：%s\n' "$1" >&2; }

# -----------------------------------------------------------------------------
# 1. 定位项目根目录（支持 bash / zsh，且支持从任意目录 source）
# -----------------------------------------------------------------------------
_maisland_self=''
if [ -n "${BASH_SOURCE:-}" ]; then
  _maisland_self="${BASH_SOURCE[0]}"
elif [ -n "${ZSH_VERSION:-}" ]; then
  # zsh 中取当前被 source 的文件路径；用 eval 避免 bash 解析该语法时报错
  eval '_maisland_self="${(%):-%x}"'
fi

_maisland_root=''
if [ -n "$_maisland_self" ]; then
  _maisland_dir=$(cd "$(dirname "$_maisland_self")" 2>/dev/null && pwd)
  if [ -n "$_maisland_dir" ] && [ -f "$_maisland_dir/env.sh" ]; then
    _maisland_root=$(cd "$_maisland_dir/.." && pwd)
  fi
fi
# 回退：按约定从项目根目录调用时，$PWD 即为根目录
if [ -z "$_maisland_root" ] && [ -f "$PWD/scripts/env.sh" ]; then
  _maisland_root="$PWD"
fi
if [ -z "$_maisland_root" ] || [ ! -d "$_maisland_root/scripts" ]; then
  _maisland_err "无法定位项目根目录。请在项目根目录执行：source scripts/env.sh"
  unset _maisland_self _maisland_dir _maisland_root _maisland_sourced
  return 1
fi
export MAISLAND_ROOT="$_maisland_root"

# -----------------------------------------------------------------------------
# 2. 运行时定位（M0-1 / M0-2 实测的绝对路径；可通过环境变量覆盖）
# -----------------------------------------------------------------------------
MAISLAND_RUNTIME_HOME="${MAISLAND_RUNTIME_HOME:-$HOME/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies}"
export MAISLAND_NODE_BIN="${MAISLAND_NODE_BIN:-$MAISLAND_RUNTIME_HOME/node/bin}"
export MAISLAND_NODE="${MAISLAND_NODE:-$MAISLAND_NODE_BIN/node}"
export MAISLAND_PNPM_JS="${MAISLAND_PNPM_JS:-$MAISLAND_RUNTIME_HOME/pnpm/bin/pnpm.mjs}"

if [ ! -x "$MAISLAND_NODE" ]; then
  _maisland_err "Node 不存在或不可执行：$MAISLAND_NODE"
  _maisland_err "本机 Node 由 DSH 内置运行时提供；如路径已变更，请设置 MAISLAND_RUNTIME_HOME。"
  unset _maisland_self _maisland_dir _maisland_root _maisland_sourced
  return 1
fi
if [ ! -f "$MAISLAND_PNPM_JS" ]; then
  _maisland_err "pnpm 入口不存在：$MAISLAND_PNPM_JS"
  _maisland_err "如路径已变更，请设置 MAISLAND_RUNTIME_HOME 或 MAISLAND_PNPM_JS。"
  unset _maisland_self _maisland_dir _maisland_root _maisland_sourced
  return 1
fi

# -----------------------------------------------------------------------------
# 3. 工作区内部目录（全部位于项目内；缺失时自动补齐）
# -----------------------------------------------------------------------------
for _maisland_sub in .pnpm-store .pnpm-cache .cache/ms-playwright .cache/pip .tmp .data; do
  mkdir -p "$MAISLAND_ROOT/$_maisland_sub" 2>/dev/null || \
    _maisland_warn "无法创建目录：$MAISLAND_ROOT/$_maisland_sub"
done
unset _maisland_sub

# -----------------------------------------------------------------------------
# 4. 环境变量（全部指向工作区，绝不指向用户目录）
# -----------------------------------------------------------------------------
# 4.1 PATH：仅在本 shell 会话前置 Node 目录，不写任何 shell 配置文件
case ":$PATH:" in
  *":$MAISLAND_NODE_BIN:"*) : ;;
  *) PATH="$MAISLAND_NODE_BIN:$PATH" ;;
esac
export PATH

# 4.2 pnpm：store 与 cache 全部内聚
#     注意（实测）：PNPM_HOME 的优先级高于 npm_config_store_dir —— 若同时设置，
#     store 会被静默改写为 $PNPM_HOME/store。本项目不做全局安装，因此【故意不设
#     PNPM_HOME】，让 npm_config_store_dir 成为唯一权威来源。
export npm_config_store_dir="$MAISLAND_ROOT/.pnpm-store"
export npm_config_cache="$MAISLAND_ROOT/.pnpm-cache"
export npm_config_userconfig="$MAISLAND_ROOT/.npmrc.local"
export npm_config_registry="${MAISLAND_REGISTRY:-https://registry.npmjs.org/}"

# 4.3 临时目录
export TMPDIR="$MAISLAND_ROOT/.tmp"

# 4.4 浏览器（Playwright 1.56.1，见 03_DECISION_LOG.md D-003）
export PLAYWRIGHT_BROWSERS_PATH="$MAISLAND_ROOT/.cache/ms-playwright"

# 4.5 Python 缓存（避免写入只读的 ~/Library/Caches）
export PIP_CACHE_DIR="$MAISLAND_ROOT/.cache/pip"

# 4.6 Git：全局配置重定向到工作区；不修改 ~/.gitconfig
#     注：目标文件尚不存在时 Git 会静默忽略（已实测），故此处安全。
export GIT_CONFIG_GLOBAL="$MAISLAND_ROOT/.gitconfig.local"

# 4.7 Git SSH：仅在专用密钥存在时启用（M0-2.3 之后才会生成）
if [ -f "$MAISLAND_ROOT/.ssh/maisland_ed25519" ]; then
  export GIT_SSH_COMMAND="ssh -i $MAISLAND_ROOT/.ssh/maisland_ed25519 -o IdentitiesOnly=yes -o UserKnownHostsFile=$MAISLAND_ROOT/.ssh/known_hosts"
fi

# -----------------------------------------------------------------------------
# 5. 便捷函数
# -----------------------------------------------------------------------------
# pnpm 的调用方式：本机无 npm/npx，也没有 pnpm 可执行文件，必须经 node 调用。
maisland_pnpm() { "$MAISLAND_NODE" "$MAISLAND_PNPM_JS" "$@"; }

# 若系统里没有 pnpm 命令，则提供一个同名函数，便于直接 `pnpm install`
if ! command -v pnpm >/dev/null 2>&1; then
  pnpm() { maisland_pnpm "$@"; }
fi

# 环境变量一览
maisland_env_info() {
  printf '%-26s %s\n' 'MAISLAND_ROOT'            "$MAISLAND_ROOT"
  printf '%-26s %s\n' 'MAISLAND_NODE'            "$MAISLAND_NODE"
  printf '%-26s %s\n' 'MAISLAND_PNPM_JS'         "$MAISLAND_PNPM_JS"
  printf '%-26s %s\n' 'npm_config_store_dir'     "$npm_config_store_dir"
  printf '%-26s %s\n' 'npm_config_cache'         "$npm_config_cache"
  printf '%-26s %s\n' 'npm_config_userconfig'    "$npm_config_userconfig"
  printf '%-26s %s\n' 'npm_config_registry'      "$npm_config_registry"
  printf '%-26s %s\n' 'TMPDIR'                   "$TMPDIR"
  printf '%-26s %s\n' 'PLAYWRIGHT_BROWSERS_PATH' "$PLAYWRIGHT_BROWSERS_PATH"
  printf '%-26s %s\n' 'PIP_CACHE_DIR'            "$PIP_CACHE_DIR"
  printf '%-26s %s\n' 'GIT_CONFIG_GLOBAL'        "$GIT_CONFIG_GLOBAL"
  printf '%-26s %s\n' 'GIT_SSH_COMMAND'          "${GIT_SSH_COMMAND:-（未启用：密钥不存在）}"
}

# 自检：版本、目录归属、可写性。全部通过返回 0。
maisland_env_verify() {
  _v_fail=0
  _v_node=$("$MAISLAND_NODE" -v 2>/dev/null) || _v_node='<无法执行>'
  _v_pnpm=$(maisland_pnpm --version 2>/dev/null | tail -1) || _v_pnpm='<无法执行>'
  printf '%-26s %s\n' 'node'  "${_v_node:-<空>}"
  printf '%-26s %s\n' 'pnpm'  "${_v_pnpm:-<空>}"
  [ "$_v_node" = 'v24.21.0' ] || { _maisland_warn "Node 版本与锁定值 v24.21.0 不一致"; _v_fail=1; }
  [ "$_v_pnpm" = '11.28.5' ]  || { _maisland_warn "pnpm 版本与锁定值 11.28.5 不一致"; _v_fail=1; }

  for _v_pair in \
    "npm_config_store_dir=$npm_config_store_dir" \
    "npm_config_cache=$npm_config_cache" \
    "npm_config_userconfig=$npm_config_userconfig" \
    "TMPDIR=$TMPDIR" \
    "PLAYWRIGHT_BROWSERS_PATH=$PLAYWRIGHT_BROWSERS_PATH" \
    "PIP_CACHE_DIR=$PIP_CACHE_DIR" \
    "GIT_CONFIG_GLOBAL=$GIT_CONFIG_GLOBAL"
  do
    _v_name=${_v_pair%%=*}
    _v_val=${_v_pair#*=}
    case "$_v_val" in
      "$MAISLAND_ROOT"/*) printf '  ok   %-24s %s\n' "$_v_name" "$_v_val" ;;
      *) printf '  FAIL %-24s %s（不在工作区内）\n' "$_v_name" "$_v_val"; _v_fail=1 ;;
    esac
  done

  for _v_dir in .pnpm-store .pnpm-cache .cache/ms-playwright .cache/pip .tmp .data; do
    if [ -d "$MAISLAND_ROOT/$_v_dir" ] && [ -w "$MAISLAND_ROOT/$_v_dir" ]; then
      printf '  ok   dir %-20s %s\n' "$_v_dir" '存在且可写'
    else
      printf '  FAIL dir %-20s %s\n' "$_v_dir" '缺失或不可写'; _v_fail=1
    fi
  done

  unset _v_node _v_pnpm _v_pair _v_name _v_val _v_dir
  if [ "$_v_fail" -ne 0 ]; then
    printf '结果：存在未通过项\n'
    unset _v_fail
    return 1
  fi
  printf '结果：全部通过\n'
  unset _v_fail
  return 0
}

# -----------------------------------------------------------------------------
# 6. 收尾：清理内部临时变量（保留 MAISLAND_ROOT 与运行时变量）
# -----------------------------------------------------------------------------
unset _maisland_self _maisland_dir _maisland_root _maisland_sourced
