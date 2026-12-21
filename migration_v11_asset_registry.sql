-- migration_v11_asset_registry.sql
-- The list of everything you own or owe, and how often each line needs updating.
-- It holds NO amounts. Values stay in your month-end snapshots (asset_snapshots) for now.
-- Safe to run more than once.

create table if not exists asset_registry (
  id               bigserial primary key,
  platform         text    not null,
  name             text    not null,
  asset_class      text    not null check (asset_class in ('Cash','Investment','Property','Vehicle','Retirement Plan','Liability')),
  subtype          text,
  currency         text    not null default 'IDR',
  logger_account   text,                       -- the exact payment account name in the logger, if there is one
  update_mode      text    not null check (update_mode in ('ledger','priced','monthly','calculated','annual')),
  stale_after_days integer check (stale_after_days is null or (stale_after_days between 1 and 3650)),
  last_updated     date,                       -- when the value was last set or checked
  is_active        boolean not null default true,
  notes            text,
  created_at       timestamptz not null default now(),
  unique (platform, name)
);

-- Same as the other tables: only the server-side secret key can read or write.
alter table asset_registry enable row level security;

-- update_mode: ledger = follows the logged transactions (verify against the real balance); priced = units x price;
--              monthly = updated every month (e.g. after salary); calculated = worked out by the app; annual = revalued once a year.
-- last_updated starts at 7 Oct 2026, the date of your registry file.
insert into asset_registry (platform, name, asset_class, subtype, currency, logger_account, update_mode, stale_after_days, last_updated) values
  ('Bank BSI', 'BSI Mudharabah', 'Cash', 'Bank Deposit', 'IDR', 'Bank BSI Mudharabah', 'ledger', 31, date '2026-10-07'),
  ('Bank DBS', 'DBS USD Account', 'Cash', 'Bank Deposit', 'USD', 'DBS USD Account', 'ledger', 31, date '2026-10-07'),
  ('Bank DBS', 'Digibank - DBS', 'Cash', 'Bank Deposit', 'IDR', 'Bank DBS - Digibank', 'ledger', 31, date '2026-10-07'),
  ('Bank Jago', 'Jago', 'Cash', 'Bank Deposit', 'IDR', 'Jago', 'ledger', 31, date '2026-10-07'),
  ('Binance', 'Binance - USDT', 'Cash', 'Bank Deposit', 'USD', 'Binance', 'ledger', 31, date '2026-10-07'),
  ('Gopay', 'Gopay', 'Cash', 'E-Wallet', 'IDR', 'Gopay', 'ledger', 31, date '2026-10-07'),
  ('IBKR', 'IBKR - Cash', 'Cash', 'Bank Deposit', 'USD', 'IBKR', 'ledger', 31, date '2026-10-07'),
  ('Jenius', 'Jenius', 'Cash', 'Bank Deposit', 'IDR', 'Jenius', 'ledger', 31, date '2026-10-07'),
  ('KBVS-ARA', 'Recompound - Cash', 'Cash', 'Bank Deposit', 'IDR', 'KBVS-ARA', 'ledger', 31, date '2026-10-07'),
  ('Ovo', 'Ovo', 'Cash', 'E-Wallet', 'IDR', 'Ovo', 'ledger', 31, date '2026-10-07'),
  ('Physical', 'Cash at dompet', 'Cash', null, 'IDR', 'Cash', 'ledger', 31, date '2026-10-07'),
  ('Physical', 'Voucher', 'Cash', 'Physical Voucher', 'IDR', 'Voucher', 'ledger', 31, date '2026-10-07'),
  ('Shopeepay', 'Shopeepay', 'Cash', 'E-Wallet', 'IDR', 'Shopeepay', 'ledger', 31, date '2026-10-07'),
  ('Stockbit', 'Stockbit - Cash', 'Cash', 'Bank Deposit', 'IDR', 'Stockbit', 'ledger', 31, date '2026-10-07'),
  ('Bibit', 'Trimegah Dana Tetap Syariah Kelas A', 'Investment', 'Mutual Fund', 'IDR', 'Bibit', 'priced', 31, date '2026-10-07'),
  ('Binance', 'ARB', 'Investment', 'Crypto', 'USD', 'Binance', 'priced', 31, date '2026-10-07'),
  ('Binance', 'BNB', 'Investment', 'Crypto', 'USD', 'Binance', 'priced', 31, date '2026-10-07'),
  ('Binance', 'BTC', 'Investment', 'Crypto', 'USD', 'Binance', 'priced', 31, date '2026-10-07'),
  ('Binance', 'LDO', 'Investment', 'Crypto', 'USD', 'Binance', 'priced', 31, date '2026-10-07'),
  ('Binance', 'PENDLE', 'Investment', 'Crypto', 'USD', 'Binance', 'priced', 31, date '2026-10-07'),
  ('Binance', 'WBETH', 'Investment', 'Crypto', 'USD', 'Binance', 'priced', 31, date '2026-10-07'),
  ('IBKR', 'HLAL', 'Investment', 'ETF', 'USD', 'IBKR', 'priced', 31, date '2026-10-07'),
  ('IBKR', 'ISDW', 'Investment', 'ETF', 'USD', 'IBKR', 'priced', 31, date '2026-10-07'),
  ('IBKR', 'SPUS', 'Investment', 'ETF', 'USD', 'IBKR', 'priced', 31, date '2026-10-07'),
  ('KBVS-ARA', 'AADI', 'Investment', 'Equity/Stock', 'IDR', 'KBVS-ARA', 'priced', 31, date '2026-10-07'),
  ('KBVS-ARA', 'ABMM', 'Investment', 'Equity/Stock', 'IDR', 'KBVS-ARA', 'priced', 31, date '2026-10-07'),
  ('KBVS-ARA', 'ACES', 'Investment', 'Equity/Stock', 'IDR', 'KBVS-ARA', 'priced', 31, date '2026-10-07'),
  ('KBVS-ARA', 'ADRO', 'Investment', 'Equity/Stock', 'IDR', 'KBVS-ARA', 'priced', 31, date '2026-10-07'),
  ('KBVS-ARA', 'ARNA', 'Investment', 'Equity/Stock', 'IDR', 'KBVS-ARA', 'priced', 31, date '2026-10-07'),
  ('KBVS-ARA', 'AUTO', 'Investment', 'Equity/Stock', 'IDR', 'KBVS-ARA', 'priced', 31, date '2026-10-07'),
  ('KBVS-ARA', 'ISSP', 'Investment', 'Equity/Stock', 'IDR', 'KBVS-ARA', 'priced', 31, date '2026-10-07'),
  ('KBVS-ARA', 'LPPF', 'Investment', 'Equity/Stock', 'IDR', 'KBVS-ARA', 'priced', 31, date '2026-10-07'),
  ('KBVS-ARA', 'PBID', 'Investment', 'Equity/Stock', 'IDR', 'KBVS-ARA', 'priced', 31, date '2026-10-07'),
  ('KBVS-ARA', 'TSPC', 'Investment', 'Equity/Stock', 'IDR', 'KBVS-ARA', 'priced', 31, date '2026-10-07'),
  ('Stockbit', 'AADI', 'Investment', 'Equity/Stock', 'IDR', 'Stockbit', 'priced', 31, date '2026-10-07'),
  ('Stockbit', 'ADMR', 'Investment', 'Equity/Stock', 'IDR', 'Stockbit', 'priced', 31, date '2026-10-07'),
  ('Stockbit', 'ANTM', 'Investment', 'Equity/Stock', 'IDR', 'Stockbit', 'priced', 31, date '2026-10-07'),
  ('Stockbit', 'NCKL', 'Investment', 'Equity/Stock', 'IDR', 'Stockbit', 'priced', 31, date '2026-10-07'),
  ('Stockbit', 'PIPA', 'Investment', 'Equity/Stock', 'IDR', 'Stockbit', 'priced', 31, date '2026-10-07'),
  ('Certificate', 'Batakan Village B1 No 2', 'Property', 'Residential', 'IDR', null, 'annual', 365, date '2026-10-07'),
  ('Certificate', 'Rumah Kaswari no 21C (?)', 'Property', 'Residential', 'IDR', null, 'annual', 365, date '2026-10-07'),
  ('Certificate', 'Motor Beat KT XXXXX', 'Vehicle', 'Motorcycle', 'IDR', null, 'annual', 365, date '2026-10-07'),
  ('BPJS', 'BPJS JMO/TK', 'Retirement Plan', null, 'IDR', null, 'monthly', 31, date '2026-10-07'),
  ('DPLK BNI', 'DPLK', 'Retirement Plan', null, 'IDR', null, 'monthly', 31, date '2026-10-07'),
  ('Bank BSI', 'BSI Mudharabah - KPR', 'Liability', 'Mortgage', 'IDR', null, 'calculated', null, date '2026-10-07'),
  ('Livia', 'Livia_Duit_temporary', 'Liability', 'Due to partner', 'IDR', 'Livia_Duit_temporary', 'calculated', null, date '2026-10-07'),
  ('Certificate', 'Motor Fazzio', 'Vehicle', 'Motorcycle', 'IDR', null, 'annual', 365, date '2026-10-07')
on conflict (platform, name) do nothing;
