# Стек проекта MusMetaEdit

## Назначение

MusMetaEdit - веб-приложение для чтения и редактирования метаданных аудиофайлов. Сейчас проект ориентирован на MP3-файлы, включая работу с обложками треков.

## Основной стек

- Next.js 16.2.4
- React 19.2.4
- React DOM 19.2.4
- TypeScript 5
- Tailwind CSS 4
- PostCSS с `@tailwindcss/postcss`

## Архитектура

- Next.js App Router
- Route group `(web)` для страниц
- Клиентские экраны вынесены в `app/screens/`
- Общие компоненты, константы, интерфейсы и browser-safe утилиты находятся в `app/shared/`
- Чтение и изменение MP3 выполняются локально в screen-owned Web Worker
- Исполняемых API routes и слоя `app/shared/api/` сейчас нет
- При появлении серверной функции API routes будут использовать Next.js Route Handlers в
  `app/(api)/api/`
- Alias импортов: `@/*` указывает на корень проекта

## Работа с аудио и метаданными

- `music-metadata` - чтение и проверка аудиометаданных в Web Worker
- `mp3tag.js` - запись ID3v2.3-метаданных в MP3 в Web Worker
- Browser image APIs - проверка и нормализация обложек
- `jszip` - создание ZIP-архива в Web Worker
- Main thread - React state, очередь, предварительная валидация, object URLs и запуск скачивания

## Поддерживаемые форматы

- Аудио: MP3
- MIME-типы аудио: `audio/mpeg`, `audio/mp3`
- Входные replacement-обложки: JPEG, PNG, WebP
- Нормализованная replacement-обложка: JPEG, максимум 500 x 500, quality 82
- Другие аудиоформаты не поддерживаются

## Ограничения файлов

- Максимальный размер одного аудиофайла: 20 MB
- Максимальный размер replacement-обложки: 5 MB
- Максимум аудиофайлов в пакетной обработке: 20
- Максимальный общий размер пакетной загрузки: 200 MB

## UI и стили

- Tailwind CSS 4
- `clsx` - условная сборка CSS-классов
- `tailwind-merge` - безопасное объединение Tailwind-классов

## Качество кода

- ESLint 9
- `eslint-config-next` 16.2.4
- `eslint-config-prettier`
- Prettier 3.8.3
- TypeScript strict mode

## Скрипты

```bash
npm run dev
npm run build
npm run start
npm run lint
npm run format
npm run format:check
```

## Среда выполнения

- Next.js обслуживает веб-приложение
- Browser main thread управляет UI, файлами и жизненным циклом worker client
- Web Worker последовательно читает и записывает MP3, нормализует обложки, проверяет результат и
  создаёт ZIP
- Выбранные MP3, встроенные обложки, имена файлов и значения тегов не отправляются на сервер
- Browser и Worker код не должны импортировать Node-only модули или server-only утилиты
