#!/usr/bin/env python3
"""Учебный обработчик фотографий из курса CyberObarg.

Берёт снимки из очереди, «обрабатывает» и убирает в папку готовых.
Пустой файл считается повреждённым: о нём остаётся строка CRITICAL в журнале.
"""
import logging
import time
from pathlib import Path

QUEUE = Path('/var/photostock/queue')
DONE = Path('/var/photostock/processed')
BROKEN = Path('/var/photostock/broken')

logging.basicConfig(filename='/var/log/photostock_errors.log', level=logging.INFO,
                    format='%(asctime)s %(levelname)s %(message)s')


def process(photo):
    if photo.stat().st_size == 0:
        logging.critical('Не удалось обработать %s: файл пустой', photo.name)
        photo.rename(BROKEN / photo.name)
        return
    time.sleep(1)  # здесь была бы настоящая обработка
    photo.rename(DONE / photo.name)
    logging.info('Готово: %s', photo.name)


def main():
    for folder in (QUEUE, DONE, BROKEN):
        folder.mkdir(parents=True, exist_ok=True)
    while True:
        for photo in sorted(p for p in QUEUE.iterdir() if p.is_file()):
            process(photo)
        time.sleep(5)


if __name__ == '__main__':
    main()
