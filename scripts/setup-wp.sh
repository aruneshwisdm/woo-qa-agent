#!/bin/bash
set -e

echo "Setting up WordPress + WooCommerce environment..."

# Start wp-env
npx wp-env start

# Wait for WordPress to be ready
echo "Waiting for WordPress..."
until curl -s http://localhost:8889 > /dev/null 2>&1; do
  sleep 1
done

# Seed test data
bash scripts/seed-data.sh

echo ""
echo "WordPress is ready at http://localhost:8889"
echo "Admin: http://localhost:8889/wp-admin (admin/password)"
echo ""
