/*
  KIDORU 電波がなくても開けるようにするしくみ（ネット優先）
  ・ネットにつながっているとき … 毎回ホームページから最新版を取ってきて、控えも新しくする
  ・つながらない／電波が弱く4秒以上かかるとき … 端末に控えてある版で開く
  ふだんは index.html を上書きするだけで更新できます。このファイルを書き換える必要はありません。
*/
const CACHE = 'kidoru-v1';
const FILES = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];
const WAIT_MS = 4000;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('kidoru-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(networkFirst(req));
});

async function networkFirst(req){
  const cache = await caches.open(CACHE);
  const fromNet = fetch(req, {cache: 'no-cache'}).then(res => {
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  });
  fromNet.catch(() => { /* 控えで開いたあとに失敗しても何もしない */ });
  const fromCache = () => cache.match(req, {ignoreSearch: true})
    .then(r => r || (req.mode === 'navigate' ? cache.match('./index.html') : undefined));
  // 電波が弱くて時間がかかるときは、控えがあればそちらで先に開く
  const slow = new Promise(resolve => setTimeout(resolve, WAIT_MS)).then(fromCache);
  try {
    const first = await Promise.race([fromNet, slow.then(r => r || fromNet)]);
    return first;
  } catch (err) {
    const r = await fromCache();
    if (r) return r;
    throw err;
  }
}
