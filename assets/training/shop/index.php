<?php
// Учебный магазин из курса CyberObarg. Заказы лежат в базе technosfera_db.
$goods = [['Наушники', 4990], ['Клавиатура', 6490], ['Лампа', 2990]];
?>
<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <title>istore</title>
  <link rel="stylesheet" href="css/style.css">
</head>
<body>
  <h1>istore</h1>
  <ul>
    <?php foreach ($goods as [$name, $price]): ?>
      <li><?= htmlspecialchars($name) ?>, <?= $price ?> ₽</li>
    <?php endforeach ?>
  </ul>
  <p><a href="catalog/">Каталог</a> <a href="cart.php">Корзина</a></p>
  <script src="js/main.js"></script>
</body>
</html>
