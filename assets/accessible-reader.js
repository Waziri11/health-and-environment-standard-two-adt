/* Accessible static-book reader. Stable book IDs remain the source of truth. */
(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const content = $('#content');
  const languageRoot = './content/i18n/en/';
  const key = 'health-std2-reader-v1';
  const readStore = (name, fallback) => { try { return JSON.parse(localStorage.getItem(name)) ?? fallback; } catch { return fallback; } };
  const saveStore = (name, value) => { try { localStorage.setItem(name, JSON.stringify(value)); return true; } catch { return false; } };
  const settings = readStore(key, { easy: false, scale: 1, glossary: true });
  const state = { pages: [], texts: {}, audios: {}, glossary: {}, videoMap: {}, cues: {}, framing: {}, index: 0, playlist: [], cursor: 0, audio: new Audio(), playing: false, generation: 0, waiting: false, current: null, glossaryAudio: new Audio() };
  let video, canvas, signPanel, signStatus, seek, signButton, audioStatus, playButton, workspace;
  const el = (tag, attrs = {}, text = '') => {
    const node = document.createElement(tag);
    for (const [k,v] of Object.entries(attrs)) node.setAttribute(k, v);
    node.textContent = text;
    return node;
  };
  const button = (text, action, attrs = {}) => {
    const node = el('button', { type: 'button', class: 'reader-button', ...attrs }, text);
    node.addEventListener('click', action); return node;
  };
  const get = async path => { const r = await fetch(path); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.json(); };
  const announce = text => { audioStatus.textContent = text; };
  const saveSettings = () => saveStore(key, settings);
  function dialog(title) {
    const d = el('dialog', { class: 'reader-dialog', 'aria-label': title });
    const header = el('header'); header.append(el('h2', {}, title), button('Close', () => d.close()));
    d.append(header); document.body.append(d);
    let opener;
    d.addEventListener('close', () => { state.glossaryAudio.pause(); opener?.isConnected && opener.focus(); });
    d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    return { node: d, open: () => { opener = document.activeElement; pause(); d.showModal(); } };
  }
  function buildChrome() {
    const skip = el('a', { href: '#content', class: 'reader-skip' }, 'Skip to book content');
    content.tabIndex = -1;
    const top = el('header', { class: 'reader-bar' });
    top.append(el('div', { class: 'reader-brand' }, 'Health and Environment · Standard Two'));
    const nav = el('nav', { class: 'reader-actions', 'aria-label': 'Book navigation' });
    const previous = button('← Previous page', () => navigate(-1), { id: 'reader-prev-page' }); previous.disabled = state.index === 0;
    const next = button('Next page →', () => navigate(1), { id: 'reader-next-page' }); next.disabled = state.index === state.pages.length - 1;
    nav.append(previous, button(`Contents · ${state.index + 1} / ${state.pages.length}`, openContents, { id: 'reader-contents' }), next,
      button('Glossary', openGlossary, { id: 'reader-glossary' }), button('Reading options', openSettings, { id: 'reader-settings' }), button('Sign language', toggleSign, { id: 'reader-sign', 'aria-expanded': 'false', 'aria-controls': 'reader-sign-panel' }));
    top.append(nav); document.body.prepend(skip, top);
    workspace = el('div', { class: 'reader-workspace' });
    const main = $('main'); main.before(workspace); workspace.append(main);
    signPanel = el('aside', { id: 'reader-sign-panel', class: 'reader-panel', 'aria-label': 'Sign-language video', hidden: '' }); workspace.append(signPanel);
    const bottom = el('nav', { class: 'reader-bar reader-audio-bar', 'aria-label': 'Read aloud controls' });
    const controls = el('div', { class: 'reader-actions' });
    playButton = button('Play narration', () => state.playing ? pause() : resume(), { id: 'reader-play' });
    controls.append(button('Previous passage', () => playAt(state.cursor - 1), { id: 'reader-prev-audio' }), playButton, button('Next passage', () => playAt(state.cursor + 1), { id: 'reader-next-audio' }), button('Stop', stop, { id: 'reader-stop' }));
    audioStatus = el('p', { class: 'reader-audio-status', role: 'status', 'aria-live': 'polite', id: 'reader-audio-status' }, 'Ready to read.');
    bottom.append(controls, audioStatus); workspace.after(bottom);
    bottom.after(el('footer', { class: 'reader-page-footer' }, `Reader page ${state.index + 1} of ${state.pages.length}${state.pages[state.index].page_number ? ' · Printed page ' + state.pages[state.index].page_number : ''}`));
  }
  function navigate(delta) {
    const p = state.pages[state.index + delta]; if (!p) return;
    stop(); location.href = p.href;
  }
  let contentsDialog;
  function pageLabel(p, i) {
    const id = p.section_id;
    const label = state.toc?.find(t => t.href === p.href)?.title || state.toc?.find(t => t.href === p.href)?.label || (id === 'cover_front' ? 'Front cover' : id === 'cover_back' ? 'Back cover' : id === 'pg003_sec001' ? 'Table of contents' : id === 'pg006_sec001' ? 'Introduction' : `Book page ${p.page_number || i + 1}`);
    return `${i + 1}. ${label}${p.page_number ? ' · Printed page ' + p.page_number : ''}`;
  }
  function openContents() {
    if (!contentsDialog) {
      contentsDialog = dialog('Contents and pages');
      const search = el('input', { type: 'search', 'aria-label': 'Find a page', placeholder: 'Find a page' });
      const list = el('ul');
      state.pages.forEach((p,i) => { const row = el('li'); const a = el('a', { href: p.href }, pageLabel(p,i)); if(i === state.index) a.setAttribute('aria-current','page'); row.append(a); list.append(row); });
      search.addEventListener('input', () => $$('li',list).forEach(li => li.hidden = !li.textContent.toLowerCase().includes(search.value.toLowerCase())));
      contentsDialog.node.append(search,list);
    }
    contentsDialog.open();
  }
  let glossaryDialog, glossaryList, glossarySearch, glossaryBody, glossaryScope;
  function pageTerms() {
    const corpus=$$('[data-id]',content).map(n=>state.texts[settings.easy&&state.texts[n.dataset.id+'_easy_read']?n.dataset.id+'_easy_read':n.dataset.id]||'').join(' ');
    const aliases=new Map();for(const [term,g] of Object.entries(state.glossary))for(const v of g.variations)aliases.set(v.toLowerCase(),term);
    const re=new RegExp(`(?<![\\p{L}\\p{N}])(${[...aliases.keys()].sort((a,b)=>b.length-a.length).map(escapeRE).join('|')})(?![\\p{L}\\p{N}])`,'giu');
    return new Set([...corpus.matchAll(re)].map(m=>aliases.get(m[0].toLowerCase())));
  }
  function openGlossary(term) {
    if (!glossaryDialog) {
      glossaryDialog = dialog('Glossary');
      glossarySearch = el('input', { type:'search', 'aria-label':'Search glossary', placeholder:'Find a word' });
      glossaryScope = el('select', { 'aria-label':'Glossary scope' });
      for(const [value,label] of [['page','Words on this page'],['book','All book words']]) glossaryScope.append(el('option',{value},label));
      glossaryList = el('ul'); glossaryBody = el('section', { 'aria-label':'Word definition' });
      glossarySearch.addEventListener('input', renderGlossary); glossaryScope.addEventListener('change',renderGlossary);
      glossaryDialog.node.append(glossarySearch,glossaryScope,glossaryBody,glossaryList);
    }
    glossaryBody.replaceChildren(); glossarySearch.value=''; glossaryScope.value='page'; renderGlossary();
    glossaryDialog.open();
    if(typeof term === 'string') showTerm(term);
  }
  function renderGlossary() {
    const terms=pageTerms(); glossaryList.replaceChildren();
    for(const [term,g] of Object.entries(state.glossary).sort(([a],[b])=>a.localeCompare(b))) {
      if(glossaryScope.value==='page'&&!terms.has(term)) continue;
      if(![term,...g.variations].some(s=>s.toLowerCase().includes(glossarySearch.value.toLowerCase()))) continue;
      const li=el('li');li.append(button(g.word,()=>showTerm(term)));glossaryList.append(li);
    }
    if(!glossaryList.children.length) glossaryList.append(el('li',{},'No matching words. Try All book words.'));
  }
  function showTerm(term) {
    const g=state.glossary[term]; if(!g) return;
    state.glossaryAudio.pause();glossaryBody.replaceChildren(el('h3',{},g.word),el('p',{},g.definition));
    glossaryBody.dataset.term=term;
    if(g.image) glossaryBody.append(el('img',{src:g.image,alt:g.imageAlt||g.word}));
    const audioId=g.audioId || Object.keys(state.texts).find(id=>/^gl\d+$/.test(id)&&state.texts[id].toLowerCase()===g.word.toLowerCase());
    if(audioId&&state.audios[audioId])glossaryBody.append(button('Listen to word',async()=>{state.glossaryAudio.src=languageRoot+'audio/'+state.audios[audioId];try{await state.glossaryAudio.play();}catch{glossaryBody.append(el('p',{role:'status'},'Audio could not start. Please try again.'));}}));
    if(audioId&&state.audios[audioId+'_def']) glossaryBody.append(button('Listen to definition',async()=>{
      state.glossaryAudio.src=languageRoot+'audio/'+state.audios[audioId+'_def'];try{await state.glossaryAudio.play();}catch{glossaryBody.append(el('p',{role:'status'},'Audio could not start. Please try again.'));}
    }));
    glossaryBody.tabIndex=-1;glossaryBody.focus();
  }
  const escapeRE = s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  function linkGlossary() {
    $$('button.reader-glossary-term',content).forEach(n=>n.replaceWith(document.createTextNode(n.textContent)));
    if(!settings.glossary)return;
    const aliases=new Map();
    for(const [term,g] of Object.entries(state.glossary)) for(const v of g.variations) aliases.set(v.toLowerCase(),term);
    const variants=[...aliases.keys()].sort((a,b)=>b.length-a.length);
    const re=new RegExp(`(?<![\\p{L}\\p{N}])(${variants.map(escapeRE).join('|')})(?![\\p{L}\\p{N}])`,'giu');
    for(const target of $$('[data-id]',content)) {
      if(target.matches('img,input,textarea,select,option,label,caption')||target.closest('a,button,.sr-only,.reader-image-description'))continue;
      const walker=document.createTreeWalker(target,NodeFilter.SHOW_TEXT);const nodes=[];let n;
      while(n=walker.nextNode())if(!n.parentElement.closest('button,a'))nodes.push(n);
      for(const node of nodes) {
        const text=node.nodeValue;re.lastIndex=0;let m,pos=0;const frag=document.createDocumentFragment();let changed=false;
        while(m=re.exec(text)) {changed=true;frag.append(text.slice(pos,m.index));const term=aliases.get(m[0].toLowerCase());const b=button(m[0],e=>{e.stopPropagation();openGlossary(term);},{class:'reader-glossary-term','data-glossary-key':term,'aria-label':`${m[0]}: open definition`});frag.append(b);pos=re.lastIndex;}
        if(changed){frag.append(text.slice(pos));node.replaceWith(frag);}
      }
    }
  }
  function applyText() {
    for(const node of $$('[data-id]',content)) {
      const id=node.dataset.id;const text=state.texts[settings.easy&&state.texts[id+'_easy_read']?id+'_easy_read':id];
      if(typeof text!=='string'||node.matches('input,textarea,select,option'))continue;
      if(node.tagName==='IMG')node.alt=text;
      else if(!node.querySelector('input,textarea,select,img,[data-id]'))node.textContent=text;
    }
    document.documentElement.style.setProperty('--reader-scale',Math.min(1.8,Math.max(.9,Number(settings.scale)||1)));
    content.classList.remove('opacity-0');
    linkGlossary(); buildPlaylist();
  }
  let optionsDialog;
  function openSettings() {
    if(!optionsDialog){
      optionsDialog=dialog('Reading options');
      const easy=el('input',{type:'checkbox',id:'reader-easy'});easy.checked=settings.easy;
      const easyLabel=el('label',{for:easy.id},' Easy Read');easyLabel.prepend(easy);
      easy.addEventListener('change',()=>{stop();settings.easy=easy.checked;saveSettings();applyText();});
      const gloss=el('input',{type:'checkbox',id:'reader-word-links'});gloss.checked=settings.glossary;
      const glossLabel=el('label',{for:gloss.id},' Link words to the glossary');glossLabel.prepend(gloss);
      gloss.addEventListener('change',()=>{settings.glossary=gloss.checked;saveSettings();linkGlossary();});
      const scale=el('input',{type:'range',min:'.9',max:'1.8',step:'.1',value:String(settings.scale),id:'reader-text-size'});
      const label=el('label',{for:scale.id},'Text size');scale.addEventListener('input',()=>{settings.scale=Number(scale.value);saveSettings();document.documentElement.style.setProperty('--reader-scale',scale.value);});
      optionsDialog.node.append(easyLabel,glossLabel,label,scale,button('Save book for offline reading',cacheBook),el('p',{id:'reader-offline-status',role:'status'}));
    }
    optionsDialog.open();
  }
  function buildPlaylist() {
    const seen=new Set();state.playlist=[];
    for(const node of $$('[data-id],[data-audio-id]',content)) {
      const base=node.dataset.audioId||node.dataset.id;
      const id=settings.easy&&state.audios[base+'_easy_read']?base+'_easy_read':base;
      if(!state.audios[id]||seen.has(id)||node.closest('.reader-image-description')||node.matches('label,input,textarea,select'))continue;
      seen.add(id);const target=node.matches('.sr-only')?($(`[data-audio-id="${base}"]`,content)||node.closest('table')||node):node;
      state.playlist.push({id,base,node:target});
    }
    state.cursor=Math.min(state.cursor,Math.max(0,state.playlist.length-1));
  }
  function highlight(item) {
    $$('.reader-current-object',content).forEach(n=>n.classList.remove('reader-current-object'));
    if(item){item.node.classList.add('reader-current-object');const r=item.node.getBoundingClientRect();if(r.top<0||r.bottom>innerHeight)item.node.scrollIntoView({block:'center',behavior:'instant'});}
  }
  const activeCue=()=>state.current&&state.cues[state.current.base];
  async function playAt(index) {
    if(index<0||index>=state.playlist.length)return;
    state.generation++;const generation=state.generation;
    state.audio.pause(); if(video)video.pause();state.waiting=false;
    state.cursor=index;state.current=state.playlist[index];state.playing=true;
    state.glossaryAudio.pause();highlight(state.current);
    state.audio.src=languageRoot+'audio/'+state.audios[state.current.id];
    playButton.textContent='Pause narration';announce(`Reading passage ${index+1} of ${state.playlist.length}.`);
    try {
      const cue=activeCue();
      if(video&&!signPanel.hidden){if(cue?.verified)video.currentTime=cue.start;else if(index===0)video.currentTime=0;if(!video.ended)await video.play();}
      await state.audio.play();
      if(generation!==state.generation)return;
    } catch {if(generation===state.generation){state.playing=false;playButton.textContent='Retry narration';announce('Narration could not start. Check the connection and try again.');}}
  }
  function pause() {state.playing=false;state.audio.pause();if(video)video.pause();if(playButton)playButton.textContent='Play narration';}
  async function resume() {
    if(!state.current||state.audio.ended||state.audio.error)return playAt(state.cursor);
    state.playing=true;playButton.textContent='Pause narration';
    try{if(video&&!signPanel.hidden&&!video.ended)await video.play();if(!state.waiting)await state.audio.play();}catch{pause();announce('Playback could not start. Try again.');}
  }
  function stop(){state.generation++;pause();state.audio.currentTime=0;state.cursor=0;state.current=null;state.waiting=false;highlight(null);if(video)video.currentTime=0;if(audioStatus)announce('Stopped.');}
  function advance(){state.waiting=false;if(state.cursor+1<state.playlist.length)playAt(state.cursor+1);else{pause();announce('You have reached the end of this page.');}}
  function audioEvents(){
    state.audio.addEventListener('ended',()=>{if(!state.playing)return;const cue=activeCue();if(video&&!signPanel.hidden&&((cue?.verified&&video.currentTime<cue.end-.1)||(!cue?.verified&&state.cursor===state.playlist.length-1&&!video.ended))){state.waiting=true;announce('Waiting for the signing to finish.');}else advance();});
    state.audio.addEventListener('error',()=>{pause();announce('This narration could not load. Try Play narration again.');});
    state.audio.addEventListener('waiting',()=>{if(video)video.pause();announce('Loading narration…');});
    state.audio.addEventListener('playing',()=>{if(state.playing){announce(`Reading passage ${state.cursor+1} of ${state.playlist.length}.`);if(video&&!signPanel.hidden&&video.paused&&!video.ended&&(!activeCue()?.verified||video.currentTime<activeCue().end))video.play().catch(()=>pause());}});
  }
  function toggleSign() {
    if(!video)buildSign();
    signPanel.hidden=!signPanel.hidden;workspace.classList.toggle('has-sign',!signPanel.hidden);
    $('#reader-sign').setAttribute('aria-expanded',String(!signPanel.hidden));
    if(signPanel.hidden)video.pause();else{signPanel.scrollIntoView({block:'nearest'});if(state.playing)video.play().catch(()=>{signStatus.textContent='Press Play signing to start.';});}
  }
  function buildSign() {
    signPanel.append(el('h2',{},'Sign language'));
    const stage=el('div',{class:'reader-sign-stage'});
    video=el('video',{preload:'metadata',playsinline:'','aria-label':'Signing for the current page'});
    video.muted=true;video.defaultMuted=true;video.playbackRate=1;
    video.src=languageRoot+'video/'+state.videoMap[`video-${state.index+1}`];
    canvas=el('canvas',{width:'480',height:'640','aria-label':'Sign-language interpreter',role:'img'});
    stage.append(video,canvas);signPanel.append(stage);
    signButton=button('Play signing',async()=>{
      if(!video.paused){video.pause();if(state.playing)pause();return;}
      if(video.ended)video.currentTime=0;
      try{await video.play();}catch{signStatus.textContent='Video could not start. Use Retry video.';}
    },{id:'reader-sign-play'});
    const actions=el('div',{class:'reader-actions'});
    actions.append(signButton,button('Replay signing',async()=>{pause();video.currentTime=activeCue()?.verified?activeCue().start:0;try{await video.play();}catch{signStatus.textContent='Video could not start. Use Retry video.';}}),button('Retry video',()=>{video.load();signStatus.textContent='Loading video…';}),button('Close signing',()=>{toggleSign();$('#reader-sign').focus();}));
    seek=el('input',{type:'range',min:'0',max:'1',step:'.1',value:'0','aria-label':'Signing position in seconds'});
    seek.addEventListener('input',()=>{const wasPlaying=state.playing;video.currentTime=Number(seek.value);const cue=Object.entries(state.cues).find(([,c])=>c.verified&&video.currentTime>=c.start&&video.currentTime<c.end);if(cue){const index=state.playlist.findIndex(p=>p.base===cue[0]);if(index>=0&&wasPlaying)playAt(index);}else if(wasPlaying)pause();});
    signStatus=el('p',{role:'status','aria-live':'polite',id:'reader-sign-status'},'Signing for this page.');
    signPanel.append(actions,seek,signStatus);
    const ctx=canvas.getContext('2d',{willReadFrequently:true});let frameHandle=null;
    function draw(){
      if(video.readyState<2)return;
      const scale=Math.min(1,640/video.videoHeight), targetWidth=Math.round((state.framing[state.videoMap[`video-${state.index+1}`]]?.width||video.videoWidth)*scale), targetHeight=Math.round(video.videoHeight*scale);if(canvas.width!==targetWidth||canvas.height!==targetHeight){canvas.width=targetWidth;canvas.height=targetHeight;}
      const bounds=state.framing[state.videoMap[`video-${state.index+1}`]];ctx.drawImage(video,bounds?.x||0,0,bounds?.width||video.videoWidth,video.videoHeight,0,0,canvas.width,canvas.height);
      const frame=ctx.getImageData(0,0,canvas.width,canvas.height),d=frame.data;
      // Key only dominant saturated green; retain skin, clothing and soft edges.
      for(let i=0;i<d.length;i+=4){const r=d[i],g=d[i+1],b=d[i+2],excess=g-Math.max(r,b);if(g>65&&excess>22){const alpha=Math.max(0,Math.min(1,1-(excess-22)/48));d[i+3]=Math.round(255*alpha);if(alpha>0&&alpha<1)d[i+1]=Math.min(g,Math.max(r,b)+18);}}
      ctx.putImageData(frame,0,0);
    }
    function frame(){draw();if(!video.paused&&!video.ended)frameHandle=video.requestVideoFrameCallback?video.requestVideoFrameCallback(frame):requestAnimationFrame(frame);else frameHandle=null;}
    video.addEventListener('loadedmetadata',()=>{seek.max=String(video.duration);signStatus.textContent='Ready. Signing plays at its natural speed.';draw();});
    video.addEventListener('loadeddata',draw);video.addEventListener('seeked',draw);
    video.addEventListener('play',()=>{video.muted=true;video.playbackRate=1;signButton.textContent='Pause signing';if(frameHandle===null)frame();});
    video.addEventListener('pause',()=>{signButton.textContent='Play signing';draw();});
    video.addEventListener('ratechange',()=>{if(video.playbackRate!==1)video.playbackRate=1;});
    video.addEventListener('volumechange',()=>{if(!video.muted)video.muted=true;});
    video.addEventListener('waiting',()=>{signStatus.textContent='Loading signing…';if(state.playing)state.audio.pause();});
    video.addEventListener('playing',()=>{signStatus.textContent='Signing for this page.';if(state.playing&&!state.waiting&&state.audio.paused&&!state.audio.ended)state.audio.play().catch(()=>pause());});
    video.addEventListener('timeupdate',()=>{seek.value=String(video.currentTime);const cue=activeCue();if(cue?.verified&&video.currentTime>=cue.end){video.pause();if(state.waiting&&state.playing)advance();}});
    video.addEventListener('ended',()=>{signButton.textContent='Play signing';signStatus.textContent='Signing complete.';if(state.waiting&&state.playing)advance();});
    video.addEventListener('error',()=>{pause();signStatus.textContent='Video could not load. Check the connection and select Retry video.';});
  }
  function imageDescriptions(){
    for(const img of $$('img',content)){
      const id=img.dataset.audioId||img.dataset.id;
      if(!id||!img.alt)continue;
      const d=el('details',{class:'reader-image-description'});d.append(el('summary',{},'Image description'),el('p',{},img.alt));
      if(state.audios[id])d.append(button('Listen to image description',()=>{const i=state.playlist.findIndex(p=>p.base===id);if(i>=0)playAt(i);}));
      const wrapper=el('div',{class:'reader-image-block'});img.before(wrapper);wrapper.append(img,d);
    }
  }
  function activities(){
    for(const id of ['pg036_sec001','pg024_sec002','pg037_sec001']) {
      const section=$(`[data-section-id="${id}"]`,content);
      if(section&&!section.querySelector('textarea'))section.append(el('textarea',{'aria-label':'Your notes about this activity',rows:'3'}));
    }
    const continuations={pg010_sec002:'pg011_sec001.html',pg014_sec002:'pg015_sec001.html',pg018_sec001:'pg019_sec001.html',pg023_sec001:'pg024_sec001.html',pg034_sec002:'pg035_sec001.html'};
    for(const [id,href] of Object.entries(continuations)){const section=$(`[data-section-id="${id}"]`,content);if(section)section.append(el('a',{href,class:'reader-button'},'Continue to the questions'));}
    // The printed matching exercise spans two pages; both pages expose the same saved task.
    if(['pg032_sec001','pg033_sec001'].includes(state.pages[state.index].section_id))buildMatching();
    for(const section of $$('section',content)){
      const fields=$$('input:not([type=hidden]),textarea,select',section).filter(f=>f.closest('section')===section&&!f.closest('[data-reader-matching]'));
      if(!fields.length)continue;
      section.classList.add('reader-exercise');
      const name=section.dataset.sectionId;const storageKey=key+':activity:'+name;
      const saved=readStore(storageKey,{});
      const feedback=el('p',{class:'reader-feedback',role:'status','aria-live':'polite',id:'feedback-'+name});
      let errorShown=false;
      const persist=()=>{const values=Object.fromEntries(fields.map((f,i)=>[String(i),f.type==='checkbox'||f.type==='radio'?f.checked:f.value]));if(!saveStore(storageKey,values)&&!errorShown){feedback.textContent='Your answer is available on this page, but this browser could not save it for later.';errorShown=true;}};
      fields.forEach((f,i)=>{
        f.id ||= 'response-'+name+'-'+i;
        if(saved[String(i)]!==undefined){if(f.type==='checkbox'||f.type==='radio')f.checked=saved[String(i)];else f.value=saved[String(i)];}
        const existingLabel=$(`label[for="${CSS.escape(f.id)}"]`,section);
        if(!existingLabel||existingLabel.classList.contains('sr-only')){
          const label=el('label',{for:f.id,class:'reader-field-label'},(f.getAttribute('aria-label')||'Your answer')+(fields.length>1?` (${i+1})`:''));f.before(label);
        }
        f.setAttribute('aria-describedby',feedback.id);f.addEventListener('input',()=>{f.removeAttribute('aria-invalid');persist();if(feedback.textContent&&!errorShown)feedback.textContent='Answer updated. Submit when you are ready.';});
      });
      const actions=el('div',{class:'reader-exercise-actions'});
      actions.append(button('Submit answer',()=>{
        const nonempty=fields.filter(f=>f.type==='checkbox'||f.type==='radio'?f.checked:f.value.trim());
        if(!nonempty.length){feedback.textContent='Have a go! Add an answer before submitting.';fields[0].setAttribute('aria-invalid','true');fields[0].focus();return;}
        persist();if(!errorShown)feedback.textContent='Thank you for sharing your ideas! Your answer has been saved on this device. Discuss it with your teacher. You can change it and submit again.';
      },{class:'reader-button primary'}),button('Read instructions',()=>{const first=state.playlist.findIndex(p=>section.contains(p.node));if(first>=0)playAt(first);}));
      section.append(actions,feedback);
    }
  }
  function buildMatching(){
    const section=$('[data-section-type="activity_matching"]',content)||$('[data-section-id="pg033_sec001"]',content);
    if(!section)return;
    // Retain source table text, but replace its one-letter fields with labelled native selects.
    const old=$('[aria-label="Exercise 1 answer table"]',section);if(old)old.remove();
    const task=el('div',{'data-reader-matching':'',class:'reader-exercise'});task.append(el('h2',{},'Match each tool to its use'),el('p',{},'Choose a use for every tool, then check your answers. You may change any choice.'));
    const tools=['Hoe','Rake','Garden shears','Broom','Dustpan','Dustbin'];const letters=['B','C','E','A','F','D'];
    const uses=['Used for sweeping','Used for digging','Used to collect rubbish','Used to store waste before disposing of it in a pit','Used to cut and trim flowers','Used for carrying dust and waste after sweeping'];
    const saved=readStore(key+':matching',[]);const fields=[];const grid=el('div',{class:'reader-match-grid'});
    const feedback=el('p',{class:'reader-feedback',role:'status','aria-live':'polite',id:'matching-feedback'});
    tools.forEach((name,i)=>{const row=el('div',{class:'reader-match-row'});const s=el('select',{id:'match-'+i,'aria-describedby':'matching-feedback'});s.append(el('option',{value:''},'Choose a use'));uses.forEach((use,j)=>s.append(el('option',{value:String.fromCharCode(65+j)},String.fromCharCode(65+j)+'. '+use)));s.value=saved[i]||'';s.addEventListener('change',()=>{s.removeAttribute('aria-invalid');saveStore(key+':matching',fields.map(f=>f.value));feedback.textContent='Choice updated. Check your answers when ready.';});fields.push(s);row.append(el('label',{for:s.id},`${i+1}. ${name}`),s);grid.append(row);});
    const actions=el('div',{class:'reader-exercise-actions'});
    actions.append(button('Check answers',()=>{let correct=0;fields.forEach((s,i)=>{const ok=s.value===letters[i];s.setAttribute('aria-invalid',String(!ok));if(ok)correct++;});saveStore(key+':matching',fields.map(f=>f.value));feedback.textContent=correct===6?'Well done! All six tools are matched correctly.':`${correct} of 6 correct. Keep trying! Think about what each tool does. A broom sweeps, and a hoe digs. Change the highlighted choices and check again.`;if(correct<6)fields.find(s=>s.getAttribute('aria-invalid')==='true').focus();},{class:'reader-button primary'}),button('Try again',()=>{fields.forEach(f=>{f.value='';f.removeAttribute('aria-invalid');});saveStore(key+':matching',[]);feedback.textContent='Ready for another try.';fields[0].focus();}));
    task.append(grid,actions,feedback);section.append(task);
  }
  function semanticTables(){
    for(const table of $$('table',content)){
      if(table.closest('[data-section-id="pg033_sec001"]')) { table.classList.add('reader-responsive-table');for(const row of $$('tr',table))$$('td',row).forEach((td,i)=>td.dataset.columnLabel=i===0?'Tool':'Possible use'); }
      const rows=$$('tr',table);const heads=rows[0]?$$('th',rows[0]):[];
      heads.forEach(th=>{if(!th.hasAttribute('scope'))th.scope='col';});
      if(heads.length>=3){table.classList.add('reader-responsive-table');rows.slice(1).forEach(row=>$$('td',row).forEach((td,i)=>td.dataset.columnLabel=heads[i]?.textContent.trim()||''));}
    }
  }
  async function cacheBook(){
    const status=$('#reader-offline-status');status.textContent='Saving the book for offline reading…';
    if(!('serviceWorker'in navigator)){status.textContent='Offline saving is not supported by this browser.';return;}
    try{const registration=await navigator.serviceWorker.ready;const target=registration.active;if(!target)throw new Error('Offline worker unavailable');const channel=new MessageChannel();channel.port1.onmessage=e=>{status.textContent=e.data.message;};target.postMessage({type:'CACHE_BOOK'},[channel.port2]);}catch{status.textContent='The book could not be saved. Keep this page open and try again.';}
  }
  async function start(){
    try{
      [state.pages,state.texts,state.audios,state.glossary,state.videoMap,state.toc]=await Promise.all([get('./content/pages.json'),get(languageRoot+'texts.json'),get(languageRoot+'audios.json'),get(languageRoot+'glossary.json'),get(languageRoot+'videos.json'),get('./content/toc.json')]);
      const file=location.pathname.split('/').pop()||'index.html';state.index=Math.max(0,state.pages.findIndex(p=>p.href===file));
      const cues=await get('./content/sign-segments.json');state.cues=cues.pages[state.pages[state.index].section_id]||{};state.framing=await get('./content/sign-framing.json');
      buildChrome();applyText();semanticTables();imageDescriptions();activities();audioEvents();
      if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./reader-sw.js').catch(()=>{});
      document.documentElement.dataset.readerReady='true';
      window.adtReader={state,playAt,pause,resume,stop,openGlossary,toggleSign};
      window.addEventListener('pagehide',()=>{pause();state.glossaryAudio.pause();});
    }catch(error){content.classList.remove('opacity-0');const message=el('p',{role:'alert',class:'reader-feedback'},'Reader controls could not load. Your book content is still available. Reload to try again.');content.before(message);console.error(error);}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
