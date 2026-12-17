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
