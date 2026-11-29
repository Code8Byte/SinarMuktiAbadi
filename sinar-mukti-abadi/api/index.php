<?php
// API tunggal: index.php?r=login|logout|me|data|sync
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

function currentUser(): array {
    $id = $_SESSION['uid'] ?? null;
    if (!$id) reply(['message' => 'Silakan masuk dulu.'], 401);
    $st = db()->prepare('SELECT * FROM users WHERE id = ? AND is_active = 1');
    $st->execute([$id]);
    $u = $st->fetch();
    if (!$u) { session_destroy(); reply(['message' => 'Akun tidak aktif.'], 401); }
    return $u;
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
            $_SESSION['uid'] = (int) $u['id'];
            reply(['user' => publicUser($u)]);

        case 'logout':
            session_destroy();
            reply(['ok' => true]);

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
