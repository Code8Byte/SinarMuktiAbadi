<?php
// Pemetaan koleksi aplikasi (camelCase) <-> tabel MySQL (snake_case).
// Jenis kolom: i = angka, b = ya/tidak, d = tanggal, s = teks, t = waktu dibuat.

function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $c = require __DIR__ . '/config.local.php';
    $pdo = new PDO(
        "mysql:host={$c['host']};dbname={$c['name']};charset=utf8mb4",
        $c['user'], $c['pass'],
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC],
    );
    return $pdo;
}

// Urutan = urutan simpan (induk dulu). Hapus dijalankan dari belakang.
const MAP = [
    'users' => ['users', ['id' => 'i', 'name' => 's', 'email' => 's', 'username' => 's', 'role' => 's', 'isActive' => 'b', 'createdAt' => 't']],
    'customers' => ['customers', ['id' => 'i', 'code' => 's', 'name' => 's', 'address' => 's', 'pic' => 's', 'phone' => 's', 'npwp' => 's', 'createdAt' => 't']],
    'suppliers' => ['suppliers', ['id' => 'i', 'code' => 's', 'name' => 's', 'address' => 's', 'phone' => 's', 'pic' => 's', 'bankAccount' => 's', 'kenaPpn' => 'b', 'createdAt' => 't']],
    'cashAccounts' => ['cash_accounts', ['id' => 'i', 'code' => 's', 'name' => 's', 'type' => 's', 'createdAt' => 't']],
    'purchaseInvoices' => ['purchase_invoices', ['id' => 'i', 'invoiceNo' => 's', 'supplierId' => 'i', 'invoiceDate' => 'd', 'paymentType' => 's', 'tempoDays' => 'i', 'dueDate' => 'd', 'ppnEnabled' => 'b', 'dpp' => 'i', 'ppn' => 'i', 'total' => 'i', 'note' => 's', 'createdAt' => 't']],
    'items' => ['items', ['id' => 'i', 'code' => 's', 'purchaseInvoiceId' => 'i', 'name' => 's', 'unit' => 's', 'qty' => 'i', 'qtyOut' => 'i', 'unitPrice' => 'i', 'subtotal' => 'i', 'createdAt' => 't']],
    'purchasePayments' => ['purchase_payments', ['id' => 'i', 'purchaseInvoiceId' => 'i', 'cashAccountId' => 'i', 'paidAt' => 'd', 'amount' => 'i', 'method' => 's', 'note' => 's', 'createdAt' => 't']],
    'salesOrders' => ['sales_orders', ['id' => 'i', 'soNo' => 's', 'soSeq' => 'i', 'customerId' => 'i', 'orderDate' => 'd', 'status' => 's', 'fakturStatus' => 's', 'poNo' => 's', 'paymentTerm' => 's', 'tempoDays' => 'i', 'cicilanCount' => 'i', 'dpAmount' => 'i', 'note' => 's', 'createdAt' => 't']],
    'deliveryNotes' => ['delivery_notes', ['id' => 'i', 'sjNo' => 's', 'salesOrderId' => 'i', 'batchNo' => 'i', 'deliveredAt' => 'd', 'note' => 's', 'createdAt' => 't']],
    'salesInvoices' => ['sales_invoices', ['id' => 'i', 'invoiceNo' => 's', 'customerId' => 'i', 'salesOrderId' => 'i', 'invoiceDate' => 'd', 'paymentType' => 's', 'dueDate' => 'd', 'fakturStatus' => 's', 'fakturNo' => 's', 'scheduleKind' => 's', 'scheduleLabel' => 's', 'ppnEnabled' => 'b', 'dpp' => 'i', 'ppn' => 'i', 'total' => 'i', 'note' => 's', 'createdAt' => 't']],
    'receivablePayments' => ['receivable_payments', ['id' => 'i', 'salesInvoiceId' => 'i', 'cashAccountId' => 'i', 'paidAt' => 'd', 'amount' => 'i', 'method' => 's', 'bukti' => 's', 'note' => 's', 'createdAt' => 't']],
    'billingLetters' => ['billing_letters', ['id' => 'i', 'letterNo' => 's', 'customerId' => 'i', 'issuedAt' => 'd', 'total' => 'i', 'note' => 's', 'createdAt' => 't']],
];

