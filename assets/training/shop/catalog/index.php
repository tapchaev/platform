<?php $groups = ['Звук', 'Для работы', 'Свет']; ?>
<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <title>Каталог · istore</title>
  <link rel="stylesheet" href="../css/catalog.css">
</head>
<body>
  <h1>Каталог</h1>
  <ul>
    <?php foreach ($groups as $group): ?>
      <li><?= htmlspecialchars($group) ?></li>
    <?php endforeach ?>
  </ul>
</body>
</html>
