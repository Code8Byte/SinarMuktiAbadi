<?php
// Sekali jalan dari terminal: php api/setup.php <password-admin>
// Membuat tabel, akun admin, dan daftar kas & bank awal kalau masih kosong.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/lib.php';

$pdo = db();
foreach (array_filter(array_map('trim', explode(';', file_get_contents(__DIR__ . '/schema.sql')))) as $sql) {
    if (!str_starts_with($sql, '--') || str_contains($sql, "\n")) $pdo->exec($sql);
}

if (!$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn()) {
    $pw = $argv[1] ?? '';
    if (strlen($pw) < 8) exit("Beri password admin minimal 8 karakter: php api/setup.php <password>\n");
    $pdo->prepare('INSERT INTO users (id, name, email, username, password_hash, role, is_active, created_at) VALUES (1, ?, ?, ?, ?, ?, 1, UTC_TIMESTAMP())')
        ->execute(['Administrator', 'admin@sma.id', 'admin', password_hash($pw, PASSWORD_DEFAULT), 'admin']);
    echo "Akun admin dibuat (username: admin).\n";
}

if (!$pdo->query('SELECT COUNT(*) FROM cash_accounts')->fetchColumn()) {
    $st = $pdo->prepare('INSERT INTO cash_accounts (id, code, name, type) VALUES (?, ?, ?, ?)');
    foreach ([[1, 'CASH-001', 'Cash Tunai', 'CASH'], [2, 'BRIA-001', 'Transfer Bank BRI', 'BRI-A'], [3, 'BCAA-001', 'Transfer Bank BCA', 'BCA-A'], [4, 'BPD-001', 'Transfer Bank BPD', 'BPD'], [5, 'BCAN-001', 'Transfer Bank BCA-N', 'BCA-N']] as $r) $st->execute($r);
    echo "Kas & bank awal dibuat.\n";
}
echo "Selesai.\n";
