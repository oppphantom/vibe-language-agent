'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');

function memoryStorage(){
  const values=new Map();
  return {
    getItem:key=>values.has(key)?values.get(key):null,
    setItem:(key,value)=>values.set(key,String(value)),
    removeItem:key=>values.delete(key),
    clear:()=>values.clear()
  };
}

test('browser BYOK validates endpoints and never exposes the key in a public view',()=>{
  const previous=global.localStorage;
  global.localStorage=memoryStorage();
  try{
    const byok=require('../frontend/byok');
    assert.equal(byok.normalize({endpoint:'http://model.example/chat',model:'m',apiKey:'k',apiType:'chat_completions'}),null);
    assert.equal(byok.normalize({endpoint:'https://localhost/chat',model:'m',apiKey:'k',apiType:'chat_completions'}),null);
    const config={endpoint:'https://model.example/chat',model:'deepseek-flash',apiKey:'secret-key',apiType:'chat_completions'};
    assert.ok(byok.normalize(config));
    byok.save(config);
    assert.deepEqual(byok.get(),config);
    const view=byok.publicView(byok.get());
    assert.equal(view.configured,true);
    assert.equal(JSON.stringify(view).includes('secret-key'),false);
    byok.clear();
    assert.equal(byok.present(),false);
  }finally{
    if(previous===undefined)delete global.localStorage;else global.localStorage=previous;
  }
});
