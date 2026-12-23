'use strict';
/* Deterministic speech review. No personality, accent, appearance, or emotion assessment. */
const SpeechReview = (() => {
  const words = text => String(text||'').match(/[\p{L}\p{N}]+(?:['’-][\p{L}]+)*/gu)||[];
  const fillerPattern = /\b(um+|uh+|erm+|ah+|you know|i mean|sort of|kind of)\b/gi;
  const stops=new Set('a an and are as at be been but by can could did do does for from had has have how i if in is it its me my of on or our so than that the their them then there these they this to up us was we were what when where which who why will with would you your about tell describe explain give one time something someone use'.split(' '));
  function analyze(text, duration=0, audio=null, context={}){
    text=String(text||'').trim();
    const w=words(text), n=w.length;
    const fillers=Array.from(text.matchAll(fillerPattern),m=>({phrase:m[0].toLowerCase(),index:m.index}));
    const counts={};fillers.forEach(x=>counts[x.phrase]=(counts[x.phrase]||0)+1);
    let repeats=[];
    for(let i=1;i<w.length;i++)if(w[i].toLowerCase()===w[i-1].toLowerCase()&&!['had','that'].includes(w[i].toLowerCase()))repeats.push(w[i]);
    const sentence=text.split(/[.!?]+/).map(x=>x.trim()).filter(Boolean);
    const hasAction=/\b(i|we)\s+(?:built|made|created|tested|organized|led|worked|changed|developed|designed|helped|fixed|decided|asked|solved|implemented|tried|used|wrote|studied|learned|planned|explained|managed|completed|reviewed|researched|chose|supported|improved)\b/i.test(text);
    const hasResult=/\b(result|outcome|learned|improved|achieved|completed|success|afterward|eventually|finally|as a result|so that|we were able|i was able|which meant)\b/i.test(text);
    const hasExample=/\b(for example|for instance|such as|when i|during|once|last year|last semester|in my|experience|project)\b/i.test(text);
    const hasReason=/\b(because|since|so that|reason|that's why|that is why)\b/i.test(text);
    const hasClosing=/\b(in conclusion|overall|to summarize|the main point|takeaway|finally|going forward|in short|in the end)\b/i.test(text);
    const promptTerms=[...new Set(words(context.prompt).map(x=>x.toLowerCase()).filter(x=>x.length>3&&!stops.has(x)))];
    const answerTerms=new Set(w.map(x=>x.toLowerCase()));
    const matched=promptTerms.filter(k=>answerTerms.has(k)||[...answerTerms].some(v=>v.length>4&&k.slice(0,4)===v.slice(0,4)));
    const measured=audio&&Number.isFinite(audio.quietSeconds)?audio:null;
    const actualSpeech=context.source==='browser' || context.source==='local-whisper' || context.source==='corrected-transcript';
    const pace=actualSpeech&&duration>=5&&n?Math.round(n/duration*60):null;
    const fillerRate=n?Math.round(fillers.length/n*1000)/10:null;
    const structure=context.mode==='interview'&&context.index>0&&context.index<4?[
      {name:'Context or situation',found:hasExample,help:'Name the situation and what was needed.'},
      {name:'Your contribution',found:hasAction,help:'Say exactly what you personally did.'},
      {name:'Outcome or learning',found:hasResult,help:'End with a real result or lesson.'}
    ]:context.mode==='interview'&&context.index===0?[
      {name:'Current experience',found:/\b(i am|i'm|i study|i work|currently|student|studying)\b/i.test(text),help:'Start with your current studies, role or interest.'},
      {name:'Supporting example',found:hasExample||hasAction,help:'Add one real project or experience.'},
      {name:'Interest or motivation',found:hasReason||/\b(interested|interest|excited|want to|hope to)\b/i.test(text),help:'Connect that experience to the opportunity.'}
    ]:context.mode==='interview'&&context.index===4?[
      {name:'Question for the interviewer',found:/\?|\b(what|how|could you|can you|would you)\b/i.test(text),help:'Ask a concrete open-ended question about the role.'}
    ]:[
      {name:'Supporting reason',found:hasReason,help:'Explain why your main point matters.'},
      {name:'Concrete example',found:hasExample,help:'Include a real example or detail.'},
      {name:'Closing signal',found:hasClosing,help:'Finish with one takeaway or a natural closing.'}
    ];
    const strengths=[],tips=[];
    if(!n){tips.push('No transcript was captured. Use the local transcription option, or add your own transcript so content can be reviewed.')}
    else{
      if(hasExample)strengths.push('You used language that introduces a concrete example.');
      if(hasAction)strengths.push('You described an action you or your team took.');
      if(hasResult)strengths.push('You included an outcome or learning cue.');
      if(hasReason)strengths.push('You gave a reason to support your point.');
      if(!strengths.length)strengths.push('You have a response to work with. Keep the parts that sound authentic.');
      if(n<25)tips.push('If the prompt calls for an expanded answer, add a specific example or a supporting detail.');
      if(fillers.length)tips.push('The transcript contains '+fillers.length+' possible filler phrases. Try a deliberate pause where they interrupt the message.');
      else tips.push('No listed filler phrases were detected in this transcript; recognition can omit them.');
      if(repeats.length)tips.push('Consider whether repeated words such as “'+repeats[0]+'” were intentional. A pause can help organize your next idea.');
      if(sentence.length===1&&n>40)tips.push('Break the message into two or three shorter ideas.');
      structure.filter(x=>!x.found).forEach(x=>tips.push(x.help));
      if(promptTerms.length&&!matched.length)tips.push('Check whether your response directly addresses the prompt. The local keyword check did not find an obvious overlap, but relevant answers can use different words.');
    }
    if(measured&&measured.quietGaps>0)tips.push('The audio meter found '+measured.quietGaps+' internal low-volume gap(s). Review playback and decide whether the pauses helped your message.');
    if(pace!==null)tips.push('Estimated average pace is '+pace+' words/min, including pauses. Listen back for intelligibility and comfort rather than chasing a fixed speed.');
    let condensed=text.replace(fillerPattern,'').replace(/\b([\p{L}]+)\s+\1\b/giu,'$1').replace(/\s+([,.!?])/g,'$1').replace(/\s{2,}/g,' ').trim().replace(/^[,.;\s]+/,'');
    if(condensed)condensed=condensed[0].toUpperCase()+condensed.slice(1);
    const missing=structure.filter(x=>!x.found);
    const followup=(!n?'Could you share the main point you want the listener to remember?':context.mode==='interview'&&context.index===4?'What would you like to learn from the interviewer’s answer?':!hasAction&&context.mode==='interview'&&context.index>0&&context.index<4?'What was your specific contribution in that situation?':!hasResult&&context.mode==='interview'&&context.index>0&&context.index<4?'What changed as a result of your actions, or what did you learn?':!hasExample?'Can you give one concrete example that supports your answer?':!hasReason?'Why was that example important to you?':'What would you do differently next time, and why?');
    return {metrics:{words:n,fillers:fillers.length,pace,fillerRate,repeated:repeats.length,quietGaps:measured?.quietGaps??null,quietSeconds:measured?Math.round(measured.quietSeconds*10)/10:null},strengths,tips,tip:tips[0]||'Review your main point.',structure,counts,repeats:[...new Set(repeats)],condensed,followup,matched,promptTerms,source:context.source||'typed',duration,missing};
  }
  return {analyze,words};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=SpeechReview;
