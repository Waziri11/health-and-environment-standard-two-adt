#!/usr/bin/env python3
"""Apply the November accessibility review without altering stable reading-order IDs."""
from pathlib import Path
import json,re
from bs4 import BeautifulSoup
ROOT=Path(__file__).resolve().parent.parent
I=ROOT/'content/i18n/en'
def load(p):return json.loads(p.read_text())
def write(p,x):p.write_text(json.dumps(x,ensure_ascii=False,indent=2)+'\n')
texts=load(I/'texts.json'); glossary=load(I/'glossary.json'); changed={}
def change(k,v):
 if texts.get(k)!=v: changed[k]=v;texts[k]=v
 if k+'_easy_read' in texts and texts[k+'_easy_read']!=v: changed[k+'_easy_read']=v;texts[k+'_easy_read']=v
change('cover_front','Front cover. Health and Environment. Pupil’s Book. Standard Two. Tanzania Institute of Education. The illustration shows pupils caring for a garden and pupils crossing the road at a pedestrian crossing.')
change('pg018_im007','Two people ride bicycles beside a road where cars are travelling. A triangular warning sign with a bicycle symbol warns road users to watch for cyclists.')
change('pg022_im004','Two children walk outside a fenced electrical area. A yellow triangular sign with a lightning bolt warns of electrical danger. They should stay away from the electrical equipment behind the fence.')
change('pg023_im007','A man mops a wet floor while a woman is nearby. A warning sign shows a person slipping. It warns people to keep away from the wet floor so they do not slip and fall.')
# Canonical entries own their aliases. Exact forms win; ambiguous aliases cannot open a different entry.
for duplicate,canonical in [('adherence','adhere'),('dangerous','danger'),('observed','observe'),('precautions','precaution'),('safety signs','safety sign')]:
 if duplicate in glossary and canonical in glossary:
  glossary[canonical]['variations']=list(dict.fromkeys(glossary[canonical]['variations']+glossary.pop(duplicate)['variations']))
new={
 'broom':('A tool with a long handle and a brush or bundle of twigs, used for sweeping.',['broom','brooms']),
 'dustbin':('A container in which rubbish is kept until it is collected or disposed of safely.',['dustbin','dustbins']),
 'dustpan':('A small container with a flat edge used to collect dust and rubbish after sweeping.',['dustpan','dustpans']),
 'hoe':('A tool with a long handle and a metal blade used for digging soil.',['hoe','hoes']),
 'garden shears':('A tool with two blades used for cutting and trimming plants.',['garden shear','garden shears']),
 'grass':('A plant with narrow green leaves that often covers the ground.',['grass','grasses']),
 'flower':('The colourful part of a plant that can develop into seeds or fruit.',['flower','flowers']),
 'soil':('The loose material on the ground in which many plants grow.',['soil']),
 'seed':('The part of a plant from which a new plant can grow.',['seed','seeds']),
 'seedling':('A young plant that has started growing from a seed.',['seedling','seedlings']),
 'germ':('A very small living thing that can cause disease.',['germ','germs']),
 'environment':('The living and non-living things around us.',['environment','environments']),
 'emergency exit':('A way out of a building that people can use quickly when there is danger.',['emergency exit','emergency exits']),
 'electricity':('A form of energy used to power lights and machines. Electrical equipment can be dangerous to touch.',['electricity','electrical']),
 'cyclist':('A person who rides a bicycle.',['cyclist','cyclists']),
 'bicycle warning sign':('A road sign that warns road users to watch for people riding bicycles.',['bicycle warning sign','bicycle warning signs']),
 'pedestrian':('A person who is walking, especially beside or across a road.',['pedestrian','pedestrians']),
 'zebra crossing':('A marked part of a road where people can cross, usually shown by stripes.',['zebra crossing','zebra crossings']),
 'ICT':('Information and communication technology: tools such as computers, phones and radios used to find and share information.',['ICT']),
}
next_gl=max([int(k[2:]) for k in texts if re.fullmatch(r'gl\d+',k)]+[0])+1
for term,(definition,variations) in new.items():
 if term not in glossary:glossary[term]={'word':term,'definition':definition,'variations':variations,'emoji':''}
for term in glossary:
 g=glossary[term];g['emoji']=''
 if term=='soap':g['definition']='A cleaning substance used with water to wash dirt and germs away.'
 if term=='parasite':g['definition']='A living thing that lives in or on another living thing and gets food from it.'
 ident=next((k for k,v in texts.items() if re.fullmatch(r'gl\d+',k) and v.casefold()==g['word'].casefold()),None)
 if not ident:ident=f'gl{next_gl:03}';next_gl+=1
 g['audioId']=ident
 if texts.get(ident)!=g['word']:change(ident,g['word'])
 if texts.get(ident+'_def')!=g['definition']:change(ident+'_def',g['definition'])
