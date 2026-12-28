-- LedgerFlow Accounting System — Supabase (PostgreSQL) Schema
-- Run this in your free Supabase project's SQL Editor.

-- 1. Exchange Rates
CREATE TABLE IF NOT EXISTS exchange_rates (
  currency TEXT PRIMARY KEY,
  rate_to_lyd NUMERIC(14, 6) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO exchange_rates (currency, rate_to_lyd) VALUES
  ('LYD', 1.000000),
  ('USD', 6.700000),
  ('EUR', 7.200000)
ON CONFLICT (currency) DO NOTHING;

-- 2. Chart of Accounts
CREATE TABLE IF NOT EXISTS accounts (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('Asset', 'Liability', 'Equity', 'Revenue', 'Expense')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO accounts (code, name, type) VALUES
  ('1000', 'Cash & Bank', 'Asset'),
  ('1050', 'Prepaid Joint Venture Cash', 'Asset'),
  ('1100', 'Accounts Receivable', 'Asset'),
  ('1200', 'Equipment', 'Asset'),
  ('2000', 'Accounts Payable', 'Liability'),
  ('2100', 'Taxes Payable', 'Liability'),
  ('3000', 'Owner''s Equity', 'Equity'),
  ('4000', 'Service Revenue', 'Revenue'),
  ('4100', 'Product Sales', 'Revenue'),
  ('5000', 'Rent Expense', 'Expense'),
  ('5100', 'Salaries & Wages', 'Expense'),
  ('5200', 'Software & Utilities', 'Expense')
ON CONFLICT (code) DO NOTHING;

-- 3. Journal Entries (immutable header)
CREATE TABLE IF NOT EXISTS journal_entries (
  id TEXT PRIMARY KEY,
  entry_date DATE NOT NULL,
  description TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  fx_rate NUMERIC(14, 6) NOT NULL DEFAULT 1.0,
  status TEXT NOT NULL DEFAULT 'Posted' CHECK (status IN ('Posted', 'Voided')),
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Journal Entry Lines
CREATE TABLE IF NOT EXISTS journal_lines (
  id BIGSERIAL PRIMARY KEY,
  journal_entry_id TEXT NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  account_code TEXT NOT NULL REFERENCES accounts(code),
  debit NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (credit >= 0),
  note TEXT
);

-- 5. Invoices & Bills (supports Almanara Co. split & 3-Way JV expense split)
CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('Invoice', 'Bill')),
  inv_date DATE NOT NULL,
  party TEXT NOT NULL,
  description TEXT NOT NULL,
  gross_amount NUMERIC(18, 2) NOT NULL,
  net_amount NUMERIC(18, 2) NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Unpaid' CHECK (status IN ('Unpaid', 'Paid')),
  split_meta JSONB,
  journal_entry_id TEXT REFERENCES journal_entries(id),
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Audit Log
CREATE TABLE IF NOT EXISTS audit_log (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id),
  user_role TEXT NOT NULL,
  action TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security (RLS)
ALTER TABLE exchange_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;

-- Basic authenticated read/write policies (tighten per role in production)
CREATE POLICY "auth_all_rates" ON exchange_rates FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_all_accounts" ON accounts FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_all_je" ON journal_entries FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_all_lines" ON journal_lines FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_all_invoices" ON invoices FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "auth_all_audit" ON audit_log FOR ALL TO authenticated USING (true) WITH CHECK (true);
