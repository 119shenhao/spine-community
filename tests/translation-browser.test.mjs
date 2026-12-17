import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {translationView,unpackTranslation} from '../public/translation-ui.js';

test('cached encrypted projection is decrypted only with matching AES-GCM key',async()=>{
 const crypto=globalThis.crypto||webcrypto;
 const key=crypto.getRandomValues(new Uint8Array(32));
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const payload={title:'新开始',body:'今天我迈出了第一步。'};
 const aes=await crypto.subtle.importKey('raw',key,'AES-GCM',false,['encrypt']);
 const ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},aes,
   new TextEncoder().encode(JSON.stringify(payload))));
 const combined=new Uint8Array(iv.length+ciphertext.length);combined.set(iv);combined.set(ciphertext,iv.length);
 const base64url=v=>Buffer.from(v).toString('base64url');
 const result=await unpackTranslation({translated:true,key:base64url(key)},{ciphertext:base64url(combined)});
 assert.deepEqual(result,payload);
 await assert.rejects(unpackTranslation({translated:true,key:base64url(crypto.getRandomValues(new Uint8Array(32)))},
   {ciphertext:base64url(combined)}));
});

test('viewer loads translated visible topics, toggles original, skips source language',async()=>{
 let observer,requests=0,renders=[];
 const oldIO=globalThis.IntersectionObserver,oldWidth=globalThis.innerWidth,oldHeight=globalThis.innerHeight;
 globalThis.innerWidth=1600;globalThis.innerHeight=1000;
 globalThis.IntersectionObserver=class {
  constructor(cb){this.cb=cb;observer=this;}
  observe(target){this.cb([{target,isIntersecting:true}]);}
  disconnect(){}
 };
 try{
  const view=translationView('zh-CN',{
   configured:true,hasCache:false,direct:false,
   request:async({locale,items,generate})=>{
    requests++;assert.equal(locale,'zh-CN');assert.equal(generate,true);
    return {items:items.map(x=>({translated:true,title:'翻译后的标题',body:'翻译后的正文',provider:'azure'}))};
   },
   render:(node,state)=>renders.push({original:state.original,body:state.result.body}),
   onStale:()=>{throw Error('unexpected stale state')}
  });
  const source={id:'cn',body:'中文原文',source_lang:'zh-CN',source_lang_mode:'manual',content_version:1,status:'published'};
  assert.equal(view.item('topic',source,'full'),null,'same language must not request translation');
  const english={id:'en',body:'The original English text',source_lang:'en',source_lang_mode:'manual',content_version:1,status:'published'};
  const state=view.item('topic',english,'full');
  assert.ok(state);
  const parent={getBoundingClientRect:()=>({top:10,bottom:100,left:0,right:500})};
  const node={dataset:{translation:state.key},parentElement:parent,isConnected:true};
  view.observe([node]);
  for(let i=0;i<40&&renders.length<1;i++)await new Promise(r=>setTimeout(r,20));
  assert.equal(requests,1);
  assert.equal(renders[0].original,false);
  assert.equal(renders[0].body,'翻译后的正文');
  view.toggle(node);
  assert.equal(renders.at(-1).original,true);
  view.toggle(node);
  assert.equal(renders.at(-1).original,false);
  view.close();
  console.log('PASS: visible translation overlay and original/translation toggle.');
 }finally{
  globalThis.IntersectionObserver=oldIO;globalThis.innerWidth=oldWidth;globalThis.innerHeight=oldHeight;
 }
});

test('legacy WebView without AbortSignal.timeout loads all locale cache checks without blocking originals',async()=>{
 const original=AbortSignal.timeout;
 AbortSignal.timeout=undefined;
 try{
  const {timeoutSignal}=await import('../public/timeout-signal.js');
  const signal=timeoutSignal(5);
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(signal.aborted,true);
  for(const locale of ['en','zh-CN','zh-TW','ja','de','fr','es','pt-BR']){
   for(const direct of [false,true]){
    let calls=0,release;
    const blocked=new Promise(resolve=>{release=resolve;});
    const view=translationView(locale,{configured:true,hasCache:true,direct,
     request:async(payload,signal)=>{calls++;assert.equal(payload.generate,false);assert.ok(signal);await blocked;throw Error('offline');},render:()=>{}});
    const row={id:'english',title:'Original',body:'Original body',source_lang:'en',source_lang_mode:'manual',content_version:1,status:'published'};
    const checking=view.prime([['topic',row,'summary']]);
    assert.equal(calls,locale==='en'?0:1);
    assert.equal(row.body,'Original body');
    release();await checking;view.close();
   }
  }
 }finally{AbortSignal.timeout=original;}
});

