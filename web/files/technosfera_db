-- Учебная база магазина istore, курс CyberObarg. Все люди и заказы вымышлены.
DROP DATABASE IF EXISTS technosfera_db;
CREATE DATABASE technosfera_db CHARACTER SET utf8mb4;
USE technosfera_db;

CREATE TABLE users (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE
);
CREATE TABLE categories (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL
);
CREATE TABLE products (
  id INT PRIMARY KEY AUTO_INCREMENT,
  category_id INT NOT NULL,
  name VARCHAR(100) NOT NULL,
  price INT NOT NULL,
  FOREIGN KEY (category_id) REFERENCES categories(id)
);
CREATE TABLE orders (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  created_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE TABLE order_items (
  id INT PRIMARY KEY AUTO_INCREMENT,
  order_id INT NOT NULL,
  product_id INT NOT NULL,
  quantity INT NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id),
  FOREIGN KEY (product_id) REFERENCES products(id)
);
CREATE TABLE reviews (
  id INT PRIMARY KEY AUTO_INCREMENT,
  product_id INT NOT NULL,
  user_id INT NOT NULL,
  body VARCHAR(255) NOT NULL,
  FOREIGN KEY (product_id) REFERENCES products(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

INSERT INTO users (name, email) VALUES
  ('Марьям', 'maryam@example.com'), ('Адам', 'adam@example.com'), ('Лиза', 'liza@example.com');
INSERT INTO categories (name) VALUES ('Звук'), ('Для работы'), ('Свет');
INSERT INTO products (category_id, name, price) VALUES
  (1, 'Наушники', 4990), (2, 'Клавиатура', 6490), (3, 'Лампа', 2990);
INSERT INTO orders (user_id, created_at) VALUES
  (1, '2024-05-20 10:15:00'), (2, '2024-05-21 18:40:00'), (3, '2024-05-23 09:05:00');
INSERT INTO order_items (order_id, product_id, quantity) VALUES
  (1, 1, 1), (2, 2, 1), (2, 3, 2), (3, 1, 1);
INSERT INTO reviews (product_id, user_id, body) VALUES
  (1, 1, 'Звук чистый, доставили за день.'), (3, 2, 'Свет мягкий, беру вторую.');
