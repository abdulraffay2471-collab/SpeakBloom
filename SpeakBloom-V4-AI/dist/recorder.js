'use strict';
/* Record explicitly authorized microphone/video streams. Media remains in memory unless downloaded. */
const StudioRecording = (() => {
  let current=null, recordingURL=null, completed=null, serial=0;
  const MAX_MS=180000;
  const status=(message,error=false)=>{const el=$('recordStatus');if(el){el.textContent=message;el.classList.toggle('error',error)}};
  const set=(id,prop,value)=>{const el=$(id);if(el)el[prop]=value};
  const isLive=()=>!!current;
  const getResult=()=>completed;
  function panel(){return '<section class="recorder-panel"><div class="recorder-head"><div><h3>Record your answer</h3><p>Speak naturally. A report appears when you finish.</p></div><span class="rec-time" id="recTime">00:00</span></div><div class="rec-choices"><label><input type="checkbox" id="recordVideo" checked> Include camera</label><label><input type="checkbox" id="recordTranscribe"> Optional browser speech-to-text</label></div><div class="rec-choices"><label for="recordLanguage">Speech language</label><select id="recordLanguage"><option value="en-US">English (US)</option><option value="en-GB">English (UK)</option><option value="en-PK">English (Pakistan)</option><option value="ur-PK">Urdu (Pakistan)</option><option value="hi-IN">Hindi (India)</option></select></div><div class="local-engine-card" id="privateEngineStatus" aria-live="polite">Checking local AI engines…</div><div class="mic-meter"><span id="micLevel"></span></div><div class="rec-actions"><button class="btn rec-start" id="startRecord"><span class="rec-dot"></span> Start recording</button><button class="btn danger" id="stopRecord" disabled>Stop &amp; evaluate</button><button class="btn ghost" id="discardRecord" disabled>Discard</button></div><p id="recordStatus" class="record-status" role="status" aria-live="polite">Ready. Up to 3 minutes per recording.</p><p class="privacy-inline">Your recording is held only in this tab until you discard or leave. Browser speech-to-text may send audio to the browser provider. Uncheck it to record privately; use local transcription or enter a transcript instead.</p><div id="playbackPanel" hidden><div class="row spread"><h4>Your recording</h4><button class="text-btn" id="downloadRecording">Download recording</button></div><video id="recordedVideo" controls playsinline hidden></video><audio id="recordedAudio" controls hidden></audio><div class="rec-actions"><button class="btn secondary" id="localTranscribe" hidden>Transcribe with local AI</button><button class="btn ghost" id="retryReport">Update report</button></div></div></section>'}
  function mediaError(e){if(e?.name==='NotAllowedError'||e?.name==='PermissionDeniedError')return 'Microphone or camera access was denied. Open the site in a full browser tab and allow the requested devices; or uncheck Include camera and retry with audio only.';if(e?.name==='NotFoundError')return 'A requested device was not found. Connect a microphone or uncheck Include camera.';if(e?.name==='NotReadableError')return 'A device may be in use. Close other camera or microphone apps and retry.';return 'Could not start recording. '+(e?.message||'Check your devices and browser permissions.')}
  function chooseMime(video){const candidates=video?['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm','video/mp4']:['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg;codecs=opus'];return candidates.find(t=>MediaRecorder.isTypeSupported?.(t))||''}
  function clearURL(){if(recordingURL){URL.revokeObjectURL(recordingURL);recordingURL=null}}
  function cleanup(c){clearInterval(c.clock);clearInterval(c.sampleTimer);clearTimeout(c.limit);clearTimeout(c.restart);if(c.recognition){try{c.recognition.abort()}catch{}}if(c.stream)c.stream.getTracks().forEach(t=>t.stop());if(c.audioCtx)try{c.audioCtx.close().catch(()=>{})}catch{};if($('micLevel'))$('micLevel').style.width='0%'}
  function controls(active){for(const id of ['startRecord','recordVideo','recordTranscribe','recordLanguage','cam','dictation','cameraDevice','newPrompt','nextQuestion','reviewInterview','review','timerToggle','timerReset','readQuestion'])set(id,'disabled',active);set('stopRecord','disabled',!active);set('discardRecord','disabled',!active)}
  function cancel(){serial++;let c=current;current=null;if(c){c.cancelled=true;if(c.recorder?.state==='recording'){try{c.recorder.stop()}catch{}}cleanup(c)}clearURL();completed=null;controls(false);set('discardRecord','disabled',true);set('playbackPanel','hidden',true);for(const id of ['recordedVideo','recordedAudio']){let el=$(id);if(el){el.removeAttribute('src');el.load?.()}}}
  function beginSpeech(c){
    const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!c.transcribe||!SR){c.speechWarning=c.transcribe?'Browser speech recognition is unavailable. Use local AI transcription or type the transcript.':'Browser transcription is off.';return}
    const r=new SR();c.recognition=r;r.lang=c.language;r.continuous=true;r.interimResults=true;let final='', interim='';
    r.onresult=e=>{if(current!==c)return;final='';interim='';for(let i=0;i<e.results.length;i++){let v=e.results[i][0].transcript;if(e.results[i].isFinal)final+=v+' ';else interim+=v+' '}c.latest=(c.savedText+' '+final+' '+interim).trim();if($('answer'))$('answer').value=c.latest};
    r.onerror=e=>{if(current!==c)return;if(['not-allowed','service-not-allowed','network','audio-capture','language-not-supported'].includes(e.error)){c.speechWarning='Speech-to-text did not complete ('+e.error+'). The recording is still available for local transcription or manual correction.';c.allowRestart=false;status(c.speechWarning,true)}};
    r.onend=()=>{if(current!==c)return;c.savedText=(c.savedText+' '+final+' '+interim).trim();c.latest=c.savedText;final='';interim='';c.recognition=null;if(!c.stopping&&c.allowRestart){c.restart=setTimeout(()=>{if(current===c&&!c.stopping)beginSpeech(c)},450)}};
    try{r.start()}catch{c.speechWarning='Browser dictation could not start. Recording will continue.';c.allowRestart=false}
  }
  function startMeter(c){
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC)return;
    try{let ac=new AC();c.audioCtx=ac;ac.resume().catch(()=>{});const analyser=ac.createAnalyser();analyser.fftSize=1024;ac.createMediaStreamSource(c.stream).connect(analyser);const samples=new Float32Array(analyser.fftSize);c.levels=[];c.sampleTimer=setInterval(()=>{if(current!==c||c.stopping||ac.state!=='running')return;analyser.getFloatTimeDomainData(samples);let total=0;for(let i=0;i<samples.length;i++)total+=samples[i]*samples[i];const rms=Math.sqrt(total/samples.length);c.levels.push(rms);if($('micLevel'))$('micLevel').style.width=Math.min(100,Math.round(rms*450))+'%'},100)}catch{}
  }
  function quietMetrics(levels){
    if(!levels||levels.length<10)return null;
    const sorted=[...levels].sort((a,b)=>a-b);let high=sorted[Math.floor(sorted.length*.85)]||0;if(high<.006)return null;
    const threshold=Math.max(.003,high*.12);let first=levels.findIndex(v=>v>threshold),last=levels.findLastIndex?levels.findLastIndex(v=>v>threshold):levels.reduce((a,v,i)=>v>threshold?i:a,-1);if(first<0||last<=first)return null;
    let run=0,quietGaps=0,quietSeconds=0;for(let i=first;i<=last;i++){if(levels[i]<=threshold)run++;else{if(run>=7){quietGaps++;quietSeconds+=run*.1}run=0}}
    return {quietGaps,quietSeconds};
  }
  async function start(){
    if(current)return;
    if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){status('Recording requires HTTPS or localhost plus a browser with MediaRecorder. You can still type your answer.',true);return}
    if($('answer')?.value.trim()&&!confirm('A new recording will replace the current transcript. Continue?'))return;
    stopMedia();clearURL();completed=null;set('playbackPanel','hidden',true);resetTimer();
    const c={id:++serial,video:$('recordVideo').checked,transcribe:$('recordTranscribe').checked,language:$('recordLanguage').value,latest:'',savedText:'',chunks:[],allowRestart:true,stopping:false,cancelled:false};current=c;controls(true);status('Requesting device permissions…');
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:false},video:c.video?{width:{ideal:960},height:{ideal:540},facingMode:{ideal:'user'}}:false});
      if(current!==c||c.cancelled){stream.getTracks().forEach(t=>t.stop());return}c.stream=stream;
      const mime=chooseMime(c.video);const rec=new MediaRecorder(stream,mime?{mimeType:mime}:{});c.recorder=rec;
      rec.ondataavailable=e=>{if(e.data?.size)c.chunks.push(e.data)};
      rec.onerror=e=>{if(current===c){status('Recording encountered an error. Try again with audio only.',true);cancel()}};
      if(c.video){const v=$('preview');if(v){v.srcObject=stream;v.muted=true;v.style.display='block';v.play().catch(()=>{})}}
      set('deviceStatus','textContent','Recording in this tab');set('answer','value','');rec.start(250);c.started=Date.now();startMeter(c);beginSpeech(c);
      c.clock=setInterval(()=>{if(current===c)set('recTime','textContent',fmt(Math.floor((Date.now()-c.started)/1000)))},200);c.limit=setTimeout(()=>finish(),MAX_MS);
      stream.getTracks().forEach(t=>t.addEventListener('ended',()=>{if(current===c&&!c.stopping)finish()}));
      status(c.speechWarning||'Recording… speak at a comfortable pace. Select Stop & evaluate when ready.');
    }catch(e){if(current===c){current=null;cleanup(c);controls(false);status(mediaError(e),true)}}
  }
  function awaitStop(c){
    return new Promise(resolve=>{if(!c.recorder||c.recorder.state==='inactive')return resolve();let timer=setTimeout(resolve,2500);c.recorder.onstop=()=>{clearTimeout(timer);resolve()};try{c.recorder.stop()}catch{clearTimeout(timer);resolve()}})
  }
  async function finish(){
    const c=current;if(!c||c.stopping||!c.recorder)return;
    c.stopping=true;c.allowRestart=false;clearTimeout(c.restart);clearTimeout(c.limit);set('stopRecord','disabled',true);status('Finishing recording and generating your review…');
    const duration=Math.max(1,Math.round((Date.now()-c.started)/1000));const audio=quietMetrics(c.levels);
    if(c.recognition){try{c.recognition.stop()}catch{}}
    await Promise.all([awaitStop(c),new Promise(r=>setTimeout(r,900))]);
    if(current!==c||c.cancelled)return;
    let blob=new Blob(c.chunks,{type:c.recorder.mimeType||c.chunks[0]?.type||(c.video?'video/webm':'audio/webm')});let transcript=($('answer')?.value||c.latest||'').trim();cleanup(c);current=null;
    if($('preview')){$('preview').srcObject=null;$('preview').style.display='none'}
    set('deviceStatus','textContent','Recording stopped');controls(false);set('recTime','textContent',fmt(duration));state.elapsed=duration;
    completed={blob,video:c.video,duration,audio,transcript,source:transcript?'browser':'missing',language:c.language,warning:c.speechWarning||'',sessionId:null};
    if(blob.size){recordingURL=URL.createObjectURL(blob);let player=$(c.video?'recordedVideo':'recordedAudio');player.src=recordingURL;player.hidden=false;set(c.video?'recordedAudio':'recordedVideo','hidden',true);set('playbackPanel','hidden',false);set('discardRecord','disabled',false)}
    if(!transcript&&blob.size&&await localAvailable()){if(completed?.blob!==blob)return;await transcribeLocal();return}
    if(completed?.blob!==blob)return;
    status(transcript?'Recording complete. Your report is ready. You can correct the transcript and update the report.':(c.speechWarning||'No transcript was captured.')+' You can play the recording, transcribe locally when configured, or type the transcript and select Update report.',!transcript);
    generate();
  }
  function generate(){let c=completed;if(!c)return;const text=($('answer')?.value||'').trim();if(text!==c.transcript){c.source=text?'corrected-transcript':'missing';c.transcript=text}showStudioReport(text,c)}
  async function localAvailable(){if(location.hostname!=='localhost'&&location.hostname!=='127.0.0.1')return false;try{return (await LocalAI.status()).speech?.available===true}catch{return false}}
  async function transcribeLocal(){
    const c=completed;if(!c||!c.blob.size)return;set('localTranscribe','disabled',true);status('Transcribing locally. First use may download the AI model and take a while…');
    try{let r=await fetch('/api/transcribe?language='+encodeURIComponent(c.language.split('-')[0]),{method:'POST',headers:{'Content-Type':c.blob.type||'application/octet-stream'},body:c.blob});let result=await r.json();if(!r.ok)throw new Error(result.error||'Local transcription failed.');if(completed!==c)return;c.transcript=String(result.text||'').trim();c.source=c.transcript?'local-whisper':'missing';set('answer','value',c.transcript);status(c.transcript?'Local AI transcript is ready. Your report has been updated.':'No speech was recognized. Review playback and enter a transcript.');generate()}catch(e){if(completed===c){status(e.message+' You can enter the transcript manually.',true);generate()}}finally{if(completed===c)set('localTranscribe','disabled',false)}
  }
  function bind(){
    const startBtn=$('startRecord');if(!startBtn)return;
    startBtn.onclick=start;$('stopRecord').onclick=finish;$('discardRecord').onclick=()=>{if(confirm('Discard the current recording and unsaved transcript?')){cancel();set('answer','value','');set('recTime','textContent','00:00');resetTimer();status('Recording discarded. Ready for another take.');$('reviewPanel').innerHTML='<h3>Session feedback</h3><div class="empty">Record or enter a response to generate a report.</div>'}};$('retryReport').onclick=generate;$('localTranscribe').onclick=transcribeLocal;$('downloadRecording').onclick=()=>{if(!completed?.blob||!recordingURL)return;let a=document.createElement('a');a.href=recordingURL;let ext=completed.blob.type.includes('mp4')?'mp4':completed.blob.type.includes('ogg')?'ogg':'webm';a.download='speakbloom-practice.'+ext;a.click()};LocalAI.status().then(x=>{if($('startRecord')!==startBtn)return;const ready=!!x.speech?.available;set('localTranscribe','hidden',!ready);if($('privateEngineStatus'))$('privateEngineStatus').innerHTML='<b>'+ (ready?'Local speech transcription ready':'Local transcription not configured')+'</b><span>'+(x.language?.available?'Local language model ready: '+esc(x.language.model):'Language model unavailable; guided feedback still works')+'</span><small>'+(ready?'Keep browser speech-to-text unchecked to transcribe privately after recording.':'Enable browser speech-to-text if desired, or run the Private AI launcher on your computer.')+'</small>';});
  }
  return {panel,bind,cancel,isLive,getResult,quietMetrics};
})();
