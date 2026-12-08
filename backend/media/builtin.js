'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {validateSong,validateLine}=require('../../shared/contract');
const root=path.join(__dirname,'../../content/builtin');
const catalog=require('../../content/builtin/manifest.json').map(song=>validateSong(song));
const byId=new Map(catalog.map(song=>[song.id,song]));
// 静态 require 让 Vercel 的打包器能追踪歌词文件；不要改回 path.join 动态 require
const lyricFiles={
  'cruel-summer':require('../../content/builtin/lyrics/cruel-summer.json'),
  'rolling-in-the-deep':require('../../content/builtin/lyrics/rolling-in-the-deep.json'),
  'memories':require('../../content/builtin/lyrics/memories.json'),
  'odyssey':require('../../content/builtin/lyrics/odyssey.json'),
  'gunjo':require('../../content/builtin/lyrics/gunjo.json')
};
function songs(language){return catalog.filter(song=>!language||song.language===language)}
function lyrics(id){
 const song=byId.get(id);if(!song)return null;
 const slug=id.slice('builtin-'.length),source=lyricFiles[slug];
 if(!source)return null;
 const lines=source.map(validateLine);
 return {status:'unverified',source:'LRCLIB 同步歌词 · 未经逐句人工复核',song,lines};
}
function audio(req,res,id){
 const song=byId.get(id);if(!song)return false;
 const file=path.join(root,'audio',id.slice('builtin-'.length)+'.mp3');
 const size=fs.statSync(file).size,range=req.headers.range;
 let start=0,end=size-1,status=200;
 if(range){
  const match=/^bytes=(\d*)-(\d*)$/.exec(range);
  if(!match||(!match[1]&&!match[2])){res.writeHead(416,{'Content-Range':`bytes */${size}`});res.end();return true}
  if(!match[1]){const suffix=Number(match[2]);start=Math.max(0,size-suffix)}
  else{start=Number(match[1]);end=match[2]?Math.min(size-1,Number(match[2])):size-1}
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||end<start){res.writeHead(416,{'Content-Range':`bytes */${size}`});res.end();return true}
  status=206;
 }
 const headers={'Content-Type':'audio/mpeg','Content-Length':end-start+1,'Accept-Ranges':'bytes',
  'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
 if(status===206)headers['Content-Range']=`bytes ${start}-${end}/${size}`;
 res.writeHead(status,headers);
 if(req.method==='HEAD'){res.end();return true}
 fs.createReadStream(file,{start,end}).pipe(res);return true;
}
module.exports={songs,lyrics,audio};
