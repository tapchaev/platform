#!/usr/bin/env bash
# =============================================================================
#  0_prepare_project.sh — подготовка папки проекта CYBER.OBARG перед Codex
#
#  Запуск (VPN включён):
#     bash 0_prepare_project.sh ~/Downloads/linux.epub
#     bash 0_prepare_project.sh ~/Downloads/linux.epub ~/projects/cyber-obarg   # своя папка
#
#  Что делает:
#     1) создаёт папку проекта + git
#     2) кладёт материал по Linux в content/sources/linux/linux.txt
#     3) создаёт папки под референсы (фото дерева, башен)
#     4) ставит скиллы для Codex: unslop и be-ambitious
# =============================================================================
set -euo pipefail

G=$'\033[32m'; Y=$'\033[33m'; R=$'\033[31m'; B=$'\033[1m'; N=$'\033[0m'
say()  { printf "%s==>%s %s\n" "$G" "$N" "$*"; }
warn() { printf "%s[!]%s %s\n" "$Y" "$N" "$*"; }
die()  { printf "%s[x]%s %s\n" "$R" "$N" "$*" >&2; exit 1; }

SRC="${1:-}"                                  # путь к linux.epub (на самом деле это текст)
PROJECT="${2:-$HOME/projects/cyber-obarg}"    # папка проекта
[[ -n "$SRC" && -f "$SRC" ]] || die "Укажи путь к материалу: bash $0 ~/Downloads/linux.epub"
command -v git >/dev/null || die "Нет git. Выполни: xcode-select --install"

# Превращаем путь в абсолютный ДО того, как перейдём в папку проекта,
# иначе относительный путь (./linux.epub) после cd указывает уже не туда
SRC="$(cd "$(dirname "$SRC")" && pwd)/$(basename "$SRC")"

# ---------- 1. папка проекта и git ----------
mkdir -p "$PROJECT"
cd "$PROJECT"
[[ -d .git ]] || { git init -q; say "git init в $PROJECT"; }

# ---------- 2. материал ----------
mkdir -p content/sources/linux content/i18n docs/refs/tree docs/refs/towers docs/refs/ornaments
cp "$SRC" content/sources/linux/linux.txt
say "Материал: content/sources/linux/linux.txt ($(wc -l < content/sources/linux/linux.txt | tr -d ' ') строк)"

# Пустой словарь чеченских терминов — заполняешь сам, Codex берёт слова только отсюда
[[ -f content/i18n/ce-terms.json ]] || echo '{}' > content/i18n/ce-terms.json

# .gitignore с самым нужным
[[ -f .gitignore ]] || cat > .gitignore <<'EOF'
node_modules/
.next/
dist/
.env
.env.*
!.env.example
content/build/
.DS_Store
EOF

# ---------- 3. скиллы для Codex ----------
# Codex читает пользовательские скиллы из ~/.agents/skills (и ~/.codex/skills).
SKILLS="$HOME/.agents/skills"
mkdir -p "$SKILLS"
TMP="$(mktemp -d)"

if [[ -d "$SKILLS/unslop" ]]; then
  say "Скилл unslop уже стоит"
elif git clone -q --depth 1 https://github.com/heydamir/unslop "$TMP/unslop"; then
  cp -R "$TMP/unslop/skills/unslop" "$SKILLS/unslop"
  say "Скилл unslop установлен → $SKILLS/unslop  (в Codex: \$unslop)"
else
  warn "Не скачал unslop. В Codex выполни: \$skill-installer install https://github.com/heydamir/unslop/tree/main/skills/unslop"
fi

if [[ -d "$SKILLS/be-ambitious" ]]; then
  say "Скилл be-ambitious уже стоит"
elif git clone -q --depth 1 https://github.com/robonuggets/be-ambitious "$TMP/be-ambitious"; then
  mkdir -p "$SKILLS/be-ambitious"
  cp "$TMP/be-ambitious/SKILL.md" "$TMP/be-ambitious/LICENSE" "$SKILLS/be-ambitious/"
  say "Скилл be-ambitious установлен → $SKILLS/be-ambitious  (в Codex: \$be-ambitious)"
else
  warn "Не скачал be-ambitious (нужен VPN/доступ к GitHub)."
fi
rm -rf "$TMP"

# ---------- 4. первый коммит ----------
git add -A
git commit -qm "chore: исходные материалы и структура" 2>/dev/null && say "Первый коммит сделан" || true

cat <<EOF

${B}Готово.${N} Дальше:
  1) Положи фото священного дерева в  $PROJECT/docs/refs/tree/
     (по желанию: башни → docs/refs/towers/, орнаменты → docs/refs/ornaments/)
  2) cd $PROJECT && codex
  3) Проверь, что скиллы видны: набери  \$  и найди unslop / be-ambitious
  4) Вставь содержимое PROMPT_CODEX.md (всё, что ниже линии)
EOF
