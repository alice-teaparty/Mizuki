import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sql, setup, request, log, runReq, origin } from './fixture.mjs';
setup(12);
const api = '/api/v1/comments/';
const add = (content, parent=null, post=12, admin=0, status='approved') => sql.prepare(
  'INSERT INTO comments (post_id,parent_id,author_name,author_email,ip_hash,content,is_admin,status) VALUES (?,?,?,?,?,?,?,?)'
).run(post,parent,admin?'爱丽丝':'同名访客','private@invalid.local','not-for-llm',content,admin,status).lastInsertRowid;
const read = (id, depth=6) => request(api+id+'/context?depth='+depth);
const reply = (id, content='回信') => request(api+id+'/reply-once','POST',{content});

test('private, cursor-only bootstrap, one indexed query per idle poll, bounded ascending pages',async()=>{
  for (const path of ['inbox','1/context','1/reply-once']) {
    const res = await runReq(new Request(origin+api+path,{method:path.includes('once')?'POST':'GET'}));
    assert.equal(res.status,401);
  }
  assert.equal((await request(api+'inbox?after=-2')).status,400);
  const start=await request(api+'inbox'); assert.equal(start.cache, 'no-store');
  const {cursor,ids}=start.json; assert.equal(cursor,1); assert.deepEqual(ids,[]);
  const at=log.length;
  assert.deepEqual((await request(api+'inbox?after=1')).json,{cursor:1,ids:[]});
  assert.equal(log.length,at+1);
  const plan=sql.prepare('EXPLAIN QUERY PLAN '+log[at]).all(1,20);
  assert.ok(plan.some(x=>/INTEGER PRIMARY KEY/.test(x.detail)) && !plan.some(x=>/SCAN|TEMP B-TREE/.test(x.detail)));
  add('管理员',null,12,1); const end=add('隐藏',null,12,0,'pending'); const next=add('访客');
  assert.deepEqual((await request(api+'inbox?after=1&limit=2')).json,{cursor:end,ids:[]});
  assert.deepEqual((await request(api+'inbox?after='+end)).json,{cursor:next,ids:[next]});
});

test('only approved direct ancestors and public post, no unrelated content or contact details',async()=>{
  const root=add('红茶'); const alice=add('配草莓吗？',root,12,1); add('另一个人',root);
  const target=add('好呀',alice);const res=await read(target);
  assert.equal(res.status,200); assert.ok(res.json.excerpt.includes('可可'));
  assert.deepEqual(res.json.history.map(x=>x.content),['红茶','配草莓吗？']);
  assert.doesNotMatch(res.body,/另一个人|private@|not-for-llm|ip_hash|author_email/);
  assert.deepEqual((await read(target,0)).json.history,[]);
  assert.deepEqual((await read(target,1)).json.history.map(x=>x.id),[alice]);
  assert.deepEqual((await read(add('别的文章',root,11))).json.history,[]);
  sql.prepare("UPDATE comments SET status='hidden' WHERE id=?").run(alice);
  assert.deepEqual((await read(target)).json.history,[]);
});

test('unread badge counts beyond the current page and excludes hidden or private posts',async()=>{
  const first=add('页面以外'), second=add('最新留言');
  add('等待审核',null,12,0,'pending'); add('不是新留言',null,12,1);
  add('未发布文章',null,9);sql.exec('UPDATE posts SET draft=1 WHERE id=9');
  const total=()=>sql.prepare("SELECT COUNT(*) AS n FROM comments c JOIN posts p ON p.id=c.post_id WHERE c.status='approved' AND c.is_admin=0 AND c.replied_by_alice=0 AND p.draft=0").get().n;
  let result=await request('/api/v1/comments?limit=1&count=1');
  assert.equal(result.json.comments.length,1); assert.equal(result.json.unread_total,total());
  assert.equal((await request('/api/v1/stats')).json.unreadComments, total());
  await reply(first); await reply(second);
  result=await request('/api/v1/comments?limit=100&unread=1&count=1');
  assert.equal(result.json.unread_total,total()); assert.equal(result.json.comments.length,total());
});

test('guarded send is idempotent and respects moderation, removal, manual sends and drafts',async()=>{
  const id=add('只回复一次');assert.equal((await reply(id,' ')).status,400);
  assert.equal((await reply(id)).status,201);
  assert.equal((await reply(id)).status,409); assert.equal((await read(id)).status,409);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM comments WHERE parent_id=?').get(id).n,1);
  const manual=add('手动优先');await request(api+manual+'/reply','POST',{content:'手动'});
  assert.equal((await reply(manual)).status,409);
  const draft=add('草稿',null,10);sql.exec('UPDATE posts SET draft=1 WHERE id=10');
  for (const skip of [draft,add('隐藏',null,12,0,'hidden'),add('管理员',null,12,1),999999]) {
    assert.equal((await read(skip)).status,409);assert.equal((await reply(skip)).status,409);
  }
  const disabled=add('暂停');sql.exec("INSERT OR REPLACE INTO site_settings(key,value) VALUES('comments_enabled','false')");
  assert.equal((await read(disabled)).status,409);assert.equal((await reply(disabled)).status,409);
  assert.equal(sql.prepare('SELECT replied_by_alice AS done FROM comments WHERE id=?').get(disabled).done,0);
});
