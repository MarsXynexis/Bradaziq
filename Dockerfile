# syntax=docker/dockerfile:1

FROM php:8.4-cli-alpine AS builder

WORKDIR /app

COPY --from=mlocati/php-extension-installer:2 /usr/bin/install-php-extensions /usr/local/bin/
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

RUN apk add --no-cache nodejs npm git unzip \
    && install-php-extensions pdo_pgsql pgsql gd intl zip pcntl bcmath opcache

COPY composer.json composer.lock ./
RUN composer install --no-dev --prefer-dist --no-interaction --no-scripts --optimize-autoloader

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Dummy build-only env so Wayfinder generates typed routes without runtime secrets.
RUN composer dump-autoload --optimize --no-dev \
    && APP_ENV=production \
       APP_KEY=base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= \
       DB_CONNECTION=sqlite \
       DB_DATABASE=:memory: \
       npm run build \
    && rm -rf node_modules

FROM php:8.4-fpm-alpine AS runtime

ENV TZ=Asia/Jakarta
WORKDIR /var/www/html

COPY --from=mlocati/php-extension-installer:2 /usr/bin/install-php-extensions /usr/local/bin/

RUN apk add --no-cache tzdata \
    && cp /usr/share/zoneinfo/Asia/Jakarta /etc/localtime \
    && echo "Asia/Jakarta" > /etc/timezone \
    && install-php-extensions pdo_pgsql pgsql gd intl zip pcntl bcmath opcache

COPY docker/php/php.ini /usr/local/etc/php/conf.d/99-erp.ini
COPY docker/php/www.conf /usr/local/etc/php-fpm.d/zz-erp.conf
COPY --from=builder /app /var/www/html
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh \
    && mkdir -p storage/app/private/documents storage/app/private/po storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache \
    && chown -R www-data:www-data storage bootstrap/cache

EXPOSE 9000 8080

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["php-fpm"]