// Data anak yang di aplikasi tertanam sebagai array.
const CHILD = [
    'salesOrders' => ['lines', 'sales_order_lines', 'sales_order_id',
        ['id' => ['line_id', 'i'], 'itemId' => ['item_id', 'i'], 'description' => ['description', 's'], 'unit' => ['unit', 's'], 'qty' => ['qty', 'i'], 'unitPrice' => ['unit_price', 'i'], 'unitCost' => ['unit_cost', 'i'], 'qtyDelivered' => ['qty_delivered', 'i']], 'line_id'],
    'deliveryNotes' => ['lines', 'delivery_note_lines', 'delivery_note_id',
        ['salesOrderLineId' => ['sales_order_line_id', 'i'], 'qty' => ['qty', 'i']], 'sales_order_line_id'],
    'billingLetters' => ['invoices', 'billing_letter_invoices', 'billing_letter_id',
        ['salesInvoiceId' => ['sales_invoice_id', 'i'], 'invoiceNo' => ['invoice_no', 's'], 'invoiceDate' => ['invoice_date', 'd'], 'dueDate' => ['due_date', 'd'], 'total' => ['total', 'i'], 'outstandingSnapshot' => ['outstanding_snapshot', 'i'], 'dibatalkan' => ['dibatalkan', 'b']], 'position'],
];

function snake(string $k): string { return strtolower(preg_replace('/[A-Z]/', '_$0', $k)); }

function toDb($v, string $t, string $k = '') {
    if ($v === null || $v === '') {
        if ($t === 's') return $v ?? null;
        // Data lama bisa tidak punya field angka/ya-tidak: simpan 0, kecuali relasi (…Id).
        if ($t === 'b' || ($t === 'i' && !str_ends_with($k, 'Id') && $k !== 'soSeq')) return 0;
        return null;
    }
    switch ($t) {
        case 'i': return (int) round((float) $v);
        case 'b': return $v ? 1 : 0;
        case 'd': return substr((string) $v, 0, 10);
        case 't': $ts = strtotime((string) $v); return $ts ? gmdate('Y-m-d H:i:s', $ts) : null;
        default: return is_scalar($v) ? (string) $v : json_encode($v);
    }
}

function fromDb($v, string $t) {
    if ($v === null) return $t === 'd' ? '' : ($t === 's' ? '' : null);
    switch ($t) {
        case 'i': return (int) $v;
        case 'b': return (bool) $v;
        case 't': return str_replace(' ', 'T', $v) . 'Z';
        default: return $v;
    }
}

function loadAll(): array {
    $pdo = db();
    $out = [];
    foreach (MAP as $coll => [$table, $cols]) {
        $rows = [];
        foreach ($pdo->query("SELECT * FROM `$table` ORDER BY id") as $r) {
            $o = $r['extra'] ? json_decode($r['extra'], true) : [];
            foreach ($cols as $k => $t) $o[$k] = fromDb($r[snake($k)], $t);
            $rows[$o['id']] = $o;
        }
        if (isset(CHILD[$coll])) {
            [$field, $ctable, $fk, $ccols, $order] = CHILD[$coll];
            foreach ($rows as &$o) $o[$field] = [];
            unset($o);
            $extraCol = $ctable === 'sales_order_lines';
            foreach ($pdo->query("SELECT * FROM `$ctable` ORDER BY `$fk`, `$order`") as $r) {
                if (!isset($rows[$r[$fk]])) continue;
                $c = ($extraCol && $r['extra']) ? json_decode($r['extra'], true) : [];
                foreach ($ccols as $k => [$col, $t]) $c[$k] = fromDb($r[$col], $t);
                $rows[$r[$fk]][$field][] = $c;
            }
        }
        $out[$coll] = array_values($rows);
    }
    // Surat jalan yang ditagih per invoice.
    $link = [];
    foreach ($pdo->query('SELECT * FROM sales_invoice_delivery_notes ORDER BY delivery_note_id') as $r) {
        $link[$r['sales_invoice_id']][] = (int) $r['delivery_note_id'];
    }
    foreach ($out['salesInvoices'] as &$inv) $inv['deliveryNoteIds'] = $link[$inv['id']] ?? [];
    unset($inv);
    $out['counters'] = new stdClass();
    foreach ($pdo->query('SELECT * FROM counters') as $r) $out['counters']->{$r['name']} = (int) $r['value'];
    return $out;
}

