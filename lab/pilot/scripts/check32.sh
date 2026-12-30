# report-generator исполняемый, обе зависимости указаны в ELF
( test -x report-generator && for n in 1 2;do readelf -d report-generator | grep -Fq "libmissing$n.so.$n" || exit 1;done ) >/dev/null 2>&1 && echo binary
# Обе библиотеки лежат в /opt/missing_libs
( for n in 1 2;do readelf -h /opt/missing_libs/libmissing$n.so.$n | grep -q DYN || exit 1;done ) >/dev/null 2>&1 && echo libs
# Whoever owns a library owns every program that loads it. The task did not ask for it before, so only advise.
[[ $(stat -c '%U' /opt/missing_libs/libmissing1.so.1 /opt/missing_libs/libmissing2.so.2 | sort -u) == root ]] || echo loose-libs
# Конфигурация указывает на каталог библиотек
( grep -Eq '^/opt/missing_libs/?$' /etc/ld.so.conf.d/missing-libs.conf ) >/dev/null 2>&1 && echo config
# Загрузчик видит обе библиотеки по правильным путям
( for n in 1 2;do ldconfig -p | grep -Fq "/opt/missing_libs/libmissing$n.so.$n" || exit 1;done ) >/dev/null 2>&1 && echo cache
exit 0
