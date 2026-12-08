'use strict';

const {randomUUID}=require('node:crypto');
const {getStore}=require('../store');
const planner=require('./planner');
const modelConfig=require('./model-config');
const {saveCourse,hydrateCourse}=require('./persistence');
const {fail}=require('./errors');

const TTL=2*60*60;
const prefix=()=>process.env.VIBE_KV_PREFIX||'vibe:';
const key=id=>prefix()+'job:'+id;

function now(){return new Date().toISOString()}
function view(job){
  if(!job)return null;
  return {
    id:job.id,status:job.status,phase:job.phase,createdAt:job.createdAt,updatedAt:job.updatedAt,
    ...(job.courseId?{courseId:job.courseId}:{}),
    ...(job.result?{result:job.result}:{}),
    ...(job.error?{error:job.error}:{})
  };
}
async function save(job){
  job.updatedAt=now();
  await getStore().set(key(job.id),JSON.stringify(job),{ttlSec:TTL});
  return view(job);
}
async function load(id){
  if(typeof id!=='string'||!id.trim()||id.length>100)return null;
  const raw=await getStore().get(key(id));
  return raw?JSON.parse(raw):null;
}
function sanitize(error){
  return {code:error?.code||'REQUEST_FAILED',message:String(error?.message||'课程生成失败').slice(0,250)};
}
async function create(input){
  const prepared=planner.prepare(input);
  const job={
    id:randomUUID(),status:'running',phase:'generating_teaching',createdAt:now(),updatedAt:now(),
    prepared,courseId:null,result:null,error:null
  };
  await save(job);
  return view(job);
}
async function course(id,config){
  const job=await load(id);
  if(!job)return null;
  if(['completed','failed'].includes(job.status))return view(job);
  if(job.courseId)return view(job);
  try{
    const candidate=await planner.generateCourse(job.prepared,{config,maxAttempts:2});
    candidate.materials={songs:[job.prepared.song],lines:job.prepared.lines};
    await saveCourse(candidate);
    job.courseId=candidate.id;job.phase='designing_dungeon';job.updatedAt=now();
    return await save(job);
  }catch(error){
    job.status='failed';job.phase='failed';job.error=sanitize(error);job.updatedAt=now();
    await save(job);
    return view(job);
  }
}
async function dungeon(id,config){
  const job=await load(id);
  if(!job)return null;
  if(job.status==='completed'||job.status==='failed')return view(job);
  if(!job.courseId)fail('课程尚未生成','STALE_NODE');
  const stored=await hydrateCourse(job.courseId);
  if(!stored)fail('课程已过期，请重新生成','NOT_FOUND');
  try{
    const result=await planner.designDungeon(stored,job.prepared,{config});
    await saveCourse(stored);
    job.status='completed';job.phase='completed';job.result=result;job.updatedAt=now();
    await save(job);
    return view(job);
  }catch(error){
    job.status='failed';job.phase='failed';job.error=sanitize(error);job.updatedAt=now();
    await save(job);
    return view(job);
  }
}
async function get(id){return view(await load(id))}

module.exports={create,course,dungeon,get};
