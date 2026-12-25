import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sql, setup, request, DB, log } from './fixture.mjs';
setup(1060);
const get = (path, location) => request(path, 'GET', null, location);
const scalar = (q, ...params) => Object.values(sql.prepare(q).get(...params))[0];
const submit = (data) => request('/api/v1/posts', 'POST', data);
const update = (slug, data) => request('/api/v1/posts/' + slug, 'PUT', data);
const checkStats = () => {
  const state = sql.prepare('select * from site_state').get();
  assert.equal(state.published, scalar('select count(*) from posts where draft=0'));
  assert.equal(state.views, scalar('select sum(views) from posts where draft=0'));
  assert.equal(state.words, scalar('select sum(word_count) from posts where draft=0'));
  assert.equal(state.comments, scalar("select count(*) from comments where status='approved'"));
  assert.equal(scalar('select sum(n) from label_counts'), scalar('select count(*) from post_labels'));
  sql.exec("INSERT INTO posts_fts(posts_fts,rank) VALUES('integrity-check',1)");
};

test('eight simultaneous cold articles share navigation, skip panels, hit still counts a read', async () => {
  const first = log.length;
  const pages = await Promise.all(Array.from({length:8}, (_,i)=>get('/posts/tea-'+i)));
  const queries = log.slice(first);
  assert.ok(pages.every(x=>x.status===200));
  assert.equal(queries.filter(q=>q.includes('FROM site_settings')).length,1);
  assert.ok(!queries.some(q=>/FROM (custom_widgets|label_counts)/.test(q)));
  const adjacent=queries.filter(q=>q.includes('idx_posts_chronological'));
  assert.equal(adjacent.length,16);
  assert.ok(adjacent.every(q=>!sql.prepare('EXPLAIN QUERY PLAN '+q).all('2026-11-20',300).some(r=>/TEMP B-TREE|SCAN/.test(r.detail))));
  const before = scalar("select views from posts where slug='tea-0'");
  const at = log.length;
  await get('/posts/tea-0?utm_source=local');
  assert.equal(log.length-at,2);
  assert.equal(scalar("select views from posts where slug='tea-0'"),before+1);
  console.log({coldQueries:queries.length,hotQueries:log.length-at}); checkStats();
});

