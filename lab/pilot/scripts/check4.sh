if [[ -L $HOME/project_catalog ]] || ! cd "$HOME/project_catalog" 2>/dev/null; then
  printf 'bad-photo:%s\n' 1 2 3
  exit 0
fi
regular() { [[ ! -L ${1%/*} && ! -L $1 && -f $1 ]]; }

# Стили и скрипт находятся в css и js
assets=0
if regular css/style.css && regular js/script.js; then assets=1; echo assets; fi

# Пустые снимки допустимы только в старом наборе без отметки о подписях.
files=(images/photo1.jpg images/photo2.png images/photo3.gif)
captions=('Зелёный пиджак' 'Светлая рубашка' 'Кашемировый шарф')
placed=1
empty=0
bad=()
for i in 0 1 2; do
  file=${files[i]}
  if ! regular "$file"; then
    placed=0
  elif [[ ! -s $file ]]; then
    ((empty+=1))
  elif printf '%s\n' "${captions[i]}" | cmp -s - "$file"; then
    continue
  fi
  bad+=("$((i+1))")
done
if (( ${#bad[@]}==0 )) || [[ $empty == 3 && ! -L .daymayr-photos && ! -e .daymayr-photos ]]; then
  echo photos
else
  printf 'bad-photo:%s\n' "${bad[@]}"
fi

# В catalog находятся три страницы
html=0
if regular catalog/index.html && regular catalog/about.html && regular catalog/contacts.html; then html=1; echo html; fi
# Предпросмотр совпадает с photo1.jpg и является отдельным файлом
( regular images/photo1.jpg && [[ ! -L catalog && ! -L catalog/preview.jpg && ! catalog/preview.jpg -ef images/photo1.jpg && -f catalog/preview.jpg ]] && cmp -s images/photo1.jpg catalog/preview.jpg ) && echo copy
# Все восемь файлов перемещены из корня
for name in style.css script.js photo1.jpg photo2.png photo3.gif index.html about.html contacts.html; do
  [[ -L $name || -e $name ]] && exit 0
done
(( assets && placed && html )) && echo moved
exit 0
