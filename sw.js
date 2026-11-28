/* 静态压缩加载：把 GitHub Pages 上的 .gz 资源在浏览器内解压后交给 Godot。
   这样首次加载传输量从约 54 MB 降到约 15 MB，并且不依赖服务器设置响应头。 */
const GZ_EXTENSIONS = ['.wasm', '.pck', '.js'];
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

function matches(pathname) {
	return GZ_EXTENSIONS.some((ext) => pathname.endsWith(ext));
}

function mimeFor(pathname) {
	for (const [ext, mime] of Object.entries(MIME_TYPES)) {
		if (pathname.endsWith(ext)) return mime;
	}
	return 'application/octet-stream';
}

async function compressedResponse(request, url) {
	if (typeof DecompressionStream === 'undefined') {
		return fetch(request);
	}
	if (request.headers.has('range')) {
		return fetch(request);
	}
	const gzUrl = url.origin + url.pathname + '.gz';
	const gz = await fetch(gzUrl, { cache: 'no-cache' });
	if (!gz.ok) {
		return fetch(request);
	}
	const stream = gz.body.pipeThrough(new DecompressionStream('gzip'));
	return new Response(stream, {
		status: 200,
		headers: {
			'Content-Type': mimeFor(url.pathname),
			'Cache-Control': 'public, max-age=31536000, immutable',
		},
	});
}

self.addEventListener('fetch', (event) => {
	if (event.request.method !== 'GET') return;
	const url = new URL(event.request.url);
	if (url.origin !== self.location.origin) return;
	if (!matches(url.pathname)) return;
	event.respondWith(
		compressedResponse(event.request, url).catch(() => fetch(event.request))
	);
});