# Fixed image references are selected only from an exact, single-subject description.
image_lookup={}
for p in ROOT.glob('*.html'):
 s=BeautifulSoup(p.read_text(),'html.parser')
 for img in s.find_all('img'):
  ident=img.get('data-audio-id') or img.get('data-id')
  if ident:image_lookup[ident]=img.get('src')
for term in ['broom','dustbin','dustpan','hoe','garden shears','rake','watering can','bucket','soap','slasher','machete']:
 if term not in glossary:continue
 pattern=re.compile(r'^(?:a |an |a smiling |a cartoon |a drawing of a )?'+re.escape(term)+r'\b',re.I)
 candidates=[(k,v) for k,v in texts.items() if k in image_lookup and pattern.search(v)]
 if len(candidates)==1:
  k,v=candidates[0];glossary[term].update(image=image_lookup[k],imageAlt=v)
write(I/'texts.json',texts);write(I/'glossary.json',glossary)
write(ROOT/'content/narration-repair-texts.json',changed)
config=load(ROOT/'assets/config.json');config['bundleVersion']='17';write(ROOT/'assets/config.json',config)
pages=load(ROOT/'content/pages.json')
for i,entry in enumerate(pages):
 p=ROOT/entry['href'];s=BeautifulSoup(p.read_text(),'html.parser');c=s.select_one('#content')
 for node in c.select('[data-id]'):
  ident=node['data-id']
  if ident in changed:
   if node.name=='img':node['alt']=changed[ident]
   elif not node.select('input,textarea,select,img,[data-id]'):node.clear();node.append(changed[ident])
 for img in c.find_all('img'):
  ident=img.get('data-audio-id') or img.get('data-id')
  if ident and texts.get(ident):img['alt']=texts[ident]
  if 'alt' not in img.attrs:img['alt']=''
 headings=s.find_all('h1')
 if headings:
  for h in headings[1:]:h.name='h2'
 else:
  h=s.new_tag('h1',attrs={'class':'sr-only'});h.string=('Front cover' if i==0 else 'Back cover' if i==len(pages)-1 else f'Book page {entry.get("page_number",i+1)}');c.insert(0,h)
 h1=s.find('h1')
 if h1 and 'Health and Environment Pupil' in h1.get_text():
  actual=c.find(['h2','h3'])
  title=actual.get_text(' ',strip=True) if actual else 'Activities and pictures'
  h1.string=title+(' — printed page '+str(entry['page_number']) if entry.get('page_number') else '')
 for element in c.select('[role="article"],[role="activity"]'):element.attrs.pop('role',None)
 # Fix the old print layout's collapsed electricity illustration.
 for img in c.select('[data-audio-id="pg022_im004"]'):img['style']='width:100%;min-width:0;'
 for script in s.find_all('script',src=True):
  src=script['src']
  if any(name in src for name in ['base.bundle.local.js','media-playback-independence.js','sign-language-video.js','mobile-sheet-drag.js','source-fidelity.js']):script.decompose()
 for link in s.find_all('link',href=True):
  if any(name in link['href'] for name in ['reader-layout.css','mobile-sheet-drag.css','sign-language-video.css']):link.decompose()
 for node in s.find_all(['script','link']):
  attr='src' if node.name=='script' else 'href'
  if node.get(attr) and ('offline-preloader.js' in node[attr] or 'tailwind_output.css' in node[attr]):node[attr]=re.sub(r'\?v=\d+','?v=17',node[attr])
 if not s.select('link[href*="accessible-reader.css"]'):s.head.append(s.new_tag('link',rel='stylesheet',href='./assets/accessible-reader.css?v=17'))
 if not s.select('script[src*="accessible-reader.js"]'):s.body.append(s.new_tag('script',src='./assets/accessible-reader.js?v=17',defer=''))
 p.write_text(str(s).rstrip()+'\n')
write(ROOT/'content/sign-segments.json',{'version':1,'note':'Object-level cues require fluent sign-language review. Empty mappings deliberately do not claim sentence-level synchronization.','pages':{p['section_id']:{} for p in pages}})
print(f'Repaired {len(pages)} pages; {len(glossary)} canonical glossary terms; {len(changed)} changed narration texts.')
