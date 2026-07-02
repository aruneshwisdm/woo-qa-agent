#!/bin/bash
set -e

echo "Seeding WooCommerce test data..."

# Create a simple product
npx wp-env run cli -- wp wc product create \
  --name="Test Simple Product" \
  --type=simple \
  --regular_price=19.99 \
  --status=publish \
  --user=1 2>/dev/null || echo "Product may already exist"

# Disable taxes and coupons for simpler testing
npx wp-env run cli -- wp option update woocommerce_calc_taxes no
npx wp-env run cli -- wp option update woocommerce_enable_coupons no

# Enable cash on delivery (no gateway setup needed)
npx wp-env run cli -- wp option update woocommerce_cod_settings '{"enabled":"yes","title":"Cash on delivery","description":"Pay with cash upon delivery."}' --format=json 2>/dev/null || true

# Create a customer user
npx wp-env run cli -- wp user create customer customer@example.com \
  --role=customer \
  --user_pass=password 2>/dev/null || echo "Customer user may already exist"

# Set up WooCommerce pages
npx wp-env run cli -- wp wc tool run install_pages --user=1 2>/dev/null || true

echo "Seed data complete!"
