# Supabase Setup

This folder contains the database and Edge Function structure for the ordering system.

Run the migrations in a Supabase project, then configure these secrets:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `PUBLIC_SITE_URL`
- `XENDIT_SECRET_KEY`
- `XENDIT_WEBHOOK_TOKEN`

Payment behavior:

- Cash orders are not marked paid until staff records collection.
- Manual GCash orders stay `for_verification` until an authorized admin approves the proof.
- GCash online orders stay `awaiting_gateway` until `xendit-webhook` receives a verified paid event.

Recommended storage buckets:

- `product-images` for optimized menu images.
- `payment-proofs` for private manual GCash receipt uploads.
- `branding` for logo, banner, and QR code assets.
