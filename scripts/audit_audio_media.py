#!/usr/bin/env python3
import concurrent.futures,json,re,subprocess,hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
I=ROOT/'content/i18n/en';audios=json.loads((I/'audios.json').read_text());texts=json.loads((I/'texts.json').read_text())
def inspect(item):
 ident,name=item;p=I/'audio'/name
 r=subprocess.run(['ffmpeg','-hide_banner','-nostats','-i',str(p),'-af','volumedetect','-f','null','-'],capture_output=True,text=True)
 m=re.search(r'max_volume: ([-\w.]+) dB',r.stderr);peak=float(m[1]) if m and m[1]!='-inf' else -999
 return {'id':ident,'file':name,'decoded':r.returncode==0,'peakDb':peak,'audibleSignal':peak> -45}
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:results=list(pool.map(inspect,audios.items()))
generated=json.loads((ROOT/'qa/narration-generation.json').read_text())
for ident,metadata in generated.items():assert metadata['source_sha256']==hashlib.sha256(texts[ident].encode()).hexdigest(),ident
report={'clips':len(results),'generatedSourceVerified':len(generated),'failures':[r for r in results if not r['decoded'] or not r['audibleSignal']],'results':results}
(ROOT/'qa/audio-decode-report.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({k:v for k,v in report.items() if k!='results'},indent=2))
if report['failures']:raise SystemExit(1)
