'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('../backend/server');
const store=require('../backend/store');

test.afterEach(()=>store.clearStoreForTests());

async function boot(){
  store.setStoreForTests(store.memory);
  const server=createServer({publicMode:true});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return {server,base:`http://127.0.0.1:${server.address().port}`};
}
async function call(base,path,options={}){
  const response=await fetch(base+path,options);
  return {status:response.status,headers:response.headers,data:await response.json()};
}

test('public mode exposes builtin-only health and blocks local-only routes',async()=>{
  const {server,base}=await boot();
  try{
    const health=await call(base,'/api/health');
    assert.equal(health.data.publicMode,true);
    assert.equal(health.data.features.localMusic,false);
    const foreign=await call(base,'/api/health',{headers:{Origin:'https://evil.example'}});
    assert.equal(foreign.status,403);
    const songs=await call(base,'/api/builtin/songs?language=ko');
    assert.equal(songs.data.songs.length,2);
    const lyrics=await call(base,'/api/builtin/lyrics?id=builtin-memories');
    assert.equal(lyrics.status,200);
    assert.ok(lyrics.data.lines.length>=20);
    const uiText=await call(base,'/api/ui-text',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    assert.equal(uiText.status,404);
    const netease=await call(base,'/api/netease/search?q=x');
    assert.equal(netease.status,404);
    const audio=await fetch(base+'/api/builtin/audio/memories',{redirect:'manual'});
    assert.equal(audio.status,302);
    assert.equal(audio.headers.get('location'),'/audio/memories.mp3');
  }finally{await new Promise(resolve=>server.close(resolve))}
});

test('public sessions survive a KV round trip and teaching continues',async()=>{
  const {server,base}=await boot();
  try{
    const created=await call(base,'/api/sessions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({songId:'demo-morning'})});
    assert.equal(created.status,201);
    const id=created.data.id;
    const first=await call(base,`/api/sessions/${id}/node`);
    assert.equal(first.data.teaching.phase,'brief');
    const taught=await call(base,'/api/teach',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sessionId:id,nodeId:first.data.id,submissionId:'public-teach-1',action:'continue'})});
    assert.equal(taught.status,200);
    assert.equal(taught.data.node.teaching.phase,'reading');
    const restored=await call(base,`/api/sessions/${id}/node`);
    assert.equal(restored.data.teaching.phase,'reading');
  }finally{await new Promise(resolve=>server.close(resolve))}
});

test('public plan jobs are created without storing a model key',async()=>{
  const {server,base}=await boot();
  try{
    const songs=(await call(base,'/api/builtin/songs?language=ko')).data.songs;
    const song=songs[0];
    const lyrics=(await call(base,`/api/builtin/lyrics?id=${encodeURIComponent(song.id)}`)).data;
    const created=await call(base,'/api/agent/plan-jobs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
      song,lines:lyrics.lines,language:song.language,profile:{level:'beginner',goal:'meaning',minutes:10}
    })});
    assert.equal(created.status,202);
    assert.ok(created.data.id);
    const raw=await store.memory.get('vibe:job:'+created.data.id);
    assert.doesNotMatch(raw,/apiKey|secret|authorization/i);
    const missing=await call(base,`/api/agent/plan-jobs/${created.data.id}/course`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    assert.equal(missing.status,400);
    assert.equal(missing.data.error.code,'MODEL_CONFIG');
  }finally{await new Promise(resolve=>server.close(resolve))}
});
