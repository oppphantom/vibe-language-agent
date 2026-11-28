'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('../backend/server');
test('all built-in recordings have timed lyrics and seekable audio',async()=>{
 const server=createServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 try{
  const all=(await (await fetch(base+'/api/builtin/songs')).json()).songs;
  assert.equal(all.length,5);
  assert.deepEqual(all.map(song=>song.language).sort(),['en','en','ja','ko','ko']);
  for(const song of all){
   const result=await (await fetch(base+'/api/builtin/lyrics?id='+song.id)).json();
   assert.equal(result.song.id,song.id);assert.ok(result.lines.length>=25);
   assert.ok(result.lines.every(line=>line.songId===song.id&&line.reviewStatus==='unverified'&&
     Number.isInteger(line.startMs)&&line.endMs>line.startMs&&line.endMs<=song.durationMs));
   const response=await fetch(base+song.audio.url,{headers:{Range:'bytes=0-1023'}});
   assert.equal(response.status,206);assert.equal(response.headers.get('content-type'),'audio/mpeg');
   assert.equal((await response.arrayBuffer()).byteLength,1024);
  }
  assert.equal((await fetch(base+'/api/builtin/songs?language=en').then(r=>r.json())).songs.length,2);
  assert.equal((await fetch(base+'/api/builtin/audio/not-a-song')).status,404);
 }finally{await new Promise(resolve=>server.close(resolve))}
});
