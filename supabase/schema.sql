-- Sainex LED TV Manufacturing Point — Supabase PostgreSQL Schema
-- Run this script once in your Supabase SQL Editor to create all tables with RLS enabled.

create table if not exists public.sainex_products (
  id text primary key,
  sku text not null,
  size text not null,
  brand_series text not null,
  name text not null,
  panel_type text not null,
  original_price integer not null,
  price integer not null,
  discount text not null,
  discount_percent integer not null,
  subsidy_percent integer not null,
  total_subsidy integer not null,
  default_months integer not null,
  monthly_subsidy integer not null,
  exchange_bonus integer not null default 0,
  cashback integer not null default 0,
  offer_type text not null,
  extra_badge text not null default '',
  resolution text not null default '',
  sound text not null default '',
  connectivity text not null default '',
  warranty text not null default '',
  image_url text not null default '',
  in_stock boolean not null default true,
  available_districts jsonb not null default '[]'::jsonb,
  district_hub_offers jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.sainex_offers (
  id text primary key,
  size text not null,
  title text not null,
  type text not null,
  discount_percentage integer not null,
  subsidy_percent integer not null,
  subsidy_months integer not null,
  monthly_subsidy integer not null,
  total_subsidy integer not null,
  exchange_bonus integer not null default 0,
  cashback integer not null default 0,
  original_price integer not null,
  offer_price integer not null,
  model text not null,
  description text not null default '',
  badge text not null default '',
  discount_badge text not null default '',
  valid_until text not null default '2026-12-31',
  created_at timestamptz not null default now()
);

create table if not exists public.sainex_applications (
  id text primary key,
  full_name text not null,
  mobile text not null,
  email text not null,
  address text not null,
  state text not null default 'Maharashtra',
  district text not null,
  pincode text not null,
  application_type text not null default '50%-80% Monthly Subsidy',
  selected_item text not null default '',
  tv_model text not null default '',
  subsidy_percent integer not null,
  subsidy_months integer not null,
  total_subsidy_amount integer not null,
  monthly_subsidy_amount integer not null,
  exchange_included text not null default 'No',
  purchase_date text not null default '',
  purchase_invoice_details text not null default '',
  documents jsonb not null default '[]'::jsonb,
  referral_code text not null default '',
  referred_by text not null default '',
  welcome_referral_bonus integer not null default 0,
  referral_bonus_points integer not null default 0,
  referrals_count integer not null default 0,
  referred_friends jsonb not null default '[]'::jsonb,
  redeemed_points integer not null default 0,
  redeemed_coupons jsonb not null default '[]'::jsonb,
  email_notifications jsonb not null default '[]'::jsonb,
  status text not null default 'Submitted',
  date text not null,
  admin_remarks text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_sainex_applications_mobile on public.sainex_applications (mobile);
create index if not exists idx_sainex_applications_email on public.sainex_applications (email);
create index if not exists idx_sainex_applications_referral_code on public.sainex_applications (referral_code);

create table if not exists public.sainex_messages (
  id text primary key,
  name text not null,
  email text not null,
  mobile text not null default '',
  message text not null,
  date text not null,
  status text not null default 'Unread',
  created_at timestamptz not null default now()
);

create table if not exists public.sainex_email_logs (
  id text primary key,
  recipient text not null,
  recipient_type text not null default 'Owner',
  status_trigger text not null default 'Submitted',
  subject text not null,
  preview_text text not null default '',
  html_body text not null default '',
  status text not null default 'Delivered',
  application_id text,
  applicant_name text,
  sent_at timestamptz not null default now(),
  delivery_type text not null default 'Internal Service',
  details jsonb not null default '{}'::jsonb
);

create table if not exists public.sainex_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Enable Row Level Security (server accesses via SUPABASE_SERVICE_ROLE_KEY)
alter table public.sainex_products enable row level security;
alter table public.sainex_offers enable row level security;
alter table public.sainex_applications enable row level security;
alter table public.sainex_messages enable row level security;
alter table public.sainex_email_logs enable row level security;
alter table public.sainex_settings enable row level security;

-- Private storage bucket for uploaded applicant invoice & KYC documents
insert into storage.buckets (id, name, public)
values ('sainex-documents', 'sainex-documents', false)
on conflict (id) do nothing;

