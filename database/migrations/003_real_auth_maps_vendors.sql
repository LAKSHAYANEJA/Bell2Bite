-- ============================================================================
-- BELL2BITE Migration 003: Real User Auth + Email OTP, AfterClass Real-Host Map,
-- and Shop / Canteen / Restaurant / Food Booth Admin Portal
-- ============================================================================

-- 1. Real User Credentials, Email Verification & Onboarding Completion
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS password_hash TEXT,
  ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS department_or_batch TEXT,
  ADD COLUMN IF NOT EXISTS campus_name TEXT,
  ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;

UPDATE users
SET
  is_demo = true,
  email_verified = true,
  email_verified_at = COALESCE(email_verified_at, now()),
  onboarding_completed = true
WHERE auth_subject LIKE 'demo:%';

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower_unique
  ON users (lower(email))
  WHERE email IS NOT NULL;

-- 2. Email OTP Tokens (Signup Verification, Forgot Password Reset, Partner Verify)
CREATE TABLE IF NOT EXISTS email_otp_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('signup_verify', 'password_reset', 'vendor_verify')),
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  attempts SMALLINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_otp_lookup
  ON email_otp_tokens (lower(email), purpose, created_at DESC);

-- 3. AfterClass Open Tables: Real-User Map Coordinates & Non-Demo Visibility Flag
ALTER TABLE open_tables
  ADD COLUMN IF NOT EXISTS show_on_map BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS map_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS map_lng DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;

UPDATE open_tables ot
SET is_demo = true
FROM users u
WHERE ot.host_user_id = u.id
  AND (u.is_demo = true OR u.auth_subject LIKE 'demo:%');

-- 4. Partner / Vendor Venues (Shops, Canteens, Restaurants, Food Booths)
CREATE TABLE IF NOT EXISTS vendor_venues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 100),
  venue_type TEXT NOT NULL CHECK (venue_type IN ('shop', 'canteen', 'restaurant', 'food_booth')),
  campus_zone_id TEXT NOT NULL,
  address_line TEXT NOT NULL CHECK (char_length(address_line) BETWEEN 2 AND 180),
  map_lat DOUBLE PRECISION,
  map_lng DOUBLE PRECISION,
  opening_time TEXT NOT NULL DEFAULT '08:00',
  closing_time TEXT NOT NULL DEFAULT '22:00',
  avg_prep_minutes SMALLINT NOT NULL DEFAULT 10 CHECK (avg_prep_minutes BETWEEN 2 AND 90),
  is_open_now BOOLEAN NOT NULL DEFAULT true,
  busy_mode TEXT NOT NULL DEFAULT 'normal' CHECK (busy_mode IN ('normal', 'busy', 'paused')),
  veg_friendly BOOLEAN NOT NULL DEFAULT true,
  contact_phone TEXT,
  banner_tagline TEXT,
  description TEXT,
  rights JSONB NOT NULL DEFAULT '{"can_edit_menu":true,"can_manage_orders":true,"can_toggle_store":true,"can_view_insights":true}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vendor_venues_owner ON vendor_venues (owner_user_id);
CREATE INDEX IF NOT EXISTS idx_vendor_venues_zone ON vendor_venues (campus_zone_id, is_open_now);

-- 5. Vendor Staff & Granular Portal Rights
CREATE TABLE IF NOT EXISTS vendor_staff_rights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id UUID NOT NULL REFERENCES vendor_venues(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  staff_email TEXT NOT NULL,
  staff_name TEXT NOT NULL,
  staff_role TEXT NOT NULL CHECK (staff_role IN ('owner', 'manager', 'cashier', 'viewer')),
  can_manage_menu BOOLEAN NOT NULL DEFAULT true,
  can_manage_orders BOOLEAN NOT NULL DEFAULT true,
  can_toggle_store BOOLEAN NOT NULL DEFAULT true,
  can_view_insights BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_vendor_staff_venue_email UNIQUE (venue_id, staff_email)
);

CREATE INDEX IF NOT EXISTS idx_vendor_staff_user ON vendor_staff_rights (user_id);

-- 6. Vendor Menu Items & Live Deals
CREATE TABLE IF NOT EXISTS vendor_menu_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id UUID NOT NULL REFERENCES vendor_venues(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 90),
  category TEXT NOT NULL DEFAULT 'Quick Bites',
  cuisine TEXT NOT NULL DEFAULT 'south_indian',
  price_inr INTEGER NOT NULL CHECK (price_inr BETWEEN 5 AND 5000),
  prep_minutes SMALLINT NOT NULL DEFAULT 8 CHECK (prep_minutes BETWEEN 1 AND 90),
  is_veg BOOLEAN NOT NULL DEFAULT true,
  is_available BOOLEAN NOT NULL DEFAULT true,
  discount_percent SMALLINT NOT NULL DEFAULT 0 CHECK (discount_percent BETWEEN 0 AND 80),
  description TEXT,
  image_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vendor_menu_venue ON vendor_menu_items (venue_id, is_available);

-- 7. Live Student Break Pickup Orders (shared between Student App & Shop Owner Portal)
CREATE TABLE IF NOT EXISTS campus_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  venue_id UUID REFERENCES vendor_venues(id) ON DELETE SET NULL,
  venue_name TEXT NOT NULL,
  items JSONB NOT NULL,
  total_inr INTEGER NOT NULL CHECK (total_inr >= 0),
  pickup_window_label TEXT NOT NULL,
  pickup_code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'placed' CHECK (status IN ('placed', 'preparing', 'ready_for_pickup', 'picked_up', 'cancelled')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_campus_orders_venue ON campus_orders (venue_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_campus_orders_student ON campus_orders (student_user_id, created_at DESC);
