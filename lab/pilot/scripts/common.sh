# Common, read-only probes. Run on a course guest, never source student input.
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
export LC_ALL=C.UTF-8
cd "$HOME" || exit 1
exec 2>/dev/null
asroot(){ sudo -n "$@"; }
member(){ id -nG "$1" | tr ' ' '\n' | grep -Fxq "$2"; }
pkg(){ local p; for p in "$@";do dpkg-query -W -f='${Status}' "$p" | grep -Fxq 'install ok installed' || return 1; done; }
active(){ systemctl is-active --quiet "$1"; }
enabled(){ systemctl is-enabled --quiet "$1"; }
perms(){ asroot stat -c '%U:%G:%a' "$1"; }
web(){ curl --max-time 4 --noproxy '*' -fsS "$@"; }
has(){ asroot grep -Eq -- "$1" "$2"; }
same(){ test -s "$1" && cmp -s "$1" "$2"; }
sql(){ asroot mysql -N -B "$1" -e "$2"; }
listen(){ ss -H -ltn "sport = :$1" | grep -q .; }
port(){ timeout 3 bash -c 'exec 3<>/dev/tcp/$1/$2' _ "$1" "$2"; }
mountdev(){ findmnt -rn -o SOURCE --mountpoint "$1"; }
mountuuid(){ local u;u=$(asroot blkid -s UUID -o value "$2") && test -n "$u" && awk -v u="UUID=$u" -v p="$1" '/^[[:space:]]*#/{next} {gsub(/"/,"",$1); if($2!="/")sub(/\/+$/,"",$2)} $1==u&&$2==p&&$3=="ext4"{ok=1} END{exit !ok}' "${FSTAB:-/etc/fstab}"; }
# One UFW rule may hold a list of ports, and «limit» is an even stricter «allow».
allowed(){ grep -Eq "^(([0-9]+,)*($1)(,[0-9]+)*)(/tcp)? +(ALLOW|LIMIT)" <<<"$2"; }
# A dated archive stays valid for three days: the guest's clock is UTC and work may be checked next morning.
recent(){
  local shift day f mtime
  for shift in 0 1 2; do
    day=$(date -d "-$shift day" +%F) || return 1
    f="$1$day.tar.gz"
    asroot test -f "$f" && asroot test ! -L "$f" || continue
    mtime=$(asroot stat -c %Y "$f") || continue
    [[ $(date -d "@$mtime" +%F) == "$day" ]] || continue
    printf '%s\n' "$f"
    return 0
  done
  return 1
}
archive_has(){ local log f;log=$(asroot tar -tzf "$1") || return 1; shift; for f in "$@";do grep -Eq "(^|/)$f$" <<<"$log" || return 1;done; }
