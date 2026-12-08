'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const store=require('../backend/store');

test('upstash REST adapter sends authenticated pipeline commands',async()=>{
  const previous={url:process.env.KV_REST_API_URL,token:process.env.KV_REST_API_TOKEN};
  const previousFetch=global.fetch;
  const calls=[];
  process.env.KV_REST_API_URL='https://kv.example';
  process.env.KV_REST_API_TOKEN='token';
  global.fetch=async(url,options)=>{
    calls.push({url,options,body:JSON.parse(options.body)});
    return {ok:true,json:async()=>[{result:calls.length===1?'value':1}]};
  };
  try{
    store.clearStoreForTests();
    const client=store.getStore();
    assert.equal(client.kind,'upstash');
    assert.equal(await client.get('k'),'value');
    assert.equal(calls[0].url,'https://kv.example/pipeline');
    assert.equal(calls[0].options.headers.Authorization,'Bearer token');
    assert.deepEqual(calls[0].body,[['GET','k']]);
    assert.equal(await client.cas('k','old','next',{ttlSec:60}),true);
    assert.equal(calls[1].body[0][0],'EVAL');
  }finally{
    if(previous.url===undefined)delete process.env.KV_REST_API_URL;else process.env.KV_REST_API_URL=previous.url;
    if(previous.token===undefined)delete process.env.KV_REST_API_TOKEN;else process.env.KV_REST_API_TOKEN=previous.token;
    global.fetch=previousFetch;store.clearStoreForTests();
  }
});
