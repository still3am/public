const id=(kind,value)=>kind+':'+value;

export function homeUpdateEntries(person){
 if(!person)return [];
 const common={userId:person.user_id,author:person.author};
 return [
  ...person.posts.map(post=>({...common,key:id('moment',post.id),kind:'moment',postId:post.id,seen:post.seen})),
  ...(person.note?[{...common,key:id('note',JSON.stringify([person.note.id,person.note.expires_at])),kind:'note',note:person.note}]:[]),
 ];
}

export function homeUpdateDeck(people,personId){
 const index=people.findIndex(person=>person.user_id===personId);
 if(index<0)return {entries:[],start:null};
 const entries=[...people.slice(index),...people.slice(0,index)].flatMap(homeUpdateEntries);
 const own=entries.filter(entry=>entry.userId===personId);
 return {entries,start:(own.find(entry=>entry.kind==='moment'&&!entry.seen)||own[0])?.key??null};
}

export function updateSwipeDirection(start,finish){
 const dx=finish.clientX-start.x,dy=finish.clientY-start.y;
 return Math.abs(dx)>=52&&Math.abs(dx)>Math.abs(dy)*1.35?(dx<0?1:-1):0;
}
