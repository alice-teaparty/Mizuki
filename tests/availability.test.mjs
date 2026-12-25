import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sql, setup, request, DB, log, runReq, origin } from './fixture.mjs';
setup(93);
const get = (path, headers = {}) => runReq(new Request(origin + path, { headers }));
const patch = async (pattern, replacement, task) => {
  const prepare = DB.prepare;
  try {
    DB.prepare = (sql, ...params) => {
      if (pattern.test(sql)) throw replacement;
      return prepare(sql, ...params);
    };
    return await task();
  } finally { DB.prepare = prepare; }
};

test('static files, unknown routes, robots, health and login shell do not touch D1', async () => {
  const start = log.length;
  for (const [path, status] of Object.entries({
    '/robots.txt':200, '/assets/midnight.webp':200, '/favicon.ico':302,
    '/missing.png':404, '/missing':404, '/atom.xml':302, '/admin':200,
    '/api/v1/health':200, '/api/public/missing':404,
  })) assert.equal((await request(path)).status, status, path);
  assert.equal(log.length, start);
});

test('only explicit quota errors have a reset date, skip public retries, and never show a stale draft', async () => {
  assert.equal((await get('/posts/tea-0')).status,200);
  sql.exec("UPDATE posts SET draft=1 WHERE slug='tea-0'");
  const pattern = /FROM site_state/;
  await patch(pattern, new Error('7500 exceeded unrelated limit'), async () => {
    const r = await get('/');
    assert.equal(r.status,500);
    assert.equal(r.headers.get('Retry-After'), null);
    assert.doesNotMatch(await r.text(),/7500|unrelated|额度/);
  });
  const now = Date.now;
  try {
    Date.now = () => Date.parse('2026-12-25T23:59:30.050Z');
    const quota = new Error('D1_ERROR', {cause:new Error('Your account has exceeded D1’s free tier daily row read limit.')});
    await patch(pattern,quota,async()=>{
      const r = await get('/posts/tea-0');
      const html = await r.text();
      assert.equal(r.status,503);
      assert.equal(r.headers.get('Retry-After'),'30');
      assert.equal(r.headers.get('Cache-Control'),'no-store');
      assert.match(html,/北京时间 2026-12-26 08:00/);
      assert.doesNotMatch(html,/article-title|D1_ERROR/);
    });
    const start=log.length;
    const data=await request('/api/public/stats');
    assert.equal(data.status,503);
    assert.equal(data.json.code,'D1_READ_QUOTA');
    assert.equal(data.json.retryAt,'2026-12-26T00:00:00.000Z');
    assert.equal((await get('/')).status,503);
    assert.equal((await get('/admin')).status,200);
    assert.equal(log.length,start);
    Date.now=()=>Date.parse('2026-12-26T00:00:01Z');
    assert.equal((await get('/posts/tea-0')).status,404);
    assert.equal((await get('/')).status,200);
  } finally { Date.now = now; }
});

test('failure to write a view leaves pages readable and suppresses repeated public writes', async () => {
  const now=Date.now;
  try {
    Date.now=()=>Date.parse('2026-12-25T11:00:00Z');
    await patch(/UPDATE posts SET views=/,new Error('D1_ERROR: daily row write limit'),async()=>{
      assert.equal((await get('/posts/tea-1')).status,200);
    });
    const at=log.length;
    assert.equal((await get('/posts/tea-1')).status,200);
    assert.equal(log.length-at,1);
    const like=await request('/api/public/posts/tea-1/like','POST');
    assert.equal(like.status,503);assert.equal(like.json.code,'D1_WRITE_QUOTA');
    assert.equal((await request('/api/public/stats')).status,200);
    Date.now=()=>Date.parse('2026-12-25T11:01:31Z');
    assert.equal((await request('/api/public/posts/tea-1/like','POST')).status,200);
  } finally { Date.now=now; }
});

test('prefetch, HEAD and recognised crawlers do not create views', async () => {
  const at=log.length;
  const path='/posts/tea-3';
  for(const headers of [{'Sec-Purpose':'prefetch;prerender'}, {Purpose:'prefetch'},{'User-Agent':'Googlebot/2.1'}]) {
    assert.equal((await get(path,headers)).status,200);
  }
  assert.equal((await request(path,'HEAD')).status,200);
  assert.ok(!log.slice(at).some(q=>/UPDATE posts SET views/.test(q)));
});

test('repeated public searches use one scan per generation and do not resurface unpublished results',async()=>{
  const phrase='search-bird';
  sql.exec("UPDATE posts SET title='search-bird' WHERE slug='tea-4'");
  const url='/api/public/search?q='+phrase;
  const at=log.length;
  const pages=await Promise.all(Array.from({length:5},()=>request(url)));
  assert(pages.every(r=>r.json.posts.length===1&&r.json.posts[0].slug==='tea-4'));
  assert.equal(log.slice(at).filter(q=>/title LIKE/.test(q)).length,1);
  sql.exec("UPDATE posts SET draft=1 WHERE slug='tea-4'");
  assert.equal((await request(url)).json.posts.length,0);
});

test('deep bogus pagination is bounded, random only chooses published posts',async()=>{
  const start=log.length;
  for(const p of ['/page/9999999','/page/nan','/page/0']) assert.equal((await get(p)).status,404);
  assert.ok(!log.slice(start).some(q=>/OFFSET/.test(q)));
  for(let i=0;i<80;i++){
    const response=await get('/random');
    assert.equal(response.status,302);
    const slug=response.headers.get('location').split('/').at(-1);
    assert.equal(sql.prepare('SELECT draft FROM posts WHERE slug=?').get(slug).draft,0);
  }
});

test('deletion leaves a tombstone for a prior request even when a different post reuses its slug',async()=>{
  const data={title:'one', content:'first record',slug:'same-link',request_id:'post-deleted'};
  const post=()=>request('/api/v1/posts','POST',data);
  assert.equal((await post()).status,201);
  assert.equal((await request('/api/v1/posts/same-link','DELETE')).status,200);
  assert.equal((await request('/api/v1/posts','POST',{...data,title:'two',request_id:'replacement'})).status,201);
  assert.equal((await post()).status,409);
});
