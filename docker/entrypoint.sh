#!/bin/sh
set -e

mkdir -p \
    storage/app/private/documents \
    storage/app/private/po \
    storage/framework/cache/data \
    storage/framework/sessions \
    storage/framework/views \
    storage/logs \
    bootstrap/cache

# Sync Vite assets into shared volume so Caddy always serves the latest build without downtime gaps.
if [ "$1" = "php-fpm" ] && [ -d /shared-public ]; then
    cp -a /var/www/html/public/. /shared-public/
fi

if [ "${APP_ENV:-production}" = "production" ] && [ -n "${APP_KEY:-}" ]; then
    php artisan config:cache
    php artisan route:cache
    php artisan view:cache
fi

chown -R www-data:www-data storage bootstrap/cache

exec "$@"
