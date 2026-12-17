export function homeUpdatesPath(person,people,viewerId){
 if(!person?.user_id)return null;
 const post=person.posts.find(item=>!item.seen)||person.posts[0];
 if(!post&&!person.note)return null;
 if(post){const tab=viewerId===person.user_id?'mine':'following';return '/moments?'+new URLSearchParams({view:tab,start:post.id});}
 const ids=[person.user_id,...people.filter(item=>item.user_id!==person.user_id&&(item.posts.length||item.note)).map(item=>item.user_id)].slice(0,40);
 const params=new URLSearchParams({author:person.user_id,recent:'1',people:ids.join(','),updates:'1'});
 const noteOnly=people.filter(row=>row.note&&!row.posts.length&&ids.includes(row.user_id)).map(row=>row.user_id);
 if(noteOnly.length)params.set('notePeople',noteOnly.join(','));
 params.set('kind','note');
 return '/moments?'+params.toString();
}

export function selectedMomentFirst(items,id){
 if(!id)return items;
 const index=items.findIndex(item=>item.id===id);
 return index>0?[items[index],...items.slice(0,index),...items.slice(index+1)]:items;
}

// Same reel list serves Home deep-links and the Moments tabs.
export function mergeUpdateReels(posts,people,{author='',openNote=false,startId=''}={}){
 const moments=posts.map(post=>({key:'moment:'+post.id,kind:'moment',post,time:Date.parse(post.created_date)||0}));
 const notes=people.filter(person=>person.note?.id).map(person=>({key:'note:'+person.user_id+':'+person.note.id,kind:'note',person,time:(Date.parse(person.note.expires_at)||0)-86400000}));
 if(author)return openNote||!moments.length?[...notes,...moments]:[moments[0],...notes,...moments.slice(1)];
 const timeline=[...moments,...notes].sort((a,b)=>b.time-a.time||a.key.localeCompare(b.key));
 const anchor=startId?timeline.findIndex(entry=>entry.kind==='moment'&&entry.post.id===startId):-1;
 return anchor>0?[timeline[anchor],...timeline.slice(0,anchor),...timeline.slice(anchor+1)]:timeline;
}


export function moveInUpdateFeed(index,direction,count,{more=false,nextPerson=null,previousPerson=null}={}){
 const target=index+direction;
 if(target>=0&&target<count)return {kind:'scroll',index:target};
 if(direction>0&&more)return {kind:'load',index:Math.max(0,target)};
 const person=direction>0?nextPerson:previousPerson;
 return person?{kind:'person',person}:{kind:'end'};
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
