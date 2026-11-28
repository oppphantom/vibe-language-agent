'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {parseSyncedLrc}=require('../backend/media/lyrics');
const {validateLine,validateSong}=require('../shared/contract');
const sourceDir=process.argv[2];
if(!sourceDir)throw Error('用法：node scripts/import-builtin-songs.js <音频目录>');
const root=path.join(__dirname,'../content/builtin');
const entries=[
 {id:'cruel-summer',file:'Cruel+Summer-Taylor+Swift.mp3',title:'Cruel Summer',artist:'Taylor Swift',language:'en',durationMs:178469,lrclibId:8341132},
 {id:'rolling-in-the-deep',file:'Adele+-+Rolling+in+the+Deep.mp3',title:'Rolling in the Deep',artist:'Adele',language:'en',durationMs:229329,lrclibId:7137377},
 {id:'memories',file:'Memories-RIIZE.mp3',title:'Memories',artist:'RIIZE',language:'ko',durationMs:178051,lrclibId:5189450},
 {id:'odyssey',file:'RIIZE - Odyssey.mp3',title:'Odyssey',artist:'RIIZE',language:'ko',durationMs:152294,lrclibId:21574225},
 {id:'gunjo',file:'YOASOBI-群青.mp3',title:'群青',artist:'YOASOBI',language:'ja',durationMs:248477,lrclibId:5557410}
];
const clean=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const isCredit=text=>/^(?:作词|作曲|编曲|制作|词|曲|lyrics|written|produced|composed|arranged)\s*[:：]/i.test(text);
(async()=>{
 fs.mkdirSync(path.join(root,'audio'),{recursive:true});fs.mkdirSync(path.join(root,'lyrics'),{recursive:true});
 const manifest=[];
 for(const entry of entries){
  const input=path.join(sourceDir,entry.file);if(!fs.statSync(input).isFile())throw Error('音频不存在：'+input);
  const response=await fetch('https://lrclib.net/api/get/'+entry.lrclibId,{signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error(entry.title+' 的歌词获取失败：HTTP '+response.status);
  const item=await response.json();
  if(clean(item.trackName)!==clean(entry.title)||!clean(item.artistName).includes(clean(entry.artist))||
    Math.abs(item.duration*1000-entry.durationMs)>2500||!item.syncedLyrics)throw Error(entry.title+' 的歌词版本未通过校验');
  const songId='builtin-'+entry.id,raw=parseSyncedLrc(item.syncedLyrics,songId,entry.lrclibId);
  const kept=raw.filter(line=>!isCredit(line.text)&&line.text.length<=500&&line.startMs<entry.durationMs);
  const lines=kept.map((line,i)=>validateLine({...line,id:songId+'-'+(i+1),endMs:Math.min(entry.durationMs,
    kept[i+1]?.startMs>line.startMs?kept[i+1].startMs:Math.min(entry.durationMs,line.startMs+4000))}));
  if(lines.length<25||lines.some(line=>line.endMs<=line.startMs))throw Error(entry.title+' 的逐句时间轴无效');
  const song=validateSong({id:songId,title:entry.title,artist:entry.artist,language:entry.language,
    version:item.albumName||'所提供录音',durationMs:entry.durationMs,
    source:{kind:'builtin_audio',label:'用户提供的录音',lyricSource:'LRCLIB',lyricId:entry.lrclibId},
    audio:{available:true,url:'/api/builtin/audio/'+entry.id}});
  fs.copyFileSync(input,path.join(root,'audio',entry.id+'.mp3'));
  fs.writeFileSync(path.join(root,'lyrics',entry.id+'.json'),JSON.stringify(lines));
  manifest.push({...song,slug:entry.id,lyricCount:lines.length,lyricStatus:'unverified'});
  console.log(entry.title+': '+lines.length+' 行，音频 '+entry.durationMs+' ms，LRCLIB '+entry.lrclibId);
 }
 fs.writeFileSync(path.join(root,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
})().catch(error=>{console.error(error.message);process.exitCode=1});
