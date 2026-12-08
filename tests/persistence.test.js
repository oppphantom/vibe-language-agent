'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const store=require('../backend/store');
const session=require('../backend/agent/session');
const persistence=require('../backend/agent/persistence');

test.afterEach(()=>store.clearStoreForTests());

test('session snapshots preserve maps, sets and course materials',async()=>{
  store.setStoreForTests(store.memory);
  const created=session.begin('demo-morning');
  const node=session.node(created.id);
  const taught=session.teach({sessionId:created.id,nodeId:node.id,submissionId:'persist-1',action:'continue'});
  assert.equal(taught.node.teaching.phase,'reading');
  const saved=await persistence.saveSession(created.id,{expected:null});
  assert.equal(saved.ok,true);
  const raw=await store.memory.get('vibe:session:'+created.id);
  const record=persistence.decode(raw);
  assert.ok(record.session.run.completedNodeIds instanceof Set);
  assert.ok(record.session.game.nodesById instanceof Map);
  assert.ok(record.session.moves instanceof Map);
  assert.ok(record.session.run.room.walls instanceof Set);
  assert.equal(record.materials,null);

  const loaded=await persistence.loadSession(created.id);
  assert.ok(loaded);
  const restored=session.node(created.id);
  assert.equal(restored.teaching.phase,'reading');
  assert.equal(session.get(created.id).progress.total,created.progress.total);
});

test('dynamic course snapshots keep materials non-enumerable',async()=>{
  store.setStoreForTests(store.memory);
  await persistence.saveCourse({id:'ai-persist-test',nodes:[],dungeon:{levels:[]},materials:{songs:[],lines:[]}});
  const course=await persistence.hydrateCourse('ai-persist-test');
  assert.equal(course.id,'ai-persist-test');
  assert.equal(Object.prototype.propertyIsEnumerable.call(course,'materials'),false);
  assert.deepEqual(course.materials,{songs:[],lines:[]});
});
