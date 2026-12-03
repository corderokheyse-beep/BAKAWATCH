FROM php:8.3-fpm-alpine

# Install system dependencies
RUN apk add --no-cache \
    nginx \
    curl \
    libpng-dev \
    libzip-dev \
    zip \
    unzip \
    postgresql-dev \
    postgresql-client \
    oniguruma-dev \
    supervisor

# Install PHP extensions
RUN docker-php-ext-install \
    pdo \
    pdo_pgsql \
    pgsql \
    mbstring \
    exif \
    pcntl \
    bcmath \
    gd \
    zip \
    opcache

# Configure PHP-FPM to listen on TCP 9000 instead of a socket
RUN sed -i 's|listen = /var/run/php/php-fpm.sock|listen = 127.0.0.1:9000|g' \
    /usr/local/etc/php-fpm.d/www.conf || true; \
    echo '[www]' > /usr/local/etc/php-fpm.d/zz-render.conf; \
    echo 'listen = 127.0.0.1:9000' >> /usr/local/etc/php-fpm.d/zz-render.conf

# Allow up to 5 x 10MB photo uploads in PHP (defaults are 2M / 8M)
RUN printf "upload_max_filesize = 12M\npost_max_size = 64M\nmax_file_uploads = 20\n" \
    > /usr/local/etc/php/conf.d/zz-uploads.ini

# Install Composer
COPY --from=composer:latest /usr/bin/composer /usr/bin/composer

# Set working directory
WORKDIR /var/www/html

# Copy application files
COPY . .

# Install PHP dependencies
RUN composer install --no-dev --optimize-autoloader --no-interaction

# Set permissions
RUN mkdir -p storage/logs storage/framework/cache storage/framework/sessions storage/framework/views \
    && chown -R www-data:www-data /var/www/html \
    && chmod -R 755 /var/www/html/storage \
    && chmod -R 755 /var/www/html/bootstrap/cache

# Copy nginx config
COPY docker/nginx.conf /etc/nginx/nginx.conf

# Copy supervisor config
COPY docker/supervisord.conf /etc/supervisord.conf

# Copy entrypoint
COPY docker/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

EXPOSE 8000

ENTRYPOINT ["/entrypoint.sh"]
