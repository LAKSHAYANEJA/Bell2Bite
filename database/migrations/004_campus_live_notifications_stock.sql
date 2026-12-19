-- ============================================================================
-- BELL2BITE Migration 004: Colleges & Custom Spots Registry (Village/City),
-- Multi-Location Preferences, Teacher/Staff Persona, Menu Stock & Shop Closure,
-- Order Numbering & Details, AfterClass Partner Reservations, & Live Notifications
-- ============================================================================

-- 1. Colleges / Campuses Registry (supports cities, towns & rural villages via Photon/OSM/Elastic)
CREATE TABLE IF NOT EXISTS colleges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 160),
  short_name TEXT,
  place_label TEXT NOT NULL,
  osm_place_id TEXT UNIQUE,
  city_or_village TEXT,
  district TEXT,
  state TEXT,
  pincode TEXT,
  country TEXT NOT NULL DEFAULT 'India',
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  admin_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  admin_verified BOOLEAN NOT NULL DEFAULT false,
  search_tsv TSVECTOR GENERATED ALWAYS AS (
    to_tsvector(
      'simple',
      coalesce(name, '') || ' ' ||
      coalesce(short_name, '') || ' ' ||
      coalesce(place_label, '') || ' ' ||
      coalesce(city_or_village, '') || ' ' ||
      coalesce(district, '') || ' ' ||
      coalesce(state, '') || ' ' ||
      coalesce(pincode, '')
    )
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_colleges_search_tsv ON colleges USING GIN (search_tsv);
CREATE INDEX IF NOT EXISTS idx_colleges_coords ON colleges (lat, lng);
CREATE INDEX IF NOT EXISTS idx_colleges_admin ON colleges (admin_user_id);

-- 2. College-Specific Campus Spots (e.g., PU Student Center StuC, IITH Tower, BITS Clock Tower)
CREATE TABLE IF NOT EXISTS campus_spots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  college_id UUID NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  category TEXT NOT NULL DEFAULT 'landmark' CHECK (
    category IN ('gate', 'canteen_hub', 'academic_block', 'hostel_hub', 'landmark')
  ),
  map_lat DOUBLE PRECISION NOT NULL,
  map_lng DOUBLE PRECISION NOT NULL,
  description TEXT,
  created_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  is_official BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_campus_spot_college_name UNIQUE (college_id, name)
);

CREATE INDEX IF NOT EXISTS idx_campus_spots_college ON campus_spots (college_id, created_at ASC);

-- 3. User Persona (student / teacher / staff) & Multi-Location Subscriptions
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS campus_persona TEXT NOT NULL DEFAULT 'student'
    CHECK (campus_persona IN ('student', 'teacher', 'staff')),
  ADD COLUMN IF NOT EXISTS primary_college_id UUID REFERENCES colleges(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS selected_locations JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS managed_college_id UUID REFERENCES colleges(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_users_primary_college ON users (primary_college_id);

-- 4. Vendor Venues: College Link, Custom Spot Link, Pin-Pointed Address, & Shop Closure Modes
ALTER TABLE vendor_venues
  ADD COLUMN IF NOT EXISTS college_id UUID REFERENCES colleges(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS college_name TEXT,
  ADD COLUMN IF NOT EXISTS campus_spot_id UUID REFERENCES campus_spots(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS campus_spot_name TEXT,
  ADD COLUMN IF NOT EXISTS exact_landmark TEXT,
  ADD COLUMN IF NOT EXISTS service_areas JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS shop_status TEXT NOT NULL DEFAULT 'open'
    CHECK (shop_status IN ('open', 'temporarily_closed', 'permanently_closed')),
  ADD COLUMN IF NOT EXISTS closure_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_vendor_venues_college ON vendor_venues (college_id, shop_status);
CREATE INDEX IF NOT EXISTS idx_vendor_venues_spot ON vendor_venues (campus_spot_id);

-- 5. Vendor Menu Items: Live Stock Quantity & Sold-Out Status
ALTER TABLE vendor_menu_items
  ADD COLUMN IF NOT EXISTS stock_quantity INTEGER CHECK (stock_quantity IS NULL OR stock_quantity >= 0),
  ADD COLUMN IF NOT EXISTS is_sold_out BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS tags JSONB NOT NULL DEFAULT '[]'::jsonb;

-- 6. Campus Orders: Human Order Number Sequence & Student Snapshot
CREATE SEQUENCE IF NOT EXISTS campus_order_number_seq START 1001;

ALTER TABLE campus_orders
  ADD COLUMN IF NOT EXISTS order_number TEXT,
  ADD COLUMN IF NOT EXISTS student_name TEXT,
  ADD COLUMN IF NOT EXISTS student_persona TEXT DEFAULT 'student';

UPDATE campus_orders
SET order_number = 'B2B-' || lpad(nextval('campus_order_number_seq')::text, 4, '0')
WHERE order_number IS NULL;

CREATE INDEX IF NOT EXISTS idx_campus_orders_number ON campus_orders (order_number);

-- 7. AfterClass Open Tables: Custom College/Spot Links & Partner Venue Reservation Ack/Soft-Reject
ALTER TABLE open_tables
  ADD COLUMN IF NOT EXISTS college_id UUID REFERENCES colleges(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS campus_spot_id UUID REFERENCES campus_spots(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS custom_spot_name TEXT,
  ADD COLUMN IF NOT EXISTS target_audience TEXT NOT NULL DEFAULT 'students_primary'
    CHECK (target_audience IN ('students_primary', 'all_campus')),
  ADD COLUMN IF NOT EXISTS partner_venue_id UUID REFERENCES vendor_venues(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS partner_ack_status TEXT NOT NULL DEFAULT 'none'
    CHECK (partner_ack_status IN ('none', 'pending', 'acknowledged', 'accepted', 'declined')),
  ADD COLUMN IF NOT EXISTS partner_decline_reason TEXT,
  ADD COLUMN IF NOT EXISTS partner_responded_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS partner_responded_by UUID REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_open_tables_partner_venue
  ON open_tables (partner_venue_id, partner_ack_status, created_at DESC);

-- 8. Real-Time User & Partner Notifications Hub
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (
    category IN (
      'order_placed',
      'order_status',
      'afterclass_request',
      'afterclass_decision',
      'afterclass_invitation',
      'afterclass_venue_response',
      'cravegraph_major',
      'new_restaurant',
      'campus_spot_update',
      'system_notice'
    )
  ),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread
  ON notifications (recipient_user_id, is_read, created_at DESC);
