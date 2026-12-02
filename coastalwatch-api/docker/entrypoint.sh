#!/bin/sh
set -e

echo "==> Starting BAKAWATCH API..."

# Generate app key if not set
if [ -z "$APP_KEY" ]; then
    echo "==> Generating app key..."
    php artisan key:generate --force
fi

# Cache config and routes
echo "==> Clearing config cache..."
php artisan config:clear || echo "Config clear failed — continuing"

echo "==> Caching config..."
php artisan config:cache || echo "Config cache failed — continuing"

echo "==> Caching routes..."
php artisan route:cache || echo "Route cache failed — continuing"

# Run migrations — allow failure on first boot (DB may not be ready)
echo "==> Running migrations..."
php artisan migrate --force || echo "Migration failed — will retry on next boot"

if [ "${RUN_MANGROVE_INVENTORY_SEEDER:-false}" = "true" ]; then
    echo "==> Seeding January–November mangrove inventory..."
    php artisan db:seed --class='Database\Seeders\MangroveInventoryJanuaryNovemberSeeder' --force
fi

# Set storage permissions
echo "==> Setting permissions..."
mkdir -p /var/www/html/storage/logs
mkdir -p /var/www/html/storage/framework/cache
mkdir -p /var/www/html/storage/framework/sessions
mkdir -p /var/www/html/storage/framework/views
chmod -R 775 /var/www/html/storage || true
chmod -R 775 /var/www/html/bootstrap/cache || true

# Create storage symlink
php artisan storage:link || true

echo "==> Launching supervisord..."
exec /usr/bin/supervisord -c /etc/supervisord.conf
