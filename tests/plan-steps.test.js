'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const store=require('../backend/store');
const planner=require('../backend/agent/planner');
const planJobs=require('../backend/agent/plan-jobs-public');

const song={id:'builtin-memories',title:'Memories',artist:'RIIZE',language:'ko',version:'v1',durationMs:178051,source:{kind:'builtin_audio',label:'test'}};
const lines=[1,2,3,4].map(index=>({id:'builtin-memories-'+index,songId:song.id,text:`다시 만나 ${index}`,startMs:index*5000,endMs:index*5000+4000,source:{kind:'lrclib',id:index},reviewStatus:'unverified'}));
const fakeCourse={id:'ai-plan-step-test',mode:'ai_generated',title:'测试课程',language:'ko',targetExpression:'다시',songIds:[song.id],provenance:'AI 生成，未人工核对',nodes:[],dungeon:{levels:[]}};
const originalCourse=planner.generateCourse,originalDungeon=planner.designDungeon;

test.afterEach(()=>{
  planner.generateCourse=originalCourse;planner.designDungeon=originalDungeon;
  store.clearStoreForTests();
});

test('public plan jobs advance through course and dungeon without storing the model key',async()=>{
  store.setStoreForTests(store.memory);
  let courseConfig=null,dungeonConfig=null;
  planner.generateCourse=async(_prepared,{config})=>{courseConfig=config;return {...fakeCourse}};
  planner.designDungeon=async(course,prepared,{config})=>{
    dungeonConfig=config;
    return {courseId:course.id,title:course.title,targetExpression:course.targetExpression,language:course.language,
      languageLabel:'韩语',nodeCount:0,levelCount:1,mode:'ai_generated',provenance:course.provenance};
  };
  const created=await planJobs.create({song,lines,language:'ko',profile:{level:'beginner',goal:'meaning',minutes:10}});
  assert.equal(created.phase,'generating_teaching');
  const key='vibe:job:'+created.id;
  assert.doesNotMatch(await store.memory.get(key),/modelConfig|apiKey|secret/i);
  const job=await planJobs.course(created.id,{endpoint:'https://model.example/chat',model:'m',apiKey:'key',apiType:'chat_completions'});
  assert.equal(job.phase,'designing_dungeon');
  assert.equal(courseConfig.apiKey,'key');
  const done=await planJobs.dungeon(created.id,{endpoint:'https://model.example/chat',model:'m',apiKey:'key',apiType:'chat_completions'});
  assert.equal(done.status,'completed');
  assert.equal(dungeonConfig.apiKey,'key');
  assert.equal(done.result.courseId,'ai-plan-step-test');
});
