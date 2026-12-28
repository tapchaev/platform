f=backup26.sh; [[ -f $f ]] || f=backup.sh
p=saad_store_backups
# Скрипт исполняемый и проходит bash -n
( [[ -s $f && -x $f ]] && bash -n "$f" ) >/dev/null 2>&1 && echo script
# В скрипте используются три аргумента и проверки каталогов
( for n in 1 2 3;do grep -Eq '^[^#]*\$\{?'"$n" "$f" || exit 1;done;grep -Eq '^[^#]*-d[[:space:]]' "$f" ) >/dev/null 2>&1 && echo args
# Оба источника и два исходных рисунка созданы
( [[ -d $p/projects && -f $p/images/image1.jpg && -f $p/images/image2.png ]] ) >/dev/null 2>&1 && echo source
# Датированный архив содержит projects и оба файла images
( for a in "$p"/backups/backup_????-??-??.tar.gz;do archive_has "$a" 'projects/.*' 'images/image1\.jpg' 'images/image2\.png' && exit 0;done;exit 1 ) >/dev/null 2>&1 && echo archive
exit 0
