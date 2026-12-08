// 지인 시험용: 웹으로 내보낸 앱(dist)과 API 서버를 한 주소로 묶어 띄운다. 배포가 아니다.
//   npm run share   →  http://localhost:8090  (터널로 이 주소를 밖에 열면 휴대폰 브라우저에서 열린다)
// /api/* 는 내 컴퓨터의 API 서버(8080)로 넘기고, 나머지는 dist의 파일. 없는 경로는 index.html (한 장짜리 웹앱)
import { execSync } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import http from 'node:http';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.PORT ?? 8090);
const API = new URL(process.env.API ?? 'http://localhost:8080');
const DIST = join(import.meta.dirname, '..', 'dist');
// 먼저 웹으로 내보낸다: API는 같은 주소의 /api, 이름으로 들어가는 로그인을 켠다
if (!process.argv.includes('--no-build')) {
  execSync('npx expo export -p web', {
    stdio: 'inherit',
    env: { ...process.env, EXPO_PUBLIC_API_URL: '/api', EXPO_PUBLIC_DEV_LOGIN: 'true' },
  });
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
};

http
  .createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    // 링크를 받은 사람이 배속 모드 같은 개발 기능을 부르지 못하게 막는다
    // 시험용 하루 넘기기·한 살 올리기는 연다 (서버가 내 아이인지 확인한다)
    const testOnly = /^\/api\/dev\/children\/\d+\/(next-day|grow)$/.test(url.pathname);
    if (url.pathname.startsWith('/api/dev/') && !testOnly) {
      res.writeHead(404).end();
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      // 브라우저 입장에서는 같은 주소라 출처 검사(CORS)가 필요 없다. Origin을 빼고 넘긴다
      const { origin: _origin, referer: _referer, ...headers } = req.headers;
      const up = http.request(
        {
          host: API.hostname,
          port: API.port,
          path: url.pathname.slice(4) + url.search,
          method: req.method,
          headers: { ...headers, host: API.host },
        },
        (r) => {
          res.writeHead(r.statusCode ?? 502, r.headers);
          r.pipe(res);
        },
      );
      up.on('error', () => {
        res.writeHead(502).end('API 서버가 꺼져 있어요');
      });
      req.pipe(up);
      return;
    }
    // 경로가 dist 밖으로 나가지 못하게
    const file = normalize(join(DIST, decodeURIComponent(url.pathname)));
    const ok = file.startsWith(DIST) && existsSync(file) && statSync(file).isFile();
    const path = ok ? file : join(DIST, 'index.html');
    res.writeHead(200, { 'Content-Type': types[extname(path)] ?? 'application/octet-stream' });
    createReadStream(path).pipe(res);
  })
  .listen(PORT, () => console.log(`공유 서버: http://localhost:${PORT}`));
