// Para ver el demo en este computador: sirve los archivos como lo hace Vercel.
const http = require('http'), fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..');
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const limpias = { '/': 'index.html', '/admin': 'admin.html', '/demo': 'demo/index.html', '/demo/admin': 'demo/admin.html', '/restablecer': 'restablecer.html', '/datos': 'datos.html' };
http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]);
  const archivo = path.join(raiz, limpias[p] || p);
  if (!archivo.startsWith(raiz + path.sep) || /\/\./.test(p)) { res.writeHead(403); return res.end(); }
  fs.readFile(archivo, (e, data) => {
    if (e) { res.writeHead(404); return res.end('No existe'); }
    res.writeHead(200, { 'Content-Type': (tipos[path.extname(archivo)] || 'application/octet-stream') + '; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(data);
  });
}).listen(5055, '127.0.0.1', () => console.log('Demo en http://localhost:5055/demo?t=DEMO2345'));
