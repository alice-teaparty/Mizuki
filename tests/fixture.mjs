import {DatabaseSync} from 'node:sqlite';
import {readFileSync,existsSync} from 'node:fs';
import {join,extname} from 'node:path';
import {createServer} from 'node:http';
import app from '../dist/_worker.js';
const sql = new DatabaseSync(':memory:');
sql.exec(readFileSync('db/0001-initial.sql','utf8'));
sql.exec(readFileSync('db/0002-reading-room.sql','utf8'));
sql.exec('PRAGMA foreign_keys=ON');
const log=[];
function prepare(q,params=[]){
 const exec=(action)=>{log.push(q);const stmt=sql.prepare(q);if(action==='run'){const r=stmt.run(...params);return {success:true,meta:{last_row_id:r.lastInsertRowid,changes:r.changes}}}if(action==='first')return stmt.get(...params)??null;return {results:stmt.all(...params),success:true}};
 return {bind:(...args)=>prepare(q,args), first:async()=>exec('first'), all:async()=>exec('all'), run:async()=>exec('run')};
}
const DB={prepare,batch:async stmts=>{sql.exec('BEGIN');try{let out=[];for(const s of stmts)out.push(await s.run());sql.exec('COMMIT');return out}catch(e){sql.exec('ROLLBACK');throw e}}};
const cacheAt=()=>{const map=new Map();return {map,async match(k){return map.get(k.url)?.clone()},async put(k,r){map.set(k.url,r.clone())},async delete(k){return map.delete(k.url)}}};
const cachesByLocation={a:cacheAt(),b:cacheAt()};globalThis.caches={default:cachesByLocation.a};
const types={'.woff2':'font/woff2','.svg':'image/svg+xml','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.gif':'image/gif','.webp':'image/webp','.png':'image/png'};
const env={DB,API_KEY:'local-fixture-only',ASSETS:{async fetch(req){const path=new URL(req.url).pathname; if(!/^\/assets\/[a-zA-Z\d_.-]+$/.test(path))return new Response('Not found',{status:404});const f=join('dist',path);return existsSync(f)?new Response(readFileSync(f),{headers:{'Content-Type':types[extname(f)]||'application/octet-stream'}}):new Response(null,{status:404})}}};
const origin='http://127.0.0.1:41783';
function setup(n){
 const settings={music_enabled:'false',site_url:origin,home_title:"Alice's Tea Party",home_subtitles:'["红茶正好，进来坐坐吧。","今天也很好，因为还没到明天。"]',announcement_title:'今日茶单',announcement_content:'今天的茶会有热可可和草莓塔。想听听你这一周的小收获。',profile_bio:'喜欢收集生活里的小片段，在茶会里写下大家的笑声。'};
 for(const [k,v] of Object.entries(settings))sql.prepare('INSERT INTO site_settings (key,value) VALUES (?,?)').run(k,v);
 const titles=['把十二月的第一杯热可可留给你','为什么我们还在期待周末的那一集？','从一张车票开始的冬日小旅行','茶会手记：在联机游戏里学会说谢谢','下课以后，和旧朋友一起走过的路','爱丽丝的十二月书单','红茶、司康和一场没赶上的日落','为一个喜欢的角色写一封信','冬天的第一场雪落在便利店窗外','给明天的自己留一张纸条','今天也值得记下来','把夜晚还给自己'];
 const intro='下雪那天，大家聊起各自最喜欢的冬日饮料。我翻出收在柜子里的旧杯子，把这场茶会的开头写了下来。';
 const md='## 一杯热可可\n\n'+intro+'\n\n厨房里冒着热气，糖还沉在杯底。有个朋友说，等可可凉到刚好入口时，把最上面那层奶泡留给我。\n\n> [!TIP] 今天的茶点\n> 在热可可里加一点橙皮，再配一块烤得微焦的面包。\n\n## 杯底的小纸条\n\n如果要在杯底藏一句话，你会写下什么？';
 const cats=['晚间茶会','日常日记','ACG杂谈','游戏随笔','奇思妙想','技术折腾','ACG速报'];
 const stmt=sql.prepare('INSERT INTO posts(slug,title,description,content,cover_image,category,tags,word_count,reading_time,published_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
 for(let i=n-1;i>=0;i--){const date=new Date(Date.UTC(2026,11,24,21,35)-i*18000000).toISOString().slice(0,19).replace('T',' ');stmt.run('tea-'+i,titles[i%12]+(i>11?' · '+i:''),i===0?intro:'十二月的茶会又添了一页。这里收着温暖的日常、没说完的故事和朋友们的新发现。',md,'/assets/banner-d'+((i+1)%4+1)+'.webp',cats[i%7],JSON.stringify(['茶会','日记','冬天','十二月','旅行','收藏','夜话','生活','朋友','周末'].slice(i%6, i%6+4)),md.length,1,date,date)}
 sql.exec("INSERT INTO custom_pages(slug,title,content) VALUES('about','关于爱丽丝','这里收藏着茶会的小故事。')");
 sql.prepare("INSERT INTO comments(post_id,author_name,content,created_at) VALUES(?,?,?,'2026-12-24 15:58:00')").run(n,'小团子','希望下次茶会还会有热可可。');
}
async function runReq(req,location='a'){
 globalThis.caches.default=cachesByLocation[location];const tasks=[];const ctx={waitUntil(r){tasks.push(r)},passThroughOnException(){}};
 const r=await app.fetch(req,env,ctx);await Promise.all(tasks);return r;
}
async function request(path,method='GET',body=null,location='a'){
 const req=new Request(origin+path,{method,headers:{'Content-Type':'application/json','Authorization':'Bearer '+env.API_KEY},body:body===null?undefined:JSON.stringify(body)});
 const r=await runReq(req,location);const data=await r.text();return {status:r.status,body:data,cache:r.headers.get('cache-control'),json:r.headers.get('content-type')?.includes('json')?JSON.parse(data):null};
}
function serve(){const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,origin);
 if(url.pathname==='/narrow'||url.pathname==='/wide'){const w=url.pathname==='/narrow'?390:1440;const h=w===390?844:925;res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end('<!doctype html><html lang="zh-CN"><title>'+w+' 像素阅读检查</title><style>*{margin:0;border:0}body{background:#eee}iframe{display:block}</style><iframe title="博客" src="/" width="'+w+'" height="'+h+'"></iframe></html>');return;}
 if(url.pathname==='/stop' && req.method==='POST'){res.end('done');server.close();return}
 if(url.pathname.includes('/anime/sync')){res.writeHead(405);res.end();return}
 const bufs=[]; for await (const c of req)bufs.push(c);const r=await runReq(new Request(origin+req.url,{method:req.method,headers:req.headers,body:bufs.length?Buffer.concat(bufs):undefined}));
 const headers=Object.fromEntries(r.headers);headers['content-security-policy']="default-src 'self' data:; connect-src 'self'; media-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:";
 res.writeHead(r.status,headers);res.end(Buffer.from(await r.arrayBuffer()));}catch(e){console.error(String(e));res.writeHead(500);res.end('Local error')}});server.listen(41783,'127.0.0.1',()=>console.log('Ready '+origin+' /wide /narrow /posts/tea-0'));}
if(process.argv.includes('--serve')){setup(934);serve()}
export {sql,setup,request,env,DB,log,origin,cachesByLocation,runReq};
