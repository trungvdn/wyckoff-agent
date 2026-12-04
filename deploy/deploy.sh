#!/usr/bin/env bash
# Deploy một commit của main lên VM Azure: đưa repo về đúng commit đó (file compose khớp image), kéo image
# sha-<7 ký tự>, chạy lại container, chờ api và web healthy; không healthy thì quay về bản trước.
# Workflow Deploy (.github/workflows/deploy.yml) gọi script này qua `az vm run-command`; chạy tay được trên VM.
# Hướng dẫn: docs/release.md#deploy-tự-động.
#
#   deploy/deploy.sh <commit>                       # commit trên origin/main, 7-40 ký tự hex
#   deploy/deploy.sh main                           # commit mới nhất của origin/main
#   deploy/deploy.sh --status                       # bản đang chạy
#   --force             chạy cả trong khung 16:10-16:40 giờ VN (quét 16:15, cảnh báo 16:25)
#   --block-migrations  từ chối nếu bản mới có migration (deploy tự động dùng cờ này)
#
# Chạy bằng user sở hữu repo (azureuser, trong nhóm docker), không chạy bằng root: git từ chối repo của user khác.
# Mã thoát: 0 đã deploy hoặc không có gì đổi; 1 lỗi và đã quay về bản trước; 2 từ chối, không đổi gì;
# 3 lỗi và quay về bản trước cũng lỗi (cần xử lý tay).
set -euo pipefail

APP_DIR=${WYCKOFF_APP_DIR:-/opt/wyckoff-agent}
COMPOSE_FILE=docker-compose.azure.yml
HEALTH_TIMEOUT=${WYCKOFF_DEPLOY_HEALTH_TIMEOUT:-240}   # giây chờ api, web healthy (start-period 20 giây, kiểm tra mỗi 30 giây)
HISTORY=.deploy-history                                 # trong APP_DIR, có trong .gitignore
LOCK=/tmp/wyckoff-deploy.lock
IMAGE_API=ghcr.io/trungvdn/wyckoff-agent-api

force=0
block_migrations=0
status=0
target=""

usage() { sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'; exit 2; }
log() { printf '[%s] %s\n' "$(TZ=Asia/Ho_Chi_Minh date '+%d/%m/%Y %H:%M:%S')" "$*"; }
refuse() { log "TỪ CHỐI: $*"; exit 2; }

while [ $# -gt 0 ]; do
  case "$1" in
    --force) force=1 ;;
    --block-migrations) block_migrations=1 ;;
    --status) status=1 ;;
    -h|--help) usage ;;
    -*) echo "Không biết tùy chọn $1" >&2; usage ;;
    *) [ -z "$target" ] || usage; target=$1 ;;
  esac
  shift
done

cd "$APP_DIR"
dc() { docker compose -f "$COMPOSE_FILE" --project-directory "$APP_DIR" "$@"; }

# Tag trong .env (không có thì compose dùng main)
current_tag() { sed -n 's/^WYCKOFF_IMAGE_TAG=//p' .env | tail -n 1 | tr -d '\r"'"'"; }

set_tag() {
  if grep -q '^WYCKOFF_IMAGE_TAG=' .env; then
    sed -i "s/^WYCKOFF_IMAGE_TAG=.*/WYCKOFF_IMAGE_TAG=$1/" .env
  else
    printf '\nWYCKOFF_IMAGE_TAG=%s\n' "$1" >> .env
  fi
}

container_state() {   # health của container có healthcheck, nếu không thì trạng thái chạy
  local id
  id=$(dc ps -q "$1")
  [ -n "$id" ] || { echo missing; return; }
  docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$id"
}

if [ "$status" = 1 ]; then
  echo "tag:    $(current_tag || true)"
  echo "commit: $(git rev-parse --short HEAD) $(git log -1 --format=%s)"
  for s in api web cloudflared; do echo "$s: $(container_state "$s")"; done
  [ -f "$HISTORY" ] && { echo "Lần deploy gần nhất:"; tail -n 5 "$HISTORY"; }
  exit 0
fi

[ -n "$target" ] || usage
[ "$(id -u)" != 0 ] || refuse "đừng chạy bằng root, dùng: sudo -u azureuser -H $0 ..."
[ -f .env ] || refuse "không thấy $APP_DIR/.env"

exec 9>"$LOCK"
flock -n 9 || refuse "đang có lần deploy khác chạy"

now=${WYCKOFF_DEPLOY_NOW:-$(TZ=Asia/Ho_Chi_Minh date +%H%M)}   # HHMM; biến chỉ để test
if [ "$force" = 0 ] && [ "$now" -ge 1610 ] && [ "$now" -le 1640 ]; then
  refuse "đang trong khung 16:10-16:40 (quét 16:15, cảnh báo 16:25); chạy lại sau hoặc thêm --force"
fi

# Sửa tay trên file đã commit thì không ghi đè (.env, data/, cache/ không bị theo dõi nên không tính)
[ -z "$(git status --porcelain --untracked-files=no)" ] || refuse "repo trên VM có file bị sửa tay: $(git status --short --untracked-files=no | tr '\n' ' ')"

