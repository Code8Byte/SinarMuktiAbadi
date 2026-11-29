// Satu perintah untuk presentasi: MySQL (Laragon) + API PHP + Vite. Ctrl+C menghentikan semuanya.
import { spawn } from 'node:child_process'
import net from 'node:net'

const LARAGON = 'C:/laragon'
const MYSQLD = `${LARAGON}/bin/mysql/mysql-8.4.3-winx64/bin/mysqld.exe`
const PHP = `${LARAGON}/bin/php/php-8.3.37-Win32-vs16-x64/php.exe`
const kids = []

const portOpen = (port) => new Promise((ok) => {
  const s = net.connect(port, '127.0.0.1', () => { s.end(); ok(true) }).on('error', () => ok(false))
})
const run = (name, cmd, args) => {
  const p = spawn(cmd, args, { stdio: 'inherit', })
  p.on('exit', (c) => { console.log(`[${name}] berhenti (${c})`); stop() })
  kids.push(p)
}
const stop = () => { kids.forEach((p) => p.kill()); process.exit() }
process.on('SIGINT', stop)

if (await portOpen(3306)) console.log('[mysql] sudah jalan')
else {
  run('mysql', MYSQLD, [`--datadir=${LARAGON}/data/mysql-8.4`, '--port=3306'])
  for (let i = 0; i < 30 && !(await portOpen(3306)); i++) await new Promise((r) => setTimeout(r, 500))
  if (!(await portOpen(3306))) { console.error('[mysql] gagal start'); stop() }
}
if (await portOpen(8090)) console.log('[php] sudah jalan')
else run('php', PHP, ['-S', '127.0.0.1:8090', '-t', '.'])
run('vite', process.execPath, ['node_modules/vite/bin/vite.js', '--open'])
