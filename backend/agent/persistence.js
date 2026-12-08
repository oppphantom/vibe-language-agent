'use strict';

const v8=require('node:v8');
const session=require('./session');
const curriculum=require('./curriculum');
const {getStore}=require('../store');

const SESSION_TTL=24*60*60;
const COURSE_TTL=24*60*60;
const prefix=()=>process.env.VIBE_KV_PREFIX||'vibe:';

function encode(value){return v8.serialize(value).toString('base64')}
function decode(value){return v8.deserialize(Buffer.from(value,'base64'))}
function sessionKey(id){return prefix()+'session:'+id}
function courseKey(id){return prefix()+'course:'+id}

function sessionRecord(rawSession){
  const copy={...rawSession};
  delete copy.restartPromise;
  return {session:copy,materials:rawSession.course?.materials||null};
}

function attachMaterials(rawSession,record){
  if(!record?.materials||!rawSession?.course)return;
  Object.defineProperty(rawSession.course,'materials',{
    value:record.materials,
    enumerable:false,
    configurable:true
  });
}

async function loadSession(id){
  const raw=await getStore().get(sessionKey(id));
  if(!raw)return null;
  const record=decode(raw);
  attachMaterials(record.session,record);
  session.restore(id,record.session);
  return {raw,session:record.session};
}

async function saveSession(id,{expected=null}={}){
  const rawSession=session.raw(id);
  if(!rawSession)throw Object.assign(Error('会话快照不存在'),{code:'NOT_FOUND'});
  const next=encode(sessionRecord(rawSession));
  const store=getStore();
  const ok=expected===null
    ? await store.create(sessionKey(id),next,{ttlSec:SESSION_TTL})
    : await store.cas(sessionKey(id),expected,next,{ttlSec:SESSION_TTL});
  return {ok,raw:ok?next:null};
}

async function hydrateCourse(id){
  const raw=await getStore().get(courseKey(id));
  if(!raw)return null;
  const course=curriculum.importCourse(decode(raw));
  return course;
}

async function saveCourse(course){
  const record={course:{...course},materials:course.materials||null,expiresAt:Date.now()+COURSE_TTL*1000};
  await getStore().set(courseKey(course.id),encode(record),{ttlSec:COURSE_TTL});
  return course;
}

module.exports={loadSession,saveSession,hydrateCourse,saveCourse,encode,decode};
