# report-generator исполняемый, обе зависимости указаны в ELF
( test -x report-generator && for n in 1 2;do readelf -d report-generator | grep -Fq "libmissing$n.so.$n" || exit 1;done ) >/dev/null 2>&1 && echo binary
# Обе библиотеки лежат в /opt/missing_libs
dir=/opt/missing_libs
# Без перехода по ссылкам. У группы и остальных не должно быть права заменить файл в каталоге.
if ! find "$dir" -maxdepth 0 -type d -uid 0 ! -perm /022 -executable -print | grep -Fxq -- "$dir"; then
  echo loose-lib-dir
else
  ready=true
  for n in 1 2; do
    file="$dir/libmissing$n.so.$n"
    if [[ -L $file || ! -f $file ]]; then
      echo "missing-lib:$n"
    elif [[ $(stat -c '%u:%g:%a' "$file") != 0:0:644 ]]; then
      echo loose-libs
    elif ! readelf -h "$file" | grep -Eq '^[[:space:]]*Type:[[:space:]]+DYN([[:space:]]|$)'; then
      echo "bad-elf:$n"
    else
      continue
    fi
    ready=false
  done
  if [[ $ready == true ]]; then echo libs; fi
fi
# Конфигурация указывает на каталог библиотек
( grep -Eq '^/opt/missing_libs/?$' /etc/ld.so.conf.d/missing-libs.conf ) >/dev/null 2>&1 && echo config
# Загрузчик видит обе библиотеки по правильным путям
( for n in 1 2;do ldconfig -p | grep -Fq "/opt/missing_libs/libmissing$n.so.$n" || exit 1;done ) >/dev/null 2>&1 && echo cache
exit 0
