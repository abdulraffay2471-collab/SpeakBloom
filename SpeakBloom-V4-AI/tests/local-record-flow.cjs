const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert'),{webcrypto}=require('node:crypto');
const review=require('../dist/review.js');
const result=review.analyze("Um, during my project I built a prototype because I wanted to solve a problem. As a result, I learned how to test it. I I improved the design.",30,{quietGaps:2,quietSeconds:1.5},{mode:'interview',index:1,source:'browser',prompt:'Describe a project'});
assert.equal(result.metrics.fillers,1);assert.equal(result.metrics.quietGaps,2);assert(result.metrics.pace>0);assert(result.structure.some(s=>s.found));assert(result.followup);assert(result.condensed);
assert.equal(review.analyze('Typed example',20,null,{source:'typed'}).metrics.pace,null);
let local=new Map(),session=new Map(),nodes=new Map();function st(map){return{getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}}
function node(id){if(!nodes.has(id))nodes.set(id,{id,innerHTML:'',textContent:'',value:'',style:{},dataset:{},hidden:false,disabled:false,checked:false,classList:{add(){},remove(){},toggle(){}},addEventListener(){},setAttribute(){},removeAttribute(){},load(){},play:async()=>{},click(){}});return nodes.get(id)}
const window={crypto:webcrypto,addEventListener(){},scrollTo(){},isSecureContext:true};window.self=window;window.top=window;
let track={stop(){this.stopped=true},addEventListener(){},getSettings(){return{deviceId:'test-camera'}}};let stream={getTracks(){return[track]},getVideoTracks(){return[track]}};
class FakeMediaRecorder{constructor(stream,opts){this.state='inactive';this.mimeType=opts?.mimeType||'video/webm'}static isTypeSupported(){return true}start(){this.state='recording'}stop(){this.state='inactive';this.ondataavailable?.({data:new Blob(['sample media'],{type:this.mimeType})});this.onstop?.()}}
let speech=null;
class FakeSpeechRecognition{constructor(){speech=this}start(){}stop(){this.onend?.()}abort(){this.onend?.()}}
window.SpeechRecognition=FakeSpeechRecognition;
const ctx={console,window,crypto:webcrypto,TextEncoder,Uint8Array,document:{getElementById:node,querySelectorAll(){return[]},querySelector(){return node('brand')},addEventListener(){}},location:{hash:'#dashboard',href:'http://localhost:8000/#dashboard',hostname:'localhost',pathname:'/',search:''},history:{replaceState(){}},localStorage:st(local),sessionStorage:st(session),setTimeout,clearTimeout,setInterval,clearInterval,Date,Blob,URL,MediaRecorder:FakeMediaRecorder,fetch:async()=>({ok:true,json:async()=>({speech:{available:false},language:{available:false}})}),navigator:{mediaDevices:{getUserMedia:async()=>stream,enumerateDevices:async()=>[{kind:'videoinput',deviceId:'test-camera',label:'Test Webcam'}]}},confirm(){return true}};
vm.createContext(ctx);for(const f of ['auth.js','local-ai.js','review.js','recorder.js','app.js'])vm.runInContext(fs.readFileSync('dist/'+f,'utf8'),ctx);
(async()=>{
 let calls=[];
 ctx.fetch=async (url,options={})=>{
   calls.push(url);
   if(url==='/api/local-ai/status')return {ok:true,json:async()=>({speech:{available:true,model:'base',offline:true},language:{available:true,model:'llama3.2:3b'}})};
   if(url.startsWith('/api/transcribe?')){assert(options.body instanceof Blob);return {ok:true,json:async()=>({text:'During my project I built a prototype because I wanted to learn. I improved it through testing.'})}}
   if(url==='/api/ai'){assert(JSON.parse(options.body).prompt.includes('prototype'));return {ok:true,json:async()=>({text:'Specific model feedback: describe precisely what improved.'})}}
   throw Error('Unexpected URL: '+url)
 };
 await vm.runInContext("LocalAI.status(true)",ctx);
 vm.runInContext("currentProfile=ProfileStore.signin({id:'guest',name:''});data=loadData();state.page='practice';render()",ctx);
 node('recordVideo').checked=false;node('recordTranscribe').checked=false;node('recordLanguage').value='en-US';node('answer').value='';
 await node('startRecord').onclick();await node('stopRecord').onclick();
 await new Promise(r=>setTimeout(r,100));
 assert(calls.some(x=>x.startsWith('/api/transcribe?')),'local transcript endpoint was used');
 assert(calls.includes('/api/ai'),'automatic language-model feedback was requested');
 assert(node('answer').value.includes('prototype'));
 assert(node('reviewPanel').innerHTML.includes('Local AI transcript'));
 assert(node('extraFeedback').textContent.includes('Specific model feedback'));
 assert(vm.runInContext('data.history.length===1',ctx));
 console.log('PASS: record without browser dictation -> local speech endpoint -> automatic Ollama feedback -> saved report');
})().catch(e=>{console.error(e);process.exitCode=1});
