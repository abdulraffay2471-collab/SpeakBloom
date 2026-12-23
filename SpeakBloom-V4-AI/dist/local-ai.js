'use strict';
const LocalAI = (() => {
  let last={speech:{available:false},language:{available:false,message:'Run the Private AI launcher on localhost.'}};
  let updated=0, pending=null;
  function localhost(){return ['localhost','127.0.0.1'].includes(location.hostname)}
  async function status(force=false){
    if(!localhost())return last;
    if(!force&&Date.now()-updated<5000)return last;
    if(pending)return pending;
    pending=(async()=>{try{
      let r=await fetch('/api/local-ai/status',{cache:'no-store'});
      if(!r.ok)throw Error('Local AI backend not responding.');
      let data=await r.json();if(!data.speech||!data.language)throw Error('Unexpected local AI status response.');
      last=data;
    }catch{last={speech:{available:false},language:{available:false,message:'Local AI backend unavailable. Use RUN_PRIVATE_AI.bat.'}}}
    updated=Date.now();return last})().finally(()=>{pending=null});return pending;
  }
  async function ask(prompt){
    let engine=await status();
    if(!engine.language?.available)throw Error('The local language model is not ready.');
    let r=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:String(prompt||'').slice(0,8000)})});
    let data=await r.json();
    if(!r.ok||!data.text)throw Error(data.error||'The local model returned no feedback.');
    return String(data.text)
  }
  return {status,ask,readyLanguage:()=>last.language?.available===true};
})();
