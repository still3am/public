const ownerId=/^[A-Za-z0-9_-]{1,100}$/;
const noteId=/^[A-Za-z0-9_:-]{1,130}$/;
export function readHomeNoteAnchor(value){
 if(typeof value!=='string'||value.length>350)return null;
 try{
  const row=JSON.parse(value);
  if(!Array.isArray(row)||row.length!==3)return null;
  const [owner,id,until]=row;
  return typeof owner==='string'&&ownerId.test(owner)&&typeof id==='string'&&noteId.test(id)&&
   typeof until==='string'&&until.length<=40&&Number.isFinite(Date.parse(until))?{owner,id,until}:null;
 }catch{return null;}
}
export function homeUpdatesPath(person,viewerId){
 if(!person?.user_id)return null;
 const posts=person.posts||[];
 const post=posts.find(item=>!item.seen)||posts[0];
 const params=new URLSearchParams({view:viewerId===person.user_id?'mine':'following'});
 if(post){params.set('start',post.id);return '/moments?'+params;}
 const anchor=JSON.stringify([person.user_id,person.note?.id,person.note?.expires_at]);
 if(!readHomeNoteAnchor(anchor))return null;
 params.set('startNote',anchor);
 return '/moments?'+params;
}
export function matchesMomentNoteAnchor(person,anchor){
 return !!anchor&&!!person?.note&&person.user_id===anchor.owner&&
  (!anchor.id||person.note.id===anchor.id&&person.note.expires_at===anchor.until);
}
export function legacyHomeMomentOwner(params){
 const owner=params.get('author');
 return params.has('people')&&params.get('updates')==='1'&&!params.has('note')&&typeof owner==='string'&&ownerId.test(owner)?owner:'';
}

export function selectedMomentFirst(items,id){
 if(!id)return items;
 const index=items.findIndex(item=>item.id===id);
 return index>0?[items[index],...items.slice(0,index),...items.slice(index+1)]:items;
}

// Same reel list serves Home deep-links and the Moments tabs.
export function mergeUpdateReels(posts,people,{author='',openNote=false,startId='',startNote=null}={}){
 const moments=posts.map(post=>({key:'moment:'+post.id,kind:'moment',post,time:Date.parse(post.created_date)||0}));
 const notes=people.filter(person=>person.note?.id).map(person=>({key:'note:'+person.user_id+':'+person.note.id,kind:'note',person,time:(Date.parse(person.note.expires_at)||0)-86400000}));
 if(author)return openNote||!moments.length?[...notes,...moments]:[moments[0],...notes,...moments.slice(1)];
 const timeline=[...moments,...notes].sort((a,b)=>b.time-a.time||a.key.localeCompare(b.key));
 const anchor=startId?timeline.findIndex(entry=>entry.kind==='moment'&&entry.post.id===startId):startNote?timeline.findIndex(entry=>entry.kind==='note'&&matchesMomentNoteAnchor(entry.person,startNote)):-1;
 return anchor>0?[timeline[anchor],...timeline.slice(0,anchor),...timeline.slice(anchor+1)]:timeline;
}


export function moveInUpdateFeed(index,direction,count,{more=false}={}){
 const target=index+direction;
 if(target>=0&&target<count)return {kind:'scroll',index:target};
 if(direction>0&&more)return {kind:'load',index:Math.max(0,target)};
 return {kind:'end'};
}


// Keep the visible reel when an independent read inserts items above it.
export function reconcileReelIndex(previous, next, activeIndex){
 const index=Math.max(0,Math.min(previous.length-1,activeIndex));
 const current=previous[index];
 if(!current)return 0;
 const positions=new Map(next.map((entry,i)=>[entry.key,i]));
 if(positions.has(current.key))return positions.get(current.key);
 for(let distance=1;distance<previous.length;distance++){
  const after=previous[index+distance],before=previous[index-distance];
  if(after&&positions.has(after.key))return positions.get(after.key);
  if(before&&positions.has(before.key))return positions.get(before.key);
 }
 return 0;
}

export const noteMomentPath=(owner,note)=>'/moments?'+new URLSearchParams({author:owner,recent:'1',updates:'1',kind:'note',note:JSON.stringify([note.id,note.expires_at])});
