# zarema.m состоит в developers
( member zarema.m developers ) >/dev/null 2>&1 && echo dev
# timur.a состоит в interns
( member timur.a interns ) >/dev/null 2>&1 && echo intern
# Пароль vasiliy.k заблокирован
( asroot passwd -S vasiliy.k | grep -q '^vasiliy.k L ' ) >/dev/null 2>&1 && echo locked
# Отчёт содержит имена, обе группы и блокировку
( for s in zarema.m timur.a developers interns vasiliy.k заблокирован;do grep -Fq "$s" new_hr_report.txt || exit 1;done ) >/dev/null 2>&1 && echo report
exit 0
