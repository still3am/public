// Short-lived, account-scoped drafts survive page reloads in the current tab.
// They are never published or automatically sent; sign-out clears them.
const specs={idea:{title:120,details:800,category:20,submission_key:36},support:{subject:160,message:5000,email:254,token:72}};
const categories=new Set(['feature','music','improvement','other']);
const key=(type,uid)=>specs[type]&&(uid===''||typeof uid==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(uid))?'public:member-draft:'+type+':'+(uid||'guest'):null;
function normalize(type,input){const result=Object.fromEntries(Object.entries(specs[type]).map(([name,max])=>[name,typeof input?.[name]==='string'?input[name].slice(0,max):'']));if(type==='idea'&&!categories.has(result.category))result.category='feature';return result;}
export function readMemberDraft(type,uid){const k=key(type,uid);if(!k)return {};try{return normalize(type,JSON.parse(sessionStorage.getItem(k)||'{}'));}catch{return normalize(type,{});}}
export function saveMemberDraft(type,uid,input){const k=key(type,uid);if(!k)return;const form=normalize(type,input);try{if(Object.entries(form).some(([name,value])=>!['category','token','submission_key'].includes(name)&&value.trim()))sessionStorage.setItem(k,JSON.stringify(form));else sessionStorage.removeItem(k);}catch{}}
export function clearMemberDraft(type,uid){const k=key(type,uid);if(k)try{sessionStorage.removeItem(k);}catch{}}
export function clearMemberDrafts(){try{for(const k of Object.keys(sessionStorage))if(k.startsWith('public:member-draft:'))sessionStorage.removeItem(k);}catch{}}
