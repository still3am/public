export function homeUpdatesPath(person,people){
 if(!person?.user_id)return null;
 const post=person.posts.find(item=>!item.seen)||person.posts[0];
 if(!post&&!person.note)return null;
 const ids=[person.user_id,...people.filter(item=>item.user_id!==person.user_id&&(item.posts.length||item.note)).map(item=>item.user_id)].slice(0,40);
 const params=new URLSearchParams({author:person.user_id,recent:'1',people:ids.join(','),updates:'1'});
 if(post)params.set('start',post.id);
 else params.set('kind','note');
 return '/moments?'+params.toString();
}

export function selectedMomentFirst(items,id){
 if(!id)return items;
 const index=items.findIndex(item=>item.id===id);
 return index>0?[items[index],...items.slice(0,index),...items.slice(index+1)]:items;
}

// Same reel list serves Home deep-links and the Moments tabs.
export function mergeUpdateReels(posts,people,{author='',openNote=false}={}){
 const moments=posts.map(post=>({key:'moment:'+post.id,kind:'moment',post,time:Date.parse(post.created_date)||0}));
 const notes=people.filter(person=>person.note?.id).map(person=>({key:'note:'+person.user_id+':'+person.note.id,kind:'note',person,time:(Date.parse(person.note.expires_at)||0)-86400000}));
 if(author)return openNote||!moments.length?[...notes,...moments]:[moments[0],...notes,...moments.slice(1)];
 return [...moments,...notes].sort((a,b)=>b.time-a.time||a.key.localeCompare(b.key));
}
