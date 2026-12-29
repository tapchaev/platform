<?php
// Корзина живёт в сессии посетителя, заказ попадает в базу после оплаты.
session_start();
$cart = $_SESSION['cart'] ?? [];
?>
<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <title>Корзина · istore</title>
  <link rel="stylesheet" href="css/style.css">
</head>
<body>
  <h1>Корзина</h1>
  <p>Товаров в корзине: <?= count($cart) ?></p>
  <p><a href="index.php">На главную</a></p>
</body>
</html>
