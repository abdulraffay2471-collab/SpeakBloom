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
 assert(node('authScreen').innerHTML.includes('Welcome back'));
 const profile=await vm.runInContext("ProfileStore.register('reviewuser','Review User','test-phrase-123')",ctx);assert.equal(profile.id,'reviewuser');await assert.rejects(vm.runInContext("ProfileStore.login('reviewuser','wrong')",ctx));await vm.runInContext("ProfileStore.login('reviewuser','test-phrase-123')",ctx);
 vm.runInContext("currentProfile=ProfileStore.signin({id:'reviewuser',name:'Review User'});data=loadData();state.page='practice';render()",ctx);
 for(const page of ['dashboard','practice','interview','script','coach','roadmap','progress','settings'])assert(vm.runInContext("renderers['"+page+"']().includes('<h1>')",ctx),page);
 node('recordVideo').checked=true;node('recordTranscribe').checked=true;node('recordLanguage').value='en-US';node('answer').value='';
 await node('startRecord').onclick();
 assert(vm.runInContext('StudioRecording.isLive()',ctx));
 speech.onresult({results:[Object.assign([{transcript:'Um, I built a prototype because I wanted to learn. As a result I improved it.'}],{isFinal:true})]});
 assert(node('answer').value.includes('prototype'));
 await node('stopRecord').onclick();
 assert(!vm.runInContext('StudioRecording.isLive()',ctx));
 assert(node('reviewPanel').innerHTML.includes('Communication report'));
 assert(node('reviewPanel').innerHTML.includes('Where to improve'));
 assert(node('playbackPanel').hidden===false);
 assert(vm.runInContext('data.history.length===1',ctx));
 node('answer').value+=' I learned how to test it.';node('retryReport').onclick();
 assert(vm.runInContext('data.history.length===1',ctx));
 assert(vm.runInContext('data.history[0].metrics.words>10',ctx));
 assert(track.stopped);
 assert(local.has('speakbloom-v2-progress:reviewuser'));
 vm.runInContext("record('Speaking practice',20,drills[state.drill].name,{words:20,fillers:1,fillerRate:5,pace:60});",ctx);
 assert(vm.runInContext("compareReports().includes('comparison-table')",ctx));
 vm.runInContext("StudioRecording.cancel()",ctx);
 assert(node('playbackPanel').hidden===true);
 ctx.navigator.mediaDevices.getUserMedia=async()=>{let e=Error('denied');e.name='NotAllowedError';throw e};
 node('answer').value='';await node('startRecord').onclick();
 assert(node('recordStatus').textContent.includes('denied'));
 console.log('PASS: profile, eight screens, review logic, simulated recording and transcript, automatic report, playback, report update without duplicate, comparison, permissions.');
})().catch(e=>{console.error(e);process.exitCode=1});