test('public feed still returns originals when locale CDN is unavailable on legacy WebView',async()=>{
 const original=AbortSignal.timeout;
 AbortSignal.timeout=undefined;
 try{
  const {publicContentReader}=await import('../public/public-content.js');
  const row={id:'test',title:'Original',body:'Original text',content_version:1};
  const key='feeds/latest/page-1.json';
  const health={environment:'production',publicContent:{baseUrl:'https://spine-data.nbn369.com',separateTranslations:true,fallback:true}};
  const paths=[];
  const reader=publicContentReader(health,null,async()=>{throw Error('unexpected Worker fallback');},async(url,opts)=>{
   paths.push(url);assert.ok(opts.signal);
   if(url.includes('/i18n/'))throw Error('translation CDN unavailable');
   return {ok:true,json:async()=>({schemaVersion:1,contentVersion:1,data:{translationLayout:'separate-v1',translationLocales:['zh-CN'],topics:[row]}})};
  },'zh-CN');
  const data=await reader.feed(new URLSearchParams('sort=latest'));
  assert.equal(data.topics[0].body,'Original text');
  assert.equal(data.projectionKey,key);
  assert.equal(paths.length,2);
 }finally{AbortSignal.timeout=original;}
});

test('page rendering never awaits optional translation cache checks',async()=>{
 const {readFile}=await import('node:fs/promises');
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 assert.doesNotMatch(app,/await translations\.prime\(/);
 assert.equal((app.match(/void translations\.prime\(/g)||[]).length,6);
});

test('actual app translation binding renders every cached card and automatically translates uncached cards',async()=>{
 const {readFile}=await import('node:fs/promises');
 const {runInNewContext}=await import('node:vm');
 const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const start=app.indexOf('function translateVisible(n){');
 const end=app.indexOf('\n}',start)+2;
 assert.ok(start>=0&&end>start,'app translation binding must exist');
 const binding=app.slice(start,end);
 const oldIO=globalThis.IntersectionObserver,oldWidth=globalThis.innerWidth,oldHeight=globalThis.innerHeight;
 globalThis.innerWidth=1000;globalThis.innerHeight=1000;
 globalThis.IntersectionObserver=class{
  constructor(cb){this.cb=cb;}
  observe(target){this.cb([{target,isIntersecting:true}]);}
  disconnect(){}
 };
 let view;
 try{
  let generated=0;const displayed=new Map();
  view=translationView('zh-CN',{configured:true,hasCache:true,direct:true,
   request:async({items,generate})=>{
    if(generate)generated+=items.length;
    return {items:items.map(()=>generate?{translated:true,title:'自动翻译标题',body:'自动翻译正文',provider:'azure'}:{translated:false,reason:'translation_cache_miss'})};
   },render:(node,state)=>displayed.set(node.dataset.translation,state.result.body)});
  const rows=[0,1,2,3].map(i=>({id:'post-'+i,body:'English original',source_lang:'en',source_lang_mode:'manual',content_version:1,status:'published',
   ...(i<2?{translations:{'zh-CN':{title:'缓存标题',body:'缓存正文',provider:'azure',sourceVersion:1,summaryRevision:2}}}:{})}));
  view.markPage({projectionKey:'feeds/latest/page-1.json',topics:rows});
  const checking=view.prime(rows.map(row=>['topic',row,'summary']));
  const nodes=rows.map(row=>({dataset:{translation:view.item('topic',row,'summary').key},isConnected:true,parentElement:{getBoundingClientRect:()=>({top:10,bottom:100,left:0,right:300})}}));
  let queried=0;
  runInNewContext(binding+'\ntranslateVisible(7);',{sequence:7,translations:view,document:{querySelectorAll(selector){assert.equal(selector,'[data-translation]');queried++;return nodes;}}});
  assert.equal(queried,1,'must select all translation nodes, not one node');
  await checking;
  assert.equal(displayed.get(nodes[0].dataset.translation),'缓存正文');
  assert.equal(displayed.get(nodes[1].dataset.translation),'缓存正文');
  for(let i=0;i<60&&displayed.size<4;i++)await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(displayed.get(nodes[2].dataset.translation),'自动翻译正文');
  assert.equal(displayed.get(nodes[3].dataset.translation),'自动翻译正文');
  assert.equal(generated,2,'only uncached visible cards need translation');
 }finally{view?.close();globalThis.IntersectionObserver=oldIO;globalThis.innerWidth=oldWidth;globalThis.innerHeight=oldHeight;}
});
