set -eu
d=/var/lib/daymayr
install -d -m755 "$d"
cd "$d"
[ ! -e 37.img ] || exit 40
work=$(mktemp -d .stage.XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/contents"
echo DAYMAYR-37 > "$work/contents/order.txt"
truncate -s 96M "$work/volume"
mkfs.ext4 -L DAYMAYR-37 -q -d "$work/contents" "$work/volume"
debugfs -w -R "set_super_value state 2" "$work/volume"
mv -n "$work/volume" 37.img
