'use strict';
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.vibeByok=api;
})(typeof window!=='undefined'?window:null,()=>{
  const KEY='vibe-model-config-v1';
  function validEndpoint(value){
    try{
      const url=new URL(value);
      return url.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash&&
        url.hostname!=='localhost'&&!/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)&&!url.hostname.endsWith('.local');
    }catch{return false}
  }
  function normalize(input){
    if(!input||typeof input!=='object')return null;
    const endpoint=String(input.endpoint||'').trim(),model=String(input.model||'').trim(),apiKey=String(input.apiKey||'').trim();
    const apiType=String(input.apiType||'').trim()||(/\/responses\/?$/i.test(endpoint)?'responses':'chat_completions');
    if(!endpoint||endpoint.length>500||!validEndpoint(endpoint))return null;
    if(!model||model.length>160||!apiKey||apiKey.length>5000)return null;
    if(!['chat_completions','responses'].includes(apiType))return null;
    return {endpoint,model,apiKey,apiType};
  }
  function get(){
    try{return normalize(JSON.parse(localStorage.getItem(KEY)||'null'))}catch{return null}
  }
  function save(input){
    const value=normalize(input);
    if(!value)throw Error('模型配置无效');
    localStorage.setItem(KEY,JSON.stringify(value));
    return value;
  }
  function clear(){try{localStorage.removeItem(KEY)}catch{}}
  function present(){return Boolean(get())}
  function publicView(value=get()){
    if(!value)return {configured:false,source:'browser',endpoint:'',model:'',apiType:'chat_completions',apiKeySet:false};
    return {configured:true,source:'browser',endpoint:value.endpoint,model:value.model,apiType:value.apiType,apiKeySet:true};
  }
  return {KEY,get,save,clear,present,publicView,normalize,validEndpoint};
});