git fetch -q origin main
[ "$target" = main ] && target=origin/main
[[ "$target" =~ ^(origin/main|[0-9a-f]{7,40})$ ]] || refuse "commit phải là 7-40 ký tự hex hoặc main: $target"
new_commit=$(git rev-parse --verify -q "$target^{commit}") || refuse "không có commit $target (đã git fetch)"
git merge-base --is-ancestor "$new_commit" origin/main || refuse "commit ${new_commit:0:7} không nằm trên origin/main"
new_tag="sha-${new_commit:0:7}"

old_commit=$(git rev-parse HEAD)
old_tag=$(current_tag || true)
old_tag=${old_tag:-main}

if [ "$old_tag" = "$new_tag" ] && [ "$old_commit" = "$new_commit" ] \
   && [ "$(container_state api)" = healthy ] && [ "$(container_state web)" = healthy ]; then
  log "Đang chạy $new_tag và healthy, không có gì đổi."
  exit 0
fi

log "Deploy $old_tag (${old_commit:0:7}) -> $new_tag (${new_commit:0:7})"
for name in api web; do
  docker pull -q "ghcr.io/trungvdn/wyckoff-agent-$name:$new_tag" >/dev/null \
    || refuse "không kéo được image $name:$new_tag (workflow Images của commit này đã xanh chưa?)"
done

if [ "$block_migrations" = 1 ]; then
  old_image=$(docker inspect -f '{{.Image}}' "$(dc ps -q api)" 2>/dev/null || true)
  schema() { docker run --rm --network none --entrypoint python "$1" -m wyckoff.schema_manifest 2>/dev/null; }
  [ -n "$old_image" ] || refuse "không xác định được image api đang chạy để so migration; deploy tay"
  old_schema=$(schema "$old_image") || refuse "image đang chạy chưa có wyckoff.schema_manifest; deploy tay lần này"
  new_schema=$(schema "$IMAGE_API:$new_tag") || refuse "không đọc được migration của $new_tag"
  if [ "$old_schema" != "$new_schema" ]; then
    refuse "bản mới có migration (chỉ chạy một chiều). Ghi lại giờ để khôi phục Postgres nếu cần, rồi deploy tay. Đang: $old_schema; mới: $new_schema"
  fi
fi

changed_units=$(git diff --name-only "$old_commit" "$new_commit" -- 'deploy/*.service' 'deploy/*.timer' | tr '\n' ' ')

# Lấy lại khóa từ Key Vault bằng scripts/keyvault_secrets.py của commit vừa checkout: compose mới có thể mount file khóa
# mới (như APPLICATIONINSIGHTS_CONNECTION_STRING), thiếu file thì Docker từ chối tạo container. Khóa không bắt buộc thì
# script ghi file rỗng; ghi bằng os.replace nên container đang chạy không bị ảnh hưởng. Lỗi thì chỉ báo, `dc up` nêu file thiếu.
refresh_secrets() {
  sudo -n systemctl restart wyckoff-secrets.service \
    || log "CẢNH BÁO: không nạp lại được khóa từ Key Vault (systemctl status wyckoff-secrets), dùng file khóa đang có"
}

up() {   # $1 commit, $2 tag. Gọi trong `if` nên set -e không áp dụng: nối bằng && để dừng ở bước lỗi
  { git checkout -q main 2>/dev/null || git checkout -q -B main "$1"; } \
    && git reset -q --hard "$1" && set_tag "$2" && { refresh_secrets; true; } \
    && dc up -d --remove-orphans --quiet-pull
}

wait_healthy() {
  local deadline=$((SECONDS + HEALTH_TIMEOUT)) a w
  while [ $SECONDS -lt $deadline ]; do
    a=$(container_state api); w=$(container_state web)
    if [ "$a" = healthy ] && [ "$w" = healthy ]; then return 0; fi
    if [ "$a" = unhealthy ] || [ "$w" = unhealthy ]; then break; fi
    sleep 5
  done
  log "api: $(container_state api), web: $(container_state web), cloudflared: $(container_state cloudflared)"
  return 1
}

record() { printf '%s\t%s\t%s\t%s\n' "$(TZ=Asia/Ho_Chi_Minh date '+%Y-%m-%d %H:%M:%S')" "$1" "$2" "$3" >> "$HISTORY"; }

if up "$new_commit" "$new_tag" && wait_healthy; then
  record ok "$new_tag" "${new_commit:0:7}"
  log "Xong: $new_tag healthy."
  [ -z "$changed_units" ] || log "LƯU Ý: unit systemd đổi ($changed_units), cài lại tay theo docs/release.md."
  docker image prune -f >/dev/null || true
  exit 0
fi

log "LỖI: $new_tag không healthy. Log api gần nhất:"
dc logs --tail 40 api || true
log "Quay về $old_tag (${old_commit:0:7})"
if up "$old_commit" "$old_tag" && wait_healthy; then
  record rollback "$new_tag" "${new_commit:0:7}"
  log "Đã quay về $old_tag. Nếu bản lỗi đã chạy migration, xem docs/release.md#schema-database."
  exit 1
fi
record broken "$new_tag" "${new_commit:0:7}"
log "LỖI: quay về $old_tag cũng không healthy, cần xử lý tay trên VM."
exit 3
