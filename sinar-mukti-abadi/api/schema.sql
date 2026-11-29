-- Skema MySQL CV Sinar Mukti Abadi (MySQL 8 / MariaDB 10.4+).
-- Uang dalam rupiah bulat (BIGINT). Kolom `extra` menyimpan field tambahan dari
-- aplikasi yang belum punya kolom sendiri, supaya tidak ada data yang hilang.
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS users (
  id            INT UNSIGNED PRIMARY KEY,
  name          VARCHAR(120) NOT NULL,
  email         VARCHAR(160) NOT NULL,
  username      VARCHAR(60)  NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(20)  NOT NULL,
  is_active     TINYINT(1)   NOT NULL DEFAULT 1,
  extra         JSON NULL,
  created_at    DATETIME NULL,
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS customers (
  id         INT UNSIGNED PRIMARY KEY,
  code       VARCHAR(30)  NOT NULL,
  name       VARCHAR(160) NOT NULL,
  address    TEXT NULL,
  pic        VARCHAR(120) NULL,
  phone      VARCHAR(60)  NULL,
  npwp       VARCHAR(40)  NULL,
  extra      JSON NULL,
  created_at DATETIME NULL,
  UNIQUE KEY uq_customers_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS suppliers (
  id           INT UNSIGNED PRIMARY KEY,
  code         VARCHAR(30)  NOT NULL,
  name         VARCHAR(160) NOT NULL,
  address      TEXT NULL,
  phone        VARCHAR(60)  NULL,
  pic          VARCHAR(120) NULL,
  bank_account VARCHAR(200) NULL,
  kena_ppn     TINYINT(1) NOT NULL DEFAULT 1,
  extra        JSON NULL,
  created_at   DATETIME NULL,
  UNIQUE KEY uq_suppliers_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cash_accounts (
  id         INT UNSIGNED PRIMARY KEY,
  code       VARCHAR(30)  NOT NULL,
  name       VARCHAR(120) NOT NULL,
  type       VARCHAR(30)  NULL,
  extra      JSON NULL,
  created_at DATETIME NULL,
  UNIQUE KEY uq_cash_accounts_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS purchase_invoices (
  id           INT UNSIGNED PRIMARY KEY,
  invoice_no   VARCHAR(60) NOT NULL,
  supplier_id  INT UNSIGNED NOT NULL,
  invoice_date DATE NOT NULL,
  payment_type VARCHAR(10) NOT NULL,
  tempo_days   INT NOT NULL DEFAULT 0,
  due_date     DATE NULL,
  ppn_enabled  TINYINT(1) NOT NULL DEFAULT 0,
  dpp          BIGINT NOT NULL DEFAULT 0,
  ppn          BIGINT NOT NULL DEFAULT 0,
  total        BIGINT NOT NULL DEFAULT 0,
  note         TEXT NULL,
  extra        JSON NULL,
  created_at   DATETIME NULL,
  KEY ix_pi_supplier (supplier_id),
  KEY ix_pi_date (invoice_date),
  CONSTRAINT fk_pi_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS items (
  id                  INT UNSIGNED PRIMARY KEY,
  code                VARCHAR(30)  NOT NULL,
  purchase_invoice_id INT UNSIGNED NOT NULL,
  name                VARCHAR(200) NOT NULL,
  unit                VARCHAR(30)  NOT NULL,
  qty                 INT NOT NULL DEFAULT 0,
  qty_out             INT NOT NULL DEFAULT 0,
  unit_price          BIGINT NOT NULL DEFAULT 0,
  subtotal            BIGINT NOT NULL DEFAULT 0,
  extra               JSON NULL,
  created_at          DATETIME NULL,
  KEY ix_items_pi (purchase_invoice_id),
  CONSTRAINT fk_items_pi FOREIGN KEY (purchase_invoice_id) REFERENCES purchase_invoices(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS purchase_payments (
  id                  INT UNSIGNED PRIMARY KEY,
  purchase_invoice_id INT UNSIGNED NOT NULL,
  cash_account_id     INT UNSIGNED NULL,
  paid_at             DATE NOT NULL,
  amount              BIGINT NOT NULL,
  method              VARCHAR(20) NULL,
  note                TEXT NULL,
  extra               JSON NULL,
  created_at          DATETIME NULL,
  KEY ix_pp_pi (purchase_invoice_id),
  KEY ix_pp_cash (cash_account_id),
  CONSTRAINT fk_pp_pi FOREIGN KEY (purchase_invoice_id) REFERENCES purchase_invoices(id),
  CONSTRAINT fk_pp_cash FOREIGN KEY (cash_account_id) REFERENCES cash_accounts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sales_orders (
  id            INT UNSIGNED PRIMARY KEY,
  so_no         VARCHAR(30) NOT NULL,
  so_seq        INT NULL,
  customer_id   INT UNSIGNED NOT NULL,
  order_date    DATE NOT NULL,
  status        VARCHAR(10) NOT NULL,
  faktur_status VARCHAR(10) NULL,
  po_no         VARCHAR(60) NULL,
  payment_term  VARCHAR(10) NULL,
  tempo_days    INT NULL,
  cicilan_count INT NULL,
  dp_amount     BIGINT NULL,
  note          TEXT NULL,
  extra         JSON NULL,
  created_at    DATETIME NULL,
  KEY ix_so_customer (customer_id),
  KEY ix_so_date (order_date),
  CONSTRAINT fk_so_customer FOREIGN KEY (customer_id) REFERENCES customers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Baris SO: nomor baris (line_id) unik per SO, dipakai surat jalan.
CREATE TABLE IF NOT EXISTS sales_order_lines (
  sales_order_id INT UNSIGNED NOT NULL,
  line_id        INT UNSIGNED NOT NULL,
  item_id        INT UNSIGNED NULL,
  description    VARCHAR(255) NOT NULL,
  unit           VARCHAR(30) NULL,
  qty            INT NOT NULL,
  unit_price     BIGINT NOT NULL DEFAULT 0,
  unit_cost      BIGINT NOT NULL DEFAULT 0,
  qty_delivered  INT NOT NULL DEFAULT 0,
  extra          JSON NULL,
  PRIMARY KEY (sales_order_id, line_id),
  KEY ix_sol_item (item_id),
  CONSTRAINT fk_sol_so FOREIGN KEY (sales_order_id) REFERENCES sales_orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_sol_item FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS delivery_notes (
  id             INT UNSIGNED PRIMARY KEY,
  sj_no          VARCHAR(40) NOT NULL,
  sales_order_id INT UNSIGNED NOT NULL,
  batch_no       INT NOT NULL,
  delivered_at   DATE NOT NULL,
  note           TEXT NULL,
  extra          JSON NULL,
  created_at     DATETIME NULL,
  KEY ix_dn_so (sales_order_id),
  CONSTRAINT fk_dn_so FOREIGN KEY (sales_order_id) REFERENCES sales_orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS delivery_note_lines (
  delivery_note_id    INT UNSIGNED NOT NULL,
  sales_order_line_id INT UNSIGNED NOT NULL,
  qty                 INT NOT NULL,
  PRIMARY KEY (delivery_note_id, sales_order_line_id),
  CONSTRAINT fk_dnl_dn FOREIGN KEY (delivery_note_id) REFERENCES delivery_notes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sales_invoices (
  id             INT UNSIGNED PRIMARY KEY,
  invoice_no     VARCHAR(40) NOT NULL,
  customer_id    INT UNSIGNED NOT NULL,
  sales_order_id INT UNSIGNED NOT NULL,
  invoice_date   DATE NOT NULL,
  payment_type   VARCHAR(10) NOT NULL,
  due_date       DATE NULL,
  faktur_status  VARCHAR(10) NULL,
  faktur_no      VARCHAR(60) NULL,
  schedule_kind  VARCHAR(20) NULL,
  schedule_label VARCHAR(120) NULL,
  ppn_enabled    TINYINT(1) NOT NULL DEFAULT 0,
  dpp            BIGINT NOT NULL DEFAULT 0,
  ppn            BIGINT NOT NULL DEFAULT 0,
  total          BIGINT NOT NULL DEFAULT 0,
  note           TEXT NULL,
  extra          JSON NULL,
  created_at     DATETIME NULL,
  KEY ix_si_customer (customer_id),
  KEY ix_si_so (sales_order_id),
  KEY ix_si_date (invoice_date),
  CONSTRAINT fk_si_customer FOREIGN KEY (customer_id) REFERENCES customers(id),
  CONSTRAINT fk_si_so FOREIGN KEY (sales_order_id) REFERENCES sales_orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Surat jalan yang ditagih di satu invoice.
CREATE TABLE IF NOT EXISTS sales_invoice_delivery_notes (
  sales_invoice_id INT UNSIGNED NOT NULL,
  delivery_note_id INT UNSIGNED NOT NULL,
  PRIMARY KEY (sales_invoice_id, delivery_note_id),
  KEY ix_sidn_dn (delivery_note_id),
  CONSTRAINT fk_sidn_si FOREIGN KEY (sales_invoice_id) REFERENCES sales_invoices(id) ON DELETE CASCADE,
  CONSTRAINT fk_sidn_dn FOREIGN KEY (delivery_note_id) REFERENCES delivery_notes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS receivable_payments (
  id               INT UNSIGNED PRIMARY KEY,
  sales_invoice_id INT UNSIGNED NOT NULL,
  cash_account_id  INT UNSIGNED NULL,
  paid_at          DATE NOT NULL,
  amount           BIGINT NOT NULL,
  method           VARCHAR(20) NULL,
  bukti            LONGTEXT NULL,
  note             TEXT NULL,
  extra            JSON NULL,
  created_at       DATETIME NULL,
  KEY ix_rp_si (sales_invoice_id),
  KEY ix_rp_cash (cash_account_id),
  CONSTRAINT fk_rp_si FOREIGN KEY (sales_invoice_id) REFERENCES sales_invoices(id),
  CONSTRAINT fk_rp_cash FOREIGN KEY (cash_account_id) REFERENCES cash_accounts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS billing_letters (
  id          INT UNSIGNED PRIMARY KEY,
  letter_no   VARCHAR(40) NOT NULL,
  customer_id INT UNSIGNED NOT NULL,
  issued_at   DATE NOT NULL,
  total       BIGINT NOT NULL DEFAULT 0,
  note        TEXT NULL,
  extra       JSON NULL,
  created_at  DATETIME NULL,
  KEY ix_bl_customer (customer_id),
  CONSTRAINT fk_bl_customer FOREIGN KEY (customer_id) REFERENCES customers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Salinan invoice saat surat dibuat. Tanpa FK ke invoice: surat tetap jadi riwayat
-- walau invoicenya dihapus lewat "buka kembali SO" (barisnya ditandai dibatalkan).
CREATE TABLE IF NOT EXISTS billing_letter_invoices (
  billing_letter_id    INT UNSIGNED NOT NULL,
  position             INT UNSIGNED NOT NULL,
  sales_invoice_id     INT UNSIGNED NOT NULL,
  invoice_no           VARCHAR(40) NOT NULL,
  invoice_date         DATE NULL,
  due_date             DATE NULL,
  total                BIGINT NOT NULL DEFAULT 0,
  outstanding_snapshot BIGINT NOT NULL DEFAULT 0,
  dibatalkan           TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (billing_letter_id, position),
  KEY ix_bli_si (sales_invoice_id),
  CONSTRAINT fk_bli_bl FOREIGN KEY (billing_letter_id) REFERENCES billing_letters(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Penomoran dokumen, mis. SO-2026 = 19.
CREATE TABLE IF NOT EXISTS counters (
  name  VARCHAR(40) PRIMARY KEY,
  value INT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET FOREIGN_KEY_CHECKS = 1;

-- Satu baris per login aktif (halaman Akun: lihat perangkat, keluarkan dari jarak jauh).
CREATE TABLE IF NOT EXISTS login_sessions (
  id         CHAR(32)     PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  ip         VARCHAR(45)  NULL,
  user_agent VARCHAR(255) NULL,
  created_at DATETIME     NOT NULL,
  last_seen  DATETIME     NOT NULL,
  KEY idx_ls_user (user_id),
  CONSTRAINT fk_ls_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
