set -eu
d=/var/lib/daymayr
install -d -m755 "$d"
cd "$d"
[ ! -e 38.img ] || exit 40
work=$(mktemp -d .stage.XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/contents"
echo DAYMAYR-38 > "$work/contents/order.txt"
truncate -s 96M "$work/volume"
mkfs.ext4 -L DAYMAYR-38 -q -d "$work/contents" "$work/volume"
[ ! -e fstab.38 ] || exit 40
# The launcher runs under umask 077. The student and checker both read this example.
echo "$d/38.img /data ext4 defualts,loop,nofail 0 0" > "$work/fstab.38"
chmod 0644 "$work/fstab.38"
mv -n "$work/fstab.38" fstab.38
mv -n "$work/volume" 38.img
