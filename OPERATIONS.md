# Публикация Creepstry

## Сайт

В GitHub Pages источником должен быть GitHub Actions. Укажите основной домен `maybenextime.online` в Settings → Pages и включите Enforce HTTPS. При публикации через Actions настройка в GitHub определяет адрес независимо от CNAME. Сохраните четыре A-записи для корня и CNAME для www.

После каждого пуша в main сборка Publish Creepstry запускает тесты, создаёт dist и публикует его содержимое. Можно повторить запуск через Actions → Publish Creepstry → Run workflow. Сборка по умолчанию использует https://api.maybenextime.online. Если меняете домен, согласуйте build.mjs, wrangler.jsonc, список разрешённых источников в api.mjs и настройки Pages.

## API

Для автоматической публикации в Cloudflare подключите репозиторий maybenextimeee/creepstry в Workers & Pages как Worker. Имя проекта — creepstry-api. Ветка — main, корневая папка — корень репозитория. Команда сборки — `node --test`. Команда публикации — `npx wrangler deploy`. Если Worker уже создан через терминал, подключите Git в Settings → Builds существующего Worker. Не создавайте второй проект с тем же адресом.

Для ручной публикации с Node.js 24 и npm используйте `npx wrangler login` и `npx wrangler deploy` из корня проекта. Аккаунт Cloudflare должен содержать активную зону maybenextime.online. При первой публикации Wrangler привяжет api.maybenextime.online и создаст SQLite Durable Object. Не создавайте для api отдельную запись на GitHub Pages.

Переменные STEAM_KEY и OPENDOTA_KEY необязательны. Добавляйте их только в Secrets самого Worker. Вход Steam OpenID и загрузка публичных игр из OpenDota работают без этих ключей. Без STEAM_KEY нельзя во всех случаях отличить закрытую историю от пустой. При отсутствии OPENDOTA_KEY действуют публичные лимиты OpenDota.

## Проверка

1. Откройте https://api.maybenextime.online/api/health и проверьте поле ok.
2. Откройте https://maybenextime.online/ и выполните вход в Steam. После возврата проверьте SteamID, историю и страницу матча. При отсутствии матчей проверьте доступность публичной истории в настройках Dota 2.
3. Выйдите и обновите страницу. Должен появиться экран входа.

## Локальная разработка

Для запуска используйте Node.js 24 и команду `node server.mjs`, затем http://localhost:4173. Порт 4173 доступен только на локальном компьютере. Поддерживаются `node --env-file=.env server.mjs` и конфигурация F5. Не публикуйте .env и .local. Локальные сессии хранятся до перезапуска, в Cloudflare — в SQLite. Срок входа составляет сутки.
