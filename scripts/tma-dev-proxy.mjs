import http from 'node:http';
import net from 'node:net';

const LISTEN_HOST = '127.0.0.1';
const LISTEN_PORT = Number(process.env.TMA_PROXY_PORT || 8088);

const WEB_TARGET = { host: '127.0.0.1', port: 3000 };
const API_TARGET = { host: '127.0.0.1', port: 8000 };

function pickTarget(url = '/') {
  if (url === '/health' || url.startsWith('/health?') || url.startsWith('/v1/')) {
    return API_TARGET;
  }
  return WEB_TARGET;
}

const server = http.createServer((req, res) => {
  const target = pickTarget(req.url || '/');
  const proxyReq = http.request(
    {
      hostname: target.host,
      port: target.port,
      path: req.url,
      method: req.method,
      headers: {
        ...req.headers,
        host: `${target.host}:${target.port}`,
        'x-forwarded-host': req.headers.host || '',
        'x-forwarded-proto': req.headers['x-forwarded-proto'] || 'https',
      },
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res, { end: true });
    }
  );

  proxyReq.on('error', (err) => {
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end(`Upstream error: ${err.message}`);
  });

  req.pipe(proxyReq, { end: true });
});

// Full WebSocket / HTTP Upgrade piping for Gemini Live Audio & Next.js HMR
server.on('upgrade', (req, clientSocket, head) => {
  const target = pickTarget(req.url || '/');
  const upstreamSocket = net.connect(target.port, target.host, () => {
    const headerLines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      const name = req.rawHeaders[i];
      const value = req.rawHeaders[i + 1];
      if (name.toLowerCase() === 'host') {
        headerLines.push(`Host: ${target.host}:${target.port}`);
      } else {
        headerLines.push(`${name}: ${value}`);
      }
    }
    headerLines.push('', '');
    upstreamSocket.write(headerLines.join('\r\n'));
    if (head && head.length > 0) {
      upstreamSocket.write(head);
    }
    upstreamSocket.pipe(clientSocket);
    clientSocket.pipe(upstreamSocket);
  });

  upstreamSocket.on('error', () => {
    clientSocket.destroy();
  });
  clientSocket.on('error', () => {
    upstreamSocket.destroy();
  });
});

server.listen(LISTEN_PORT, LISTEN_HOST, () => {
  console.log(`doycho TMA proxy listening on http://${LISTEN_HOST}:${LISTEN_PORT} -> web:3000, api:8000`);
});
