# CyberObarg

На [главной](https://cyberobarg.ru/#map) четыре направления. Linux открывает 15 глав, Сети — курс с нуля и шесть заявок, Кибербезопасность — пробную задачу. DevOps помечен «Скоро». Огни в кроне соответствуют пройденным главам. Логотип на любой странице ведёт на дерево, имя ученика открывает Кабинет.

В первой главе «Витрина к открытию» четыре урока. Первые два используют тренажёр из `first-login.js`. Затем идут тренировка с Асланом и самостоятельный зачёт. Исходные материалы остаются в Wolf-Emerald.html. Принцип заполнения индикатора по выполненным заданиям взят из описания [Airlearn, Open UI 1214963423](https://github.com/21ar/open-ui/blob/9cb21bdeb84792eefdb07a08a99145890113c048/guides/references/1214963423/DESIGN.md). Симулятор разбирает ограниченный набор учебных команд без доступа к системной оболочке. Для зачёта демоверсия повторно проверяет последовательность действий. Результаты не синхронизируются между устройствами или разными адресами просмотра.

Для повторной сборки выполните `node build.mjs` в папке проекта. Скрипт читает исходный Wolf-Emerald.html из папки «Загрузки» или из пути в первом аргументе и перезаписывает index.html. Редактируйте исходники в school. В landing.js находятся названия, статусы и координаты направлений.

Для мобильной панели использован принцип из [Gowalla, Open UI 1251073157](https://github.com/21ar/open-ui/blob/9cb21bdeb84792eefdb07a08a99145890113c048/guides/references/1251073157/DESIGN.md). Выбор точки на карте раскрывает подробности снизу. После закрытия фокус возвращается на выбранную ветку.

Движение света по ветвям объединяет постепенную прорисовку маршрута из [Atlys, Open UI 1487478210](https://github.com/21ar/open-ui/blob/9cb21bdeb84792eefdb07a08a99145890113c048/guides/references/1487478210/DESIGN.md) и подсветку выбранной линии из [Revolut, Open UI 1667894422](https://github.com/21ar/open-ui/blob/9cb21bdeb84792eefdb07a08a99145890113c048/guides/references/1667894422/DESIGN.md). Для дерева пути нарисованы по прожилкам коры. Наведите мышь на курс или перейдите к нему клавишей Tab. На телефоне путь виден и после закрытия карточки. Если в системе включено уменьшение движения, курс подсвечивается сразу, а крона остаётся неподвижной.

При нажатии камера приближается к концу подсвеченной ветки. Переход основан на описании [Wolt, Open UI 1661323237](https://github.com/21ar/open-ui/blob/9cb21bdeb84792eefdb07a08a99145890113c048/guides/references/1661323237/DESIGN.md). Камера и карточка двигаются согласованно. При расчёте положения ветки учитывается свободное место рядом с карточкой или над ней. Закрыть карточку можно крестиком, клавишей Esc, нажатием на фон или свайпом вниз за верхнюю панель.

Порядок 15 глав и 49 уроков задаёт `path.mjs`. При изменении названий или порядка уроков сохраняйте идентификаторы для ссылок и прогресса. В `landing.js` находятся публичные направления, их статусы и огни. Проверить дерево, ссылки и возврат из профиля можно из корня проекта командой `node tests/course-tree-browser.mjs`.

[Поиск примеров Open UI](../docs/tools.md) работает с отдельной копией каталога. Путь задаётся через `OPEN_UI_DIR`. Референсы не входят в сборку.

## Иллюстрации

Для обеих иллюстраций использован встроенный ImageGen. Ниже приведены исходные запросы.

### [Дерево](../assets/engineering-tree.png)

Create an original breathtaking, premium art-directed cinematic key visual for the interactive tree of skills on a sophisticated engineering school site. Output a SQUARE, nearly black night scene, completely full bleed, no text. Use the reference ONLY for the composition of ONE iconic solitary tree with a broad spreading crown and full visible trunk; replace all daytime, stump and clearing details. A very large, noble, ancient oak standing on an outcrop of black earth and slate rock, straight-on symmetrical portrait, its centered twisting trunk and powerful roots at center bottom. Many clearly visible spreading boughs in distinct graceful tiers, like an elegant enormous natural bonsai. Rich finely detailed clusters of living emerald-green small leaves, slightly irregular organic canopy with gaps of air between layers, lit by mint moonlight. Canopy spans 84% of the canvas width, tip near 10% of canvas from top. Trunk meets ground 79% from top. Thick long roots fan across the dark foreground into lower corners. Strong vertical symmetry of composition with naturally different left and right branches. Technology in nature: delicate thin filaments of luminous emerald optical fibers branching through real bark and along the lower roots like sap, occasionally angular like fine circuit board traces. Only a few bright points of mint light where the fibers branch. Soft shafts of light in the night haze behind the trunk and fine suspended specks like a few fireflies. High-end photorealistic 3D render, exquisite realism and atmospheric depth, deep black shadows, jade leaves, matte obsidian rocks, silver-green rim light, tactile bark in shadow. Dramatic restrained contrast, quiet and mysterious. Surrounding background and ALL edges fade into smooth almost black with a very subtle green cast #050b0b, no horizon, no scenery, so the image dissolves into a dark UI. No people, no wolf, no buildings, no tree stumps, no sun or moon visible, no apples, no birds, no other trees, no text, no UI, no overlays, no icons, no letters numbers or labels, no logo, no border, no watermark. Avoid poster graphics, candy green, gaudy neon, sci-fi HUD, cartoon.

### [Побережье](../assets/riviera.png)

Use case: illustration-story. A single full-bleed landscape illustration for an interactive art print viewer, wide 16:10 composition, completely full color across the entire picture. A stunning graphic travel print of the Italian Riviera in summer. A lush hillside on the LEFT with tall near-black cypress trees, a terracotta villa and yellow lemon trees descending in layers to a bright ultramarine cove; delicate white sailboats with reflections, little cream and coral village on a rocky promontory on the RIGHT, overlapping receding blue cliffs beyond. Dramatic oversized orange-red sun disk upper left of center above distant mountains, against a pale peach buttery sky with wispy clouds. A couple of tiny flying swifts, and bold vermilion poppies and rich evergreen foliage framing bottom left and bottom right. Illustration in a refined vintage 1960s Italian print / contemporary woodcut style, elegant strong graphic shapes, paper grain, tactile irregular gouache marks, delicate screenprinted shadows, sophisticated restrained details, luminous light, juicy palette of deep cobalt-blue, cyan, warm cream, tomato-red and olive. Cinematic, relaxed. Balanced artwork with a bold silhouette and depth across both sides. No text, no border, no watermark, no signature, no lettering, no photos, no UI.

## Место, свет и терминал

- Картина главы занимает весь экран и служит местом, где стоит ученик. В маленькую рамку её не ставим.
- Свет означает пройденное. Будущие главы видны в темноте, но открыты: свет зависит от прогресса, доступ не зависит.
- Терминал один на весь курс: имя машины, приглашение, ответ. Подпись честно говорит, тренажёр это или сервер ученика.
- Там, где команда уходит на сервер, показываем путь по SSH и саму команду. Кнопка не должна прятать то, чему учим.

## Практика на сервере

- Сначала комната: просьба, время, одна кнопка. Терминала до включения сервера нет.
- Потом рабочий стол: один шаг слева, терминал справа. Оранжевая кнопка на экране одна. На средних шагах «Сделано, к шагу N» только обведена, а проверка доступна тихой ссылкой.
- Замечание стоит первым в карточке и называет, что осталось. Подсказка под ним закрыта.
- Витрина открывается только после зачёта и этапа. Тренировка заканчивается списком внутри карточки.
- Корпус монитора у всех серверов одного цвета. Серверы различаются именами.