function upsertRow(string $coll, array $row): void {
    [$table, $cols] = MAP[$coll];
    $pdo = db();
    $vals = [];
    foreach ($cols as $k => $t) $vals[snake($k)] = toDb($row[$k] ?? null, $t, $k);
    $skip = array_merge(array_keys($cols), ['password', 'deliveryNoteIds', CHILD[$coll][0] ?? '']);
    $extra = array_diff_key($row, array_flip($skip));
    $vals['extra'] = $extra ? json_encode($extra, JSON_UNESCAPED_UNICODE) : null;

    if ($coll === 'users') {
        $pw = (string) ($row['password'] ?? '');
        if ($pw !== '') $vals['password_hash'] = password_hash($pw, PASSWORD_DEFAULT);
        elseif (!$pdo->query('SELECT 1 FROM users WHERE id = ' . (int) $row['id'])->fetchColumn()) {
            throw new RuntimeException('Pengguna baru wajib punya kata sandi.');
        }
    }

    $names = array_keys($vals);
    $sql = "INSERT INTO `$table` (`" . implode('`,`', $names) . '`) VALUES (' . implode(',', array_fill(0, count($names), '?')) . ')'
        . ' ON DUPLICATE KEY UPDATE ' . implode(',', array_map(fn($n) => "`$n`=VALUES(`$n`)", array_diff($names, ['id'])));
    $pdo->prepare($sql)->execute(array_values($vals));
    // Reset sandi oleh admin = keluarkan semua sesi user itu (kecuali sesi admin yang sedang dipakai).
    if ($coll === 'users' && isset($vals['password_hash'])) {
        $pdo->prepare('DELETE FROM login_sessions WHERE user_id = ? AND id <> ?')->execute([(int) $row['id'], (string) ($_SESSION['sid'] ?? '')]);
    }

    if (isset(CHILD[$coll])) {
        [$field, $ctable, $fk, $ccols, $order] = CHILD[$coll];
        $pdo->prepare("DELETE FROM `$ctable` WHERE `$fk` = ?")->execute([$row['id']]);
        foreach (array_values($row[$field] ?? []) as $pos => $c) {
            $cv = [$fk => $row['id']];
            if ($order === 'position') $cv['position'] = $pos;
            foreach ($ccols as $k => [$col, $t]) $cv[$col] = toDb($c[$k] ?? null, $t, $k);
            if ($ctable === 'sales_order_lines') {
                $ex = array_diff_key($c, $ccols);
                $cv['extra'] = $ex ? json_encode($ex, JSON_UNESCAPED_UNICODE) : null;
            }
            $n = array_keys($cv);
            $pdo->prepare("INSERT INTO `$ctable` (`" . implode('`,`', $n) . '`) VALUES (' . implode(',', array_fill(0, count($n), '?')) . ')')
                ->execute(array_values($cv));
        }
    }
    if ($coll === 'salesInvoices') {
        $pdo->prepare('DELETE FROM sales_invoice_delivery_notes WHERE sales_invoice_id = ?')->execute([$row['id']]);
        foreach (array_unique($row['deliveryNoteIds'] ?? []) as $dn) {
            $pdo->prepare('INSERT INTO sales_invoice_delivery_notes VALUES (?, ?)')->execute([$row['id'], (int) $dn]);
        }
    }
}

// $changes = { koleksi: { upsert: [baris], delete: [id] } }, $counters = objek atau null.
function applyChanges(array $changes, ?array $counters): void {
    $pdo = db();
    $pdo->beginTransaction();
    try {
        foreach (array_reverse(array_keys(MAP)) as $coll) {
            foreach ($changes[$coll]['delete'] ?? [] as $id) {
                if ($coll === 'salesInvoices') $pdo->prepare('DELETE FROM sales_invoice_delivery_notes WHERE sales_invoice_id = ?')->execute([(int) $id]);
                $pdo->prepare('DELETE FROM `' . MAP[$coll][0] . '` WHERE id = ?')->execute([(int) $id]);
            }
        }
        foreach (array_keys(MAP) as $coll) {
            foreach ($changes[$coll]['upsert'] ?? [] as $row) upsertRow($coll, $row);
        }
        if ($counters !== null) {
            foreach ($counters as $name => $value) {
                $pdo->prepare('INSERT INTO counters VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)')->execute([$name, (int) $value]);
            }
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}

function publicUser(array $u): array {
    return ['id' => (int) $u['id'], 'name' => $u['name'], 'email' => $u['email'], 'username' => $u['username'], 'role' => $u['role'], 'isActive' => (bool) $u['is_active']];
}
