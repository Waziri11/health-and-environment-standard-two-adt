#!/usr/bin/env python3
"""Decode every video frame; derive conservative horizontal framing and record faults."""
import json,subprocess,concurrent.futures,sys
from pathlib import Path
import numpy as np
ROOT=Path(__file__).resolve().parent.parent
VIDEOS=ROOT/'content/i18n/en/video'
def inspect(p):
 metadata=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(p)]));v=next(s for s in metadata['streams'] if s['codec_type']=='video')
 w,h=320,180;process=subprocess.Popen(['ffmpeg','-v','error','-i',str(p),'-vf',f'scale={w}:{h}','-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE,stderr=subprocess.PIPE)
 left=w;right=0;frames=0;edge_hits=0
 while True:
  raw=process.stdout.read(w*h*3)
  if not raw:break
  if len(raw)!=w*h*3:raise RuntimeError('Incomplete decoded frame: '+p.name)
  a=np.frombuffer(raw,dtype=np.uint8).reshape(h,w,3).astype(np.int16);r,g,b=a[:,:,0],a[:,:,1],a[:,:,2]
  foreground=~((g>65)&((g-np.maximum(r,b))>22));columns=np.flatnonzero(foreground.sum(axis=0)>3)
  if columns.size:
   edge_hits+=bool(columns[0]<=1 or columns[-1]>=w-2)
   # Ignore disconnected transition remnants at the far edge, preserving the central signer.
   groups=np.split(columns,np.flatnonzero(np.diff(columns)>8)+1)
   central=[group for group in groups if group[0]<=w//2<=group[-1]]
   if central:columns=central[0]
   left=min(left,int(columns[0]));right=max(right,int(columns[-1]))
  frames+=1
 error=process.stderr.read().decode();code=process.wait()
 if code or error:raise RuntimeError(p.name+': '+error)
 if frames==0:raise RuntimeError('No decoded frames')
 # Add 5% margin on each side, retain the entire original height.
 left=max(0,left-16);right=min(w,right+17)
 return p.name,{'x':int(left*v['width']/w),'width':int((right-left)*v['width']/w),'sourceWidth':v['width'],'sourceHeight':v['height'],'duration':float(metadata['format']['duration']),'decodedFrames':frames,'sourceEdgeFrames':edge_hits,'muted':True,'playbackRate':1,'cropPolicy':'horizontal union of foreground across every frame plus margin; full height retained'}
results=json.loads((ROOT/'content/sign-framing.json').read_text()) if len(sys.argv)>1 else {}
files=[VIDEOS/name for name in sys.argv[1:]] if len(sys.argv)>1 else sorted(VIDEOS.glob('*.mp4'))
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
 for name,result in pool.map(inspect,files):results[name]=result;print(name,result['decodedFrames'],result['width'],flush=True)
(ROOT/'content/sign-framing.json').write_text(json.dumps(results,indent=2)+'\n');(ROOT/'qa').mkdir(exist_ok=True)
(ROOT/'qa/video-decode-report.json').write_text(json.dumps({'clips':len(results),'decodedFrames':sum(x['decodedFrames'] for x in results.values()),'videos':results},indent=2)+'\n')
