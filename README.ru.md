<div align="center">

<img src="icon.svg" width="68" alt="">

# Code Mentor

**Проверка кода, просмотр исправлений и аудит выбранных файлов в DeepSeek Harness**

[![Релиз](https://img.shields.io/github/v/release/mortvyyded/dsh-code-mentor?color=2860ac&label=release)](https://github.com/mortvyyded/dsh-code-mentor/releases/latest)
![DSH](https://img.shields.io/badge/DSH-0.4.0--rc.1%20%5E-263348)
![Языки](https://img.shields.io/badge/интерфейс-English%20%2F%20Русский%20%2F%20中文-177757)

[English](README.md) · **Русский** · [中文](README.zh.md) · [Скачать](https://github.com/mortvyyded/dsh-code-mentor/releases/latest) · [Сообщить об ошибке](https://github.com/mortvyyded/dsh-code-mentor/issues)

</div>

![Редактор Code Mentor с примером на Python](docs/editor-ru.png)

## Возможности

| Задача | Что получится |
| --- | --- |
| **Проверить и исправить** | Откройте файл или вставьте фрагмент. Просмотрите изменения и примените выбранные правки в редакторе. |
| **Объяснить или упростить** | Получите разбор кода по смысловым блокам или предложение по упрощению с сохранением поведения. |
| **Аудит выбранных файлов** | Выберите файлы, при желании уточните задачу и проверьте выводы по строкам и карте покрытия. Отчёт можно развернуть и скопировать. |
| **Прогресс** | Открывайте сохранённые аудиты по проектам и сравнивайте оценки. В разделе качества аудитов самооценки учитываются отдельно. |

## Установка

Понадобится DeepSeek Harness с настроенной моделью и профилем Desktop либо Web. Версия DSH по манифесту — `^0.4.0-rc.1`. Для отдельной HTML-сводки нужен Python 3.10+ с командой `python`.

1. Скачайте **[dsh-code-mentor-0.3.3.tgz](https://github.com/mortvyyded/dsh-code-mentor/releases/download/v0.3.3/dsh-code-mentor-0.3.3.tgz)**. Откройте терминал в папке загрузок.
2. Закройте DSH Desktop и выполните команду. Для DSH Web замените `desktop` на `web`.

```sh
dsh plugin --profile desktop add ./dsh-code-mentor-0.3.3.tgz
```

Пакет не опубликован в npm, поэтому `dsh plugin add dsh-code-mentor` его не найдёт. Можно установить прямо с GitHub: `dsh plugin --profile desktop add https://github.com/mortvyyded/dsh-code-mentor`.

3. Запустите DSH и откройте **Code Mentor**. Нажмите **Пример с ошибками** → **Проверить и исправить**. Сначала просмотрите изменения. Применение правок меняет только текст в редакторе.

## Аудит проекта

Папку можно выбрать в форме аудита. Для частых проектов создайте файл `~/.dsh/code-mentor/projects.md` с таблицей абсолютных путей.

```markdown
| Проект | Путь |
| --- | --- |
| Пример | D:/Projects/Example |
```

По умолчанию данные хранятся в `~/.dsh/code-mentor`. Чтобы открыть существующую историю, укажите её рабочую папку в параметре `workspacePath`. Перед переносом сохраните резервную копию. [Настройка и хранение данных](docs/DETAIL.ru.md)

**Конфиденциальность.** Сканер читает подходящие файлы локально для построения списка. Задание и выбранный код получает модель, настроенная в DSH. Перепроверка может отправить дополнительные фрагменты из тех же файлов и потребовать до трёх дополнительных запросов. Перед запуском исключите секреты. Совпадение цитаты со снимком подтверждает текст. Выводы модели проверяйте тестами.

## Разработка

Для `npm test` нужны актуальная версия Node.js и Python в PATH. Для браузерной проверки необходимы React 18, React DOM 18, Playwright Core и выделенный Chromium Headless Shell. Укажите каталог node_modules в `CM_BROWSER_ENV`, а исполняемый файл в `CM_CHROMIUM_EXE`.

```sh
npm test
node tests/browser-ui-0.3.1.mjs
npm pack --ignore-scripts
```
