'use strict';
const fs=require('node:fs');
const path=require('node:path');

const root=path.join(__dirname,'..');
const out=path.join(root,'public');
const frontend=path.join(root,'frontend');
const audio=path.join(root,'content','builtin','audio');

function copy(source,target){
  if(!fs.existsSync(source))throw Error('缺少部署文件：'+path.relative(root,source));
  fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.copyFileSync(source,target);
}

fs.rmSync(out,{recursive:true,force:true});
fs.mkdirSync(out,{recursive:true});
for(const name of fs.readdirSync(frontend)){
  const source=path.join(frontend,name);
  if(fs.statSync(source).isFile())copy(source,path.join(out,name));
}
copy(path.join(root,'shared','plan-phases.js'),path.join(out,'plan-phases.js'));
if(!fs.existsSync(audio))throw Error('缺少内置音频目录');
for(const name of fs.readdirSync(audio)){
  if(name.endsWith('.mp3'))copy(path.join(audio,name),path.join(out,'audio',name));
}
const required=['index.html','app.js','music.js','byok.js','plan-phases.js'];
for(const name of required)if(!fs.existsSync(path.join(out,name)))throw Error('部署产物缺少 '+name);
console.log('Vercel public build prepared:',out);
