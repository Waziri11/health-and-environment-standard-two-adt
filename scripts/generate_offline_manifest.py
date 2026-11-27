#!/usr/bin/env python3
import json,re
from pathlib import Path
from html.parser import HTMLParser
ROOT=Path(__file__).resolve().parent.parent
files={'content/pages.json','content/toc.json','assets/config.json','content/sign-segments.json','content/sign-framing.json'}
class Links(HTMLParser):
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  for k in ['href','src']:
   value=a.get(k,'').split('?')[0].removeprefix('./')
   if value and not value.startswith(('http:','https:','#','mailto:','tel:')) and (ROOT/value).is_file():files.add(value)
for entry in json.loads((ROOT/'content/pages.json').read_text()):
 files.add(entry['href']);Links().feed((ROOT/entry['href']).read_text())
for p in (ROOT/'content/i18n/en').rglob('*'):
 if p.is_file() and p.suffix in ['.json','.mp3','.mp4']:files.add(p.relative_to(ROOT).as_posix())
for p in (ROOT/'images').glob('*'):
 if p.is_file():files.add(p.relative_to(ROOT).as_posix())
for p in (ROOT/'assets/fonts').glob('*'):
 if p.is_file():files.add(p.relative_to(ROOT).as_posix())
# Follow stylesheets relative to their location, including icon fonts.
for path in list(files):
 if path.endswith('.css'):
  for v in re.findall(r'url\([\"\']?([^\"\')]+)',(ROOT/path).read_text()):
   f=((ROOT/path).parent/v.split('?')[0]).resolve()
   if f.is_file() and f.is_relative_to(ROOT):files.add(f.relative_to(ROOT).as_posix())
(ROOT/'content/offline-files.json').write_text(json.dumps(sorted(files),indent=2)+'\n')
print(f'Offline manifest: {len(files)} resources')
