<?php
// API tunggal: index.php?r=login|logout|me|data|sync|sessions|revoke_session|change_password|change_username
require __DIR__ . '/lib.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'secure' => !empty($_SERVER['HTTPS'])]);
session_start();

function reply($data, int $code = 200): never {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

// Tabel login_sessions dibuat otomatis, jadi server yang sudah jalan tidak perlu setup ulang.
function ensureSessionTable(): void {
    db()->exec("CREATE TABLE IF NOT EXISTS login_sessions (
      id CHAR(32) PRIMARY KEY, user_id INT UNSIGNED NOT NULL, ip VARCHAR(45) NULL, user_agent VARCHAR(255) NULL,
      created_at DATETIME NOT NULL, last_seen DATETIME NOT NULL, KEY idx_ls_user (user_id),
      CONSTRAINT fk_ls_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}

function currentUser(): array {
    $id = $_SESSION['uid'] ?? null;
    $sid = $_SESSION['sid'] ?? null;
    if (!$id || !$sid) reply(['message' => 'Silakan masuk dulu.'], 401);
    ensureSessionTable();
    // Login yang sudah dikeluarkan dari halaman Akun (barisnya dihapus) langsung tidak berlaku.
    $st = db()->prepare('SELECT last_seen FROM login_sessions WHERE id = ? AND user_id = ?');
    $st->execute([$sid, $id]);
    $seen = $st->fetchColumn();
    if ($seen === false) { session_destroy(); reply(['message' => 'Sesi ini sudah dikeluarkan. Silakan masuk lagi.'], 401); }
    if (strtotime($seen . ' UTC') < time() - 60) {
        db()->prepare('UPDATE login_sessions SET last_seen = UTC_TIMESTAMP(), ip = ? WHERE id = ?')->execute([clientIp(), $sid]);
    }
    $st = db()->prepare('SELECT * FROM users WHERE id = ? AND is_active = 1');
    $st->execute([$id]);
    $u = $st->fetch();
    if (!$u) { session_destroy(); reply(['message' => 'Akun tidak aktif.'], 401); }
    return $u;
}

function clientIp(): string {
    return substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45);
}

function cekPassword(array $u, $pw): void {
    if (!password_verify((string) $pw, $u['password_hash'])) reply(['message' => 'Kata sandi salah.'], 403);
}

$route = $_GET['r'] ?? '';
$body = json_decode(file_get_contents('php://input') ?: 'null', true) ?? [];

try {
    switch ($route) {
        case 'login':
            $key = strtolower(trim((string) ($body['identifier'] ?? '')));
            $st = db()->prepare('SELECT * FROM users WHERE LOWER(username) = ? OR LOWER(email) = ?');
            $st->execute([$key, $key]);
            $u = $st->fetch();
            if (!$u || !password_verify((string) ($body['password'] ?? ''), $u['password_hash'])) {
                reply(['message' => 'Username atau kata sandi salah.'], 401);
            }
            if (!$u['is_active']) reply(['message' => 'Akun ini sedang dinonaktifkan.'], 403);
            session_regenerate_id(true);
            ensureSessionTable();
            $sid = bin2hex(random_bytes(16));
            db()->prepare('INSERT INTO login_sessions (id, user_id, ip, user_agent, created_at, last_seen) VALUES (?, ?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())')
                ->execute([$sid, $u['id'], clientIp(), substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255)]);
            $_SESSION['uid'] = (int) $u['id'];
            $_SESSION['sid'] = $sid;
            reply(['user' => publicUser($u)]);

        case 'logout':
            if (!empty($_SESSION['sid'])) {
                ensureSessionTable();
                db()->prepare('DELETE FROM login_sessions WHERE id = ?')->execute([$_SESSION['sid']]);
            }
            session_destroy();
            reply(['ok' => true]);

        case 'sessions':
            $u = currentUser();
            $st = db()->prepare('SELECT id, ip, user_agent, created_at, last_seen FROM login_sessions WHERE user_id = ? ORDER BY last_seen DESC');
            $st->execute([$u['id']]);
            $list = array_map(fn($r) => [
                'id' => $r['id'], 'ip' => $r['ip'], 'userAgent' => $r['user_agent'],
                'createdAt' => gmdate('c', strtotime($r['created_at'] . ' UTC')), 'lastSeen' => gmdate('c', strtotime($r['last_seen'] . ' UTC')),
                'current' => $r['id'] === $_SESSION['sid'],
            ], $st->fetchAll());
            reply(['sessions' => $list]);

        case 'revoke_session':
            $u = currentUser();
            cekPassword($u, $body['password'] ?? '');
            if (($body['id'] ?? '') === 'others') {
                db()->prepare('DELETE FROM login_sessions WHERE user_id = ? AND id <> ?')->execute([$u['id'], $_SESSION['sid']]);
            } else {
                db()->prepare('DELETE FROM login_sessions WHERE user_id = ? AND id = ?')->execute([$u['id'], (string) ($body['id'] ?? '')]);
            }
            reply(['ok' => true]);

        case 'change_password':
            $u = currentUser();
            cekPassword($u, $body['oldPassword'] ?? '');
            $baru = (string) ($body['newPassword'] ?? '');
            if (strlen($baru) < 8) reply(['message' => 'Kata sandi baru minimal 8 karakter.'], 422);
            db()->prepare('UPDATE users SET password_hash = ? WHERE id = ?')->execute([password_hash($baru, PASSWORD_DEFAULT), $u['id']]);
            // Ganti kata sandi = keluarkan semua perangkat lain.
            db()->prepare('DELETE FROM login_sessions WHERE user_id = ? AND id <> ?')->execute([$u['id'], $_SESSION['sid']]);
            reply(['ok' => true]);

        case 'change_username':
            $u = currentUser();
            cekPassword($u, $body['password'] ?? '');
            $nama = trim((string) ($body['username'] ?? ''));
            if (!preg_match('/^[A-Za-z0-9._-]{3,60}$/', $nama)) reply(['message' => 'Username 3-60 karakter: huruf, angka, titik, minus, atau garis bawah.'], 422);
            $st = db()->prepare('SELECT 1 FROM users WHERE LOWER(username) = LOWER(?) AND id <> ?');
            $st->execute([$nama, $u['id']]);
            if ($st->fetchColumn()) reply(['message' => 'Username sudah dipakai.'], 409);
            db()->prepare('UPDATE users SET username = ? WHERE id = ?')->execute([$nama, $u['id']]);
            $u['username'] = $nama;
            reply(['user' => publicUser($u)]);

        case 'me':
            reply(['user' => publicUser(currentUser())]);

        case 'data':
            currentUser();
            reply(loadAll());

        case 'sync':
            $u = currentUser();
            // Hanya admin yang boleh mengubah data; owner hanya melihat.
            if ($u['role'] !== 'admin') reply(['message' => 'Akun ini hanya bisa melihat data.'], 403);
            applyChanges($body['changes'] ?? [], $body['counters'] ?? null);
            reply(['ok' => true]);

        default:
            reply(['message' => 'Rute tidak dikenal.'], 404);
    }
} catch (Throwable $e) {
    error_log($e);
    $msg = $e instanceof RuntimeException ? $e->getMessage() : 'Gagal menyimpan ke database.';
    reply(['message' => $msg, 'detail' => ($e instanceof PDOException) ? $e->errorInfo[2] ?? '' : ''], 500);
}
