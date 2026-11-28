/* 静态压缩加载：把 .gz 资源在浏览器内解压后交给 Godot。
   GitHub Pages 在国内下载很慢，所以大文件走 jsDelivr CDN（同样来自这个公开仓库），
   失败时回退到 GitHub Pages 同源文件。首次加载传输量从约 54 MB 降到约 17 MB。 */
const GZ_FILES = new Set(['index.js', 'index.wasm', 'index.side.wasm', 'index.pck']);
const CDN_BASE = 'https://fastly.jsdelivr.net/gh/xlg0722/pool-strike-web@7417f7fd181a2c381ec415c7ac8afe87fc7efff2/';
const MIME_TYPES = {
	'.wasm': 'application/wasm',
	'.pck': 'application/octet-stream',
	'.js': 'text/javascript',
};

self.addEventListener('install', () => {
	self.skipWaiting();
});

self.addEventListener('activate', (event) => {
	event.waitUntil(self.clients.claim());
});

function fileName(pathname) {
	const parts = pathname.split('/');
	return parts[parts.length - 1];
}

function mimeFor(name) {
	for (const [ext, mime] of Object.entries(MIME_TYPES)) {
		if (name.endsWith(ext)) return mime;
	}
	return 'application/octet-stream';
}

async function tryDecompress(gzUrl, name) {
	const response = await fetch(gzUrl, { cache: 'no-cache' });
	if (!response.ok) return null;
	if (typeof DecompressionStream === 'undefined') return null;
	const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
	return new Response(stream, {
		status: 200,
		headers: {
			'Content-Type': mimeFor(name),
			'Cache-Control': 'public, max-age=3600',
		},
	});
}

async function compressedResponse(request, url) {
	const name = fileName(url.pathname);
	if (request.headers.has('range')) {
		return fetch(request);
	}
	const sources = [
		CDN_BASE + name + '.gz',
		url.origin + url.pathname + '.gz',
	];
	for (const gzUrl of sources) {
		try {
			const result = await tryDecompress(gzUrl, name);
			if (result !== null) return result;
		} catch (err) {
			/* 尝试下一个来源 */
		}
	}
	return fetch(request);
}

self.addEventListener('fetch', (event) => {
	if (event.request.method !== 'GET') return;
	const url = new URL(event.request.url);
	if (!GZ_FILES.has(fileName(url.pathname))) return;
	event.respondWith(
		compressedResponse(event.request, url).catch(() => fetch(event.request))
	);
});
