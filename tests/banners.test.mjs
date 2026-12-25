import assert from 'node:assert/strict';
import {test} from 'node:test';
import {setup, request, sql, origin, runReq, log} from './fixture.mjs';

setup(8);
const url = '/api/v1/banners';
const read = async () => (await request(url)).json;
const write = (device, state, changes) => request(`${url}/${device}`, 'PUT', {version:state.version,...changes});
const home = async (region='a') => (await request('/','GET',null,region)).body;
const setting = value => request('/api/v1/settings','PUT',value);
const original = await read();

test('editor is private, has independent original sets, reads only the two banner entries',async()=>{
  assert.equal((await runReq(new Request(origin+url))).status,401);
  const start=log.length;
  const res=await request(url);
  assert.equal(res.cache,'no-store');
  assert.equal(log.length-start,1);
  assert.match(log.at(-1),/WHERE key IN/);
  assert.deepEqual(Object.keys(res.json),['desktop','mobile']);
  for(const [device,prefix] of [['desktop','d'],['mobile','m']]){
    const state=res.json[device];
    assert.deepEqual(state.items,[1,2,3,4].map(n=>`/assets/banner-${prefix}${n}.webp`));
    assert.deepEqual(state.items,state.defaults);
    assert.ok(state.version);
  }
});

test('adding, inserting, replacing, moving and deleting preserve the other device and refresh cached pages',async()=>{
  for(const region of ['a','b'])await home(region);
  let desktop=original.desktop;
  const edit=async changes=>{
    const r=await write('desktop',desktop,changes);
    assert.equal(r.status,200,r.body);
    desktop=r.json;
    return desktop.items;
  };
  const [a,b,c,d]=desktop.items;
  const p='https://example.org/art.webp?x=2&v=3';
  assert.deepEqual(await edit({action:'add',url:p}),[a,b,c,d,p]);
  assert.deepEqual(await edit({action:'move',index:5,to:1}),[p,a,b,c,d]);
  for(const region of ['a','b'])assert.ok((await home(region)).includes('art.webp?x=2&amp;v=3'));
  assert.deepEqual(await edit({action:'delete',index:2}),[p,b,c,d]);
  assert.deepEqual(await edit({action:'replace',index:1,url:' /assets/photo.png '}),['/assets/photo.png',b,c,d]);
  assert.deepEqual(await edit({action:'add',index:2,url:a}),['/assets/photo.png',a,b,c,d]);
  assert.deepEqual((await read()).mobile,original.mobile);
  assert.deepEqual(await edit({action:'reset'}),original.desktop.items);
});

test('conflicting first inserts and subsequent updates fail atomically; device versions are independent',async()=>{
  sql.exec("DELETE FROM site_settings WHERE key='desktop_banners'");
  for(const urls of [['/assets/a.webp','/assets/b.webp'],['/assets/c.webp','/assets/d.webp']]){
    const state=(await read()).desktop;
    const writes=await Promise.all(urls.map(url=>write('desktop',state,{action:'add',url})));
    assert.deepEqual(writes.map(x=>x.status).sort(),[200,409]);
    const winner=writes.find(x=>x.status===200).json;
    assert.deepEqual((await read()).desktop,winner);
    const stale=await write('desktop',state,{action:'delete',index:1});
    assert.equal(stale.status,409);
    assert.equal(stale.json.code,'BANNER_CONFLICT');
    assert.deepEqual((await read()).desktop,winner);
  }
  assert.equal((await write('desktop',original.mobile,{action:'reset'})).status,409);
  const revision=()=>sql.prepare('select revision from site_state').get().revision;
  const current=(await read()).desktop;
  const pre=revision();
  const same=await write('desktop',current,{action:'save',items:current.items});
  assert.equal(same.json.unchanged,true);
  assert.equal(revision(),pre);
  assert.equal((await write('desktop',current,{action:'reset'})).status,200);
});

test('last image can be removed without an accidental reset or shared fallback',async()=>{
  const state=(await write('mobile',original.mobile,{action:'save',items:['/assets/banner-m2.webp']})).json;
  const empty=await write('mobile',state,{action:'delete',index:1});
  assert.deepEqual(empty.json.items,[]);
  assert.deepEqual((await read()).desktop,original.desktop);
  const html=await home();
  assert.match(html,/srcset="data:image\/gif/);
  assert.match(html,/src="\/assets\/banner-d1.webp"/);
  const other=await write('desktop',original.desktop,{action:'save',items:[]});
  const noImages=await home();
  assert.match(noImages,/data-backgrounds="\[\[\],\[\]\]"/);
  assert.doesNotMatch(noImages,/content="[^"]*undefined"/);
  assert.equal((await write('desktop',other.json,{action:'reset'})).status,200);
  assert.equal((await write('mobile',empty.json,{action:'reset'})).status,200);
  assert.deepEqual(await read(),original);
});

test('malformed paths, oversized lists and invalid positions never change a gallery or unrelated setting',async()=>{
  const state=(await read()).desktop;
  for(const url of ['','/','/posts/tea-0','/assets/../posts/tea-0','data:image/png,x','//example.org','https://','https://a:b@example.org','https://example.org/a b','/assets/a\\c.png',null,0,'x'.repeat(2050)]){
    assert.equal((await write('desktop',state,{action:'add',url})).status,400);
  }
  for(const action of [{action:'save'},{action:'save',items:[null]},{action:'save',items:Array(41).fill('/assets/a.webp')},{action:'delete',index:0},{action:'delete',index:'1'},{action:'replace',index:22,url:'/assets/a.png'},{action:'move',index:1,to:2.5},{action:'clear'}]){
    assert.equal((await write('desktop',state,action)).status,400);
  }
  assert.equal((await write('all',state,{action:'reset'})).status,400);
  assert.equal((await write('desktop',{}, {action:'reset'})).status,400);
  const bad=await setting({site_title:'bad',desktop_banners:['/assets/valid.webp','malformed']});
  assert.equal(bad.status,400);
  assert.notEqual((await request('/api/v1/settings')).json.site_title,'bad');
  assert.deepEqual(await read(),original);
});

test('legacy settings accept arrays, JSON lists and clearing to restore the original artwork',async()=>{
  const items=['/assets/banner-d3.webp'];
  assert.equal((await setting({desktop_banners:JSON.stringify(items),mobile_banners:items})).status,200);
  const state=await read();
  assert.deepEqual(state.desktop.items,items);
  assert.deepEqual(state.mobile.items,items);
  assert.equal((await setting({desktop_banners:[],mobile_banners:'[]'})).status,200);
  assert.deepEqual(await read(),original);
});