test('revision reaches both nodes and neighbours, tag counts are exact', async () => {
  const list = ['/','/posts/tea-2','/category/'+encodeURIComponent('日常日记'),'/tag/'+encodeURIComponent('冬天'),'/archive'];
  for(const path of list) for(const node of ['a','b']) assert.equal((await get(path,node)).status,200);
  assert.equal((await update('tea-1',{title:'edited-neighbour'})).status,200);
  for(const path of list) for(const node of ['a','b']) assert.ok((await get(path,node)).body.includes('edited-neighbour'),path);
  const wild = await get('/api/v1/posts?tag=%25');assert.equal(wild.json.total,0);
  const cat = await get('/category/'+encodeURIComponent('日常日记')+'?page=2');assert.match(cat.body,/canonical[^>]+\?page=2/);
  const sitemap = (await get('/sitemap.xml')).body;
  assert.equal((sitemap.match(/\/posts\//g)||[]).length,1060);assert.match(sitemap,/\/p\/about/);
  assert.match((await get('/robots.txt')).body,/Sitemap:/);checkStats();
});

test('no partial post when settings fail, same key is atomic, mismatched payload conflicts',async()=>{
  const data={title:'publishing',content:'test',request_id:'check-01',tags:['a','a','%']};
  const old=DB.prepare;
  try { DB.prepare=(q,...a)=>{if(q.includes('FROM site_settings'))throw new Error('daily row read limit');return old(q,...a)};
    assert.equal((await submit(data)).status,503);
  }finally{DB.prepare=old}
  assert.equal(scalar("select count(*) from posts where title='publishing'"),0);
  const both=await Promise.all([submit(data),submit(data)]);
  assert.deepEqual(both.map(r=>r.status).sort(),[200,201]);
  assert.equal(both[0].json.slug,both[1].json.slug);
  assert.equal((await submit({...data,content:'changed'})).status,409);
  assert.equal((await get('/api/v1/posts?tag=%25')).json.total,1);checkStats();
});

test('concurrent edits cannot silently overwrite each other, draft publishing keeps slug',async()=>{
  const post={title:'new-draft',content:'tea',draft:true};const slug=(await submit(post)).json.slug;
  assert.equal((await get('/posts/'+slug)).status,404);
  const expected_updated_at=(await get('/api/v1/posts/'+slug)).json.updated_at;
  const edits=await Promise.all([update(slug,{title:'edited',expected_updated_at}),update(slug,{mood:'rain',expected_updated_at})]);
  assert.deepEqual(edits.map(x=>x.status).sort(),[200,409]);
  assert.equal((await update(slug,{draft:false})).json.published,true);
  assert.equal((await get('/posts/'+slug)).status,200);
  await request('/api/v1/posts/'+slug,'DELETE');checkStats();
});

test('comment threads remain scoped and delete every descendant',async()=>{
  const add=(slug,parent_id,content)=>request('/api/public/posts/'+slug+'/comments','POST',{author_name:'Alice',content,parent_id});
  const root=(await add('tea-1',null,'one')).json.id;
  assert.equal((await add('tea-2',root,'wrong')).status,400);
  const child=(await add('tea-1',root,'two')).json.id;
  const reply=await request('/api/v1/comments/'+child+'/reply','POST',{content:'three'});
  assert.equal(reply.status,201);await request('/api/v1/comments/'+root,'DELETE');
  assert.equal((await get('/api/public/posts/tea-1/comments')).json.comments.length,0);checkStats();
});

test('Bangumi fetches all pages and rolls back a failed insert',async()=>{
  const original = globalThis.fetch;
  const sync = ()=>request('/api/v1/anime/sync','POST',{});
  sql.exec("INSERT INTO anime_items(title) VALUES('old')");
  try {
    globalThis.fetch=async()=>new Response(null,{status:503});assert.equal((await sync()).status,502);
    const pages=[];
    globalThis.fetch=async url=>{
      const o=Number(new URL(url).searchParams.get('offset'));pages.push(o);
      return Response.json({total:123,data:Array.from({length:Math.min(50,123-o)},(_,i)=>({type:3,subject:{name:'title-'+(o+i),id:o+i+1}}))});
    };
    sql.exec("CREATE TRIGGER fail BEFORE INSERT ON anime_items WHEN new.title='title-53' BEGIN SELECT RAISE(ABORT, 'fail'); END;");
    assert.equal((await sync()).status,502);assert.equal(scalar('SELECT title FROM anime_items'),'old');
    sql.exec('DROP TRIGGER fail');pages.length=0;
    assert.equal((await sync()).json.synced,123); assert.deepEqual(pages,[0,50,100]);
    assert.equal(scalar('select count(*) from anime_items'),123);
  }finally{globalThis.fetch=original}
});

test('draft replay returns current state and draft search is private and paginated',async()=>{
  const body={title:'unique%_tea',category:'tea',content:'original',draft:true,request_id:'draft-again'};
  const draft=(await submit(body)).json;
  assert.equal((await get('/api/public/search?q=unique%25_tea')).json.posts.length,0);
  assert.equal((await get('/api/v1/posts?q=unique%25_tea&include_draft=1&category=tea&limit=1')).json.total,1);
  assert.equal((await get('/api/v1/posts?q=unique%25_tea&include_draft=1&category=other')).json.total,0);
  assert.equal((await get('/api/v1/posts?q=unique%25_tea&status=draft&category=tea')).json.total,1);
  assert.equal((await get('/api/v1/posts?q=unique%25_tea&include_draft=1&status=published')).json.total,0);
  const edit=await update(draft.slug,{draft:false,content:'one two three four five six'});
  assert.equal(edit.json.published,true);
  assert.equal((await get('/api/v1/posts?q=unique%25_tea&status=draft')).json.total,0);
  const again=(await submit(body)).json;
  assert.ok(again.duplicate && !again.draft);
  assert.equal(again.word_count,(await get('/api/v1/posts/'+draft.slug)).json.word_count);
  assert.equal((await get('/api/public/search?q=%25_tea')).json.posts.length,1);
  await request('/api/v1/posts/'+draft.slug,'DELETE');
  assert.equal((await submit(body)).status,409);
  checkStats();
});

test('dated backfills use time and stable id order, skipping drafts',async()=>{
  const item={title:'backfill',content:'local',published_at:'2026-12-24 18:35:00'};
  for(const slug of ['older','hidden','newer']) await submit({...item,slug,draft:slug==='hidden'});
  const older=(await get('/posts/older')).body;
  assert.match(older,/class="adj-card"[^>]*href="\/posts\/tea-1"/);
  assert.match(older,/class="adj-card"[^>]*href="\/posts\/newer"/);
  assert.doesNotMatch(older,/href="\/posts\/hidden"/);
  assert.match((await get('/posts/newer')).body,/class="adj-card"[^>]*href="\/posts\/tea-0"/);
  checkStats();
});

test('upgrade, repeat and rollback preserve business records',()=>{
  const before=scalar('select count(*) from posts');
  for(const f of ['0002-reading-room','rollback/0002','0002-reading-room']){
    sql.exec(readFileSync('db/'+f+'.sql','utf8'));assert.equal(scalar('select count(*) from posts'),before);
  }
  checkStats();assert.equal(scalar('pragma integrity_check'),'ok');
});

test('edits and view changes in the same statement preserve counters across draft transitions and rebuilds', () => {
  const run = sql.prepare('UPDATE posts SET draft=?, views=?, title=? WHERE slug=?');
  for (const [draft, views] of [[0,4],[0,7],[1,9],[1,12],[0,15],[0,8]]) {
    run.run(draft,views,'统计回归 · '+views,'tea-101');
    checkStats();
  }
  const prev = sql.prepare('SELECT * FROM site_state').get();
  sql.exec(readFileSync('db/0002-reading-room.sql','utf8'));
  checkStats();
  const next = sql.prepare('SELECT * FROM site_state').get();
  assert.equal(next.revision,prev.revision+1);
  assert.deepEqual({...next,revision:0},{...prev,revision:0});
});

test('missing pages and API routes return proper 404 responses without redirecting',async()=>{
  for (const path of ['/lost-page','/p/unknown','/posts/not-there']) {
    const page=await get(path);assert.equal(page.status,404);assert.match(page.body,/走错了房间/);
  }
  const route=await get('/api/public/not-there');assert.equal(route.status,404);assert.ok(route.json.error);
});
