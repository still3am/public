import json, urllib.request, urllib.parse, re, unicodedata, time, sys
from pathlib import Path
base=Path('/tmp/public-genre-audit')
rows=[json.loads(x) for x in (base/'inventory.jsonl').read_text().splitlines()]
def norm(s):
 s=unicodedata.normalize('NFKD',str(s or '').casefold())
 return re.sub(r'[^a-z0-9]+','',s)
def title(s):
 return norm(re.sub(r'\s*[\(\[]\s*(?:feat\.?|ft\.?|with)\s+[^\)\]]*[\)\]]','',s,flags=re.I))
def artist(s):
 return norm(re.split(r'\s*(?:,|\bfeat\.?\s|\bft\.?\s)',s, maxsplit=1, flags=re.I)[0])
genres={'Hip-Hop':'Hip-Hop','Christian & Gospel':'Christian & Gospel','Urbano Latino':'Latin','Hip-Hop/Rap':'Hip-Hop','Rap':'Rap','R&B/Soul':'R&B','Alternative':'Alternative','Pop':'Pop','Latin':'Latin','Urbano latino':'Latin','Rock':'Rock','Dance':'Dance','Electronic':'Electronic','Singer/Songwriter':'Singer/Songwriter','Soundtrack':'Soundtrack','Country':'Country','Reggae':'Reggae','Christian':'Christian & Gospel','Jazz':'Jazz','Folk':'Folk','Soul':'Soul','Latin Pop':'Latin Pop','Música tropical':'Latin','Salsa y Tropical':'Salsa','Música Mexicana':'Regional Mexican','Afrobeats':'Afrobeats','Afro-Beat':'Afrobeat','K-Pop':'K-Pop','J-Pop':'J-Pop','Metal':'Metal','Indie Rock':'Indie','Alternative Rap':'Alternative Hip-Hop','Gospel':'Gospel','Blues':'Blues','Classical':'Classical'}
hits={}
for i in sys.argv[1:]:
 try:
  with urllib.request.urlopen('https://itunes.apple.com/lookup?'+urllib.parse.urlencode({'id':i,'entity':'song','country':'US','limit':200}),timeout=25) as res: data=json.load(res)
  tracks=[x for x in data.get('results',[]) if x.get('kind')=='song' and x.get('primaryGenreName') in genres]
  n=0
  for row in rows:
   for t in tracks:
    if title(row['title'])!=title(t['trackName']) or artist(row['artist'])!=artist(t['artistName']): continue
    dur=row.get('duration_seconds') or 0
    if dur and t.get('trackTimeMillis'):
     if abs(dur-t['trackTimeMillis']/1000)>max(9,min(18,dur*.08)): continue
    elif norm(row.get('album_name')) not in ('','unknownalbum') and norm(row['album_name'])!=norm(t.get('collectionName')): continue
    elif not dur: continue
    rec={'id':row['id'],'title':row['title'],'artist':row['artist'],'old':'Other','new':genres[t['primaryGenreName']],'match':'exact normalized title, primary artist and duration/release','trackId':t['trackId'],'sourceGenre':t['primaryGenreName'],'collectionId':t.get('collectionId'),'lookupId':i}
    hits.setdefault(row['id'],{})[rec['new']]=rec
    n+=1
  print(i,'matches',n,flush=True)
 except Exception as e:
  print(i,type(e).__name__,str(e),flush=True)
  if getattr(e,'code',0) in (403,429): break
 time.sleep(4.5)
proposals=[next(iter(v.values())) for v in hits.values() if len(v)==1]
(base/'proposals.jsonl').write_text(''.join(json.dumps(x,ensure_ascii=False)+'\n' for x in proposals))
print('proposals',len(proposals),'ambiguous',sum(len(v)>1 for v in hits.values()))
