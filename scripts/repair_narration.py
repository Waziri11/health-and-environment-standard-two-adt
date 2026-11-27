#!/usr/bin/env python3
"""Reproducible mixed-voice pronunciation corrections with source hashes and timecodes."""
import argparse,asyncio,hashlib,json,re,subprocess,tempfile,os
from pathlib import Path
import edge_tts
ROOT=Path(__file__).resolve().parent.parent;I=ROOT/'content/i18n/en'
EN='en-TZ-ImaniNeural';SW='sw-TZ-RehemaNeural'
SW_WORDS=['Dar es Salaam','Mikocheni','Mwinyi','Tanzania','Sokoine','Rumisha','Kipangule','Chalo','Neema','Mwingira','Lyimo','Bakize','Rehema','Maganga','Fikiri','Msimbe','Wawar','Komba','Sopwe','Kipepe','Mtakuja','Upepo','Chausiku']
SPECIAL={'TIE':(EN,'tie'),'UDSM':(SW,'yudizim'),'SUA':(SW,'sua'),'DUCE':(SW,'duse'),**{w:(SW,w) for w in SW_WORDS}}
pattern=re.compile(r'\b('+'|'.join(map(re.escape,sorted(SPECIAL,key=len,reverse=True)))+r')\b')
def spoken(text):
 text=re.sub(r'\b(pictures?)\s+([a-z])\s*-\s*([a-z])\b',lambda m:m[1]+' labelled '+m[2].upper()+' through '+m[3].upper(),text,flags=re.I)
 for roman,word in [('iii','Three'),('ii','Two'),('i','One')]:text=re.sub(r'\('+roman+r'\)',word+'.',text)
 return text

def segments(text):
 text=spoken(text);parts=[];start=0
 for m in pattern.finditer(text):
  if re.search(r'\w',text[start:m.start()]):parts.append((EN,text[start:m.start()]))
  parts.append(SPECIAL[m[0]]);start=m.end()
 if re.search(r'\w',text[start:]):parts.append((EN,text[start:]))
 return parts or [(EN,text)]

def duration(path):return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',str(path)]))
async def synthesize(ident,text,semaphore):
 async with semaphore:
  for attempt in range(3):
   try:
    with tempfile.TemporaryDirectory(prefix='health-tts-') as folder:
     directory=Path(folder);timings=[];offset=0;clips=[];parts=segments(text)
     for index,(voice,words) in enumerate(parts):
      clip=directory/f'{index}.mp3';clips.append(clip);local=[]
      cache=Path('/private/tmp/health-adt-tools/tts-cache');cache.mkdir(exist_ok=True)
      cache_key=hashlib.sha256((voice+'|'+words).encode()).hexdigest();cached=cache/(cache_key+'.mp3');meta=cache/(cache_key+'.json')
      if cached.exists() and meta.exists():
       clip.write_bytes(cached.read_bytes());saved=json.loads(meta.read_text());timings.extend([{**v,'start':v['start']+offset,'end':v['end']+offset} for v in saved['timings']]);offset+=saved['duration'];continue
      communicator=edge_tts.Communicate(words,voice,rate='-5%',boundary='WordBoundary',connect_timeout=20,receive_timeout=40)
      with clip.open('wb') as stream:
       async for event in communicator.stream():
        if event['type']=='audio':stream.write(event['data'])
        elif event['type']=='WordBoundary':local.append({'text':event['text'],'start':offset+event['offset']/1e7,'end':offset+(event['offset']+event['duration'])/1e7})
      clip_duration=duration(clip);cached.write_bytes(clip.read_bytes());meta.write_text(json.dumps({'duration':clip_duration,'timings':[{**v,'start':v['start']-offset,'end':v['end']-offset} for v in local]}));offset+=clip_duration;timings.extend(local)
     listing=directory/'concat.txt';listing.write_text(''.join("file '"+str(p)+"'\n" for p in clips))
     filename=ident+'_review17.mp3';target=I/'audio'/filename;temporary=directory/'complete.mp3'
     subprocess.run(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',str(listing),'-ar','24000','-ac','1','-c:a','libmp3lame','-b:a','64k',str(temporary)],check=True)
     if temporary.stat().st_size<1000:raise ValueError('Audio is unexpectedly small')
     target.write_bytes(temporary.read_bytes())
     return ident,{'filename':filename,'source_sha256':hashlib.sha256(text.encode()).hexdigest(),'segments':[{'voice':v,'spoken':w} for v,w in parts],'duration':duration(target),'timecodes':{'timecodes':[None,{'word_timestamps':timings}]}}
   except Exception as error:
    if attempt==2:return ident,{'error':re.sub(r'(?:https?|wss)://\S+','[speech service]',str(error)).split(', url=')[0]}
    await asyncio.sleep(2*(attempt+1))
async def main():
 parser=argparse.ArgumentParser();parser.add_argument('--dry-run',action='store_true');parser.add_argument('--limit',type=int);parser.add_argument('--concurrency',type=int,default=3);args=parser.parse_args()
 texts=json.loads((I/'texts.json').read_text());audios=json.loads((I/'audios.json').read_text());changed=json.loads((ROOT/'content/narration-repair-texts.json').read_text())
 selected={k:v for k,v in texts.items() if (k in changed or (k in audios and (pattern.search(v) or re.search(r'pictures?\s+[a-z]-[a-z]',v,re.I)))) and v.strip()}
 reportPath=ROOT/'qa/narration-generation.json';prior=json.loads(reportPath.read_text()) if reportPath.exists() else {}
 selected={k:v for k,v in selected.items() if prior.get(k,{}).get('source_sha256')!=hashlib.sha256(v.encode()).hexdigest() or not (I/'audio'/prior.get(k,{}).get('filename','missing')).is_file()}
 if args.limit:selected=dict(list(selected.items())[:args.limit])
 print('Selected',len(selected),'narrations',flush=True)
 if args.dry_run:
  print(json.dumps({k:segments(v) for k,v in selected.items()},indent=2));return
 timePath=I/'timecode/timecode_output.json';timecodes=json.loads(timePath.read_text()) if timePath.exists() else {}
 semaphore=asyncio.Semaphore(args.concurrency);tasks=[asyncio.create_task(synthesize(k,v,semaphore)) for k,v in selected.items()];failures=[]
 for future in asyncio.as_completed(tasks):
  ident,result=await future
  if 'error' in result:failures.append((ident,result['error']));print('FAILED',ident,result['error'],flush=True);continue
  old=audios.get(ident);audios[ident]=result['filename'];timecodes[ident]=result.pop('timecodes');prior[ident]=result
  (I/'audios.json').write_text(json.dumps(audios,indent=2)+'\n');timePath.parent.mkdir(exist_ok=True);timePath.write_text(json.dumps(timecodes,ensure_ascii=False,indent=2)+'\n')
  reportPath.parent.mkdir(exist_ok=True);reportPath.write_text(json.dumps(prior,ensure_ascii=False,indent=2)+'\n')
  if old and old!=result['filename'] and old not in audios.values():(I/'audio'/old).unlink(missing_ok=True)
  print('Generated',ident,round(result['duration'],2),flush=True)
 print('Failed:',len(failures),flush=True)
 if failures:raise SystemExit(1)
if __name__=='__main__':asyncio.run(main())
