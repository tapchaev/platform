# Either the in-progress script or the copy saved before lesson 27 is valid.
script=0
args=0
for f in backup26.sh backup.sh; do
  [[ -f $f && -s $f && -x $f ]] && bash -n "$f" || continue
  script=1
  # Read text, do not run the script. Accept direct checks and a loop over sources.
  if awk '
    {sub(/^[[:space:]]*#.*/, ""); sub(/[[:space:]]+#.*/, "")}
    /\$1([^0-9]|$)|\$\{1\}/ {one=1}
    /\$2([^0-9]|$)|\$\{2\}/ {two=1}
    /\$3([^0-9]|$)|\$\{3\}/ {three=1}
    /\$@|\$\{@/ {all=1}
    /\$#|\$\{#\}/ {count=1}
    /(^|[^$0-9{])3([^0-9}]|$)/ {exact=1}
    /(^|[;[:space:]])(for|while)([[:space:]]|$)/ {loop=1}
    {checks+=gsub(/-d[[:space:]]+/,"")}
    END {exit !(count&&exact&&((one&&two&&three)||all)&&(checks>=2||(checks&&loop)))}
  ' "$f"; then args=1;break;fi
done
((script)) && echo script
((args)) && echo args
p=saad_store_backups
# Оба источника и два исходных рисунка созданы
( [[ -d $p/projects && -f $p/images/image1.jpg && -f $p/images/image2.png ]] ) >/dev/null 2>&1 && echo source
# Датированный архив содержит projects и оба файла images
a="$p/backups/backup_$(date +%F).tar.gz"
( [[ -s $a && -f $a && ! -L $a ]] && archive_has "$a" 'projects/.*' 'images/image1\.jpg' 'images/image2\.png' ) >/dev/null 2>&1 && echo archive
exit 0
