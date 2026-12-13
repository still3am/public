import GalleryReviews from "./GalleryReviews";
import {useAuth} from '@/lib/AuthContext';
import {suspendAdminMember} from '@/lib/adminData';
import {adminDatabase} from '@/api/base44Client';
import CreatorAccessManager from './CreatorAccessManager';
import {setCreatorAccess} from '@/lib/creatorAccess';
import {reportActionError} from "@/lib/actionError";
import {loadAdminMembers} from "@/lib/adminMembers";
import { useEffect, useState, useRef } from "react";
import { Loader2, Search, Users } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Input } from "@/components/ui/input";
import UserRow from "@/components/admin/UserRow";
import UserCountStat from "@/components/admin/UserCountStat";

export default function UsersManager() {
  const {user:admin}=useAuth();
  const [users, setUsers] = useState(null);
  const [uploadCounts, setUploadCounts] = useState(null);
  const [q, setQ] = useState("");
  const [busyIds,setBusyIds]=useState(new Set());
  const writes=useRef(new Set()),version=useRef(0);
  const [failed,setFailed]=useState(false);

  const load=async()=>{
    const request=++version.current;setFailed(false);
    // Member loading must not wait for optional track statistics or functions.
    base44.entities.Track.aggregate({groupBy:"uploader_id"}).then(groups=>{if(request!==version.current)return;const counts={};(groups?.rows||[]).forEach(row=>{if(row.uploader_id)counts[row.uploader_id]=row.count;});setUploadCounts(counts);}).catch(()=>{});
    try {
      const list = await loadAdminMembers(base44);
      if (request !== version.current) return;
      setUsers(list);
      // Upgrade members who received the badge before it included creator access.
      for (const member of list.filter((row) => row.role !== 'admin' && row.friends_family_badge === true && row.creator_role !== 'artist')) {
        if (request !== version.current || !begin(member.id)) continue;
        try {
          const saved = await setFriendsFamilyRole(member, 'friends_family');
          if (request === version.current) setUsers((rows) => rows.map((row) => row.id === member.id ? saved : row));
        } catch (error) {
          if (request === version.current) reportActionError(error, 'Couldn’t finish updating a Friends & Family member. Refresh users to retry.');
        } finally { finish(member.id); }
      }
    } catch { if (request === version.current) setFailed(true); }
  };
  useEffect(()=>{load();return()=>{version.current++;};},[]);
  const begin=id=>{if(writes.current.has(id))return false;writes.current.add(id);setBusyIds(new Set(writes.current));return true;};
  const finish=id=>{writes.current.delete(id);setBusyIds(new Set(writes.current));};
  const toggleBlock=async user=>{
    if(!begin(user.id))return;
    try{await suspendAdminMember(adminDatabase,user.id,!user.is_blocked);setUsers(previous=>previous.map(row=>row.id===user.id?{...row,is_blocked:!user.is_blocked}:row));}
    catch(error){reportActionError(error,"Couldn’t change this account’s access. Try again.");}finally{finish(user.id);}
  };
  const remove=async user=>{
    if(user.id==='6a5676aa61ea8a51237aa4ef'){reportActionError(new Error('Protected account'),'Use Music protection from the official PUBLIC account first.');return;}
    if(user.id===admin?.id){reportActionError(new Error('Use Profile settings to delete your own account.'),'Use Profile settings to delete your own account.');return;}
    if(writes.current.has(user.id)||!window.confirm(`Delete ${user.display_name||user.full_name||user.email}? This cannot be undone.`)||!begin(user.id))return;
    try{const result=await base44.functions.invoke('deleteMyAccount',{confirmation:'DELETE',user_id:user.id});if(result?.data?.deleted!==true)throw Error('Account deletion was not confirmed.');setUsers(previous=>previous.filter(row=>row.id!==user.id));window.dispatchEvent(new Event('catalog:invalidate'));}
    catch(error){reportActionError(error,"Couldn’t delete this account. Please try again.");}finally{finish(user.id);}
  };

  async function setFriendsFamilyRole(member, type) {
    const response = await base44.functions.invoke('usersByIds', { action: 'set_friends_family_badge', user_id: member.id, creator_role: type });
    const expectedRole = type === 'friends_family' ? 'artist' : type;
    if (response?.data?.friends_family_badge !== (type === 'friends_family') || response?.data?.creator_role !== expectedRole) {
      throw Error('Role change could not be confirmed.');
    }
    window.dispatchEvent(new Event('profiles:changed'));
    return { ...member, ...response.data };
  }
  async function changeCreator(user,type){if(!begin(user.id))return;try{const saved=type==='friends_family'||user.friends_family_badge===true?await setFriendsFamilyRole(user,type):await setCreatorAccess(base44,user,type);setUsers(old=>old.map(row=>row.id===user.id?saved:row));}catch(error){reportActionError(error,"Role change could not be saved.");}finally{finish(user.id);}}
  async function changeGalleryAccess(member){
    if(!begin(member.id))return;
    try{
      const enabled=!member.gallery_uploader;
      const response=await base44.functions.invoke("usersByIds",{action:"set_gallery_uploader",user_id:member.id,enabled});
      if(response?.data?.gallery_uploader!==enabled)throw Error("Role change could not be confirmed.");
      setUsers(old=>old.map(row=>row.id===member.id?{...row,gallery_uploader:enabled}:row));
    }catch(error){reportActionError(error,"Gallery Uploader access could not be saved.");}
    finally{finish(member.id);}
  }
  const term = q.trim().toLowerCase();
  const filtered = (users || []).filter(
    (u) =>
      !term ||
      (u.full_name || "").toLowerCase().includes(term) ||
      (u.display_name || "").toLowerCase().includes(term) ||
      (u.email || "").toLowerCase().includes(term)
  );

  return (
    <div>
      <CreatorAccessManager/>
      <GalleryReviews/>
      {users&&<UserCountStat confirmedCount={users.length}/>}
      <button className="playlist-action text-xs mb-3" onClick={load}>Refresh users</button>
      <div className="relative mb-2">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-foreground/40" />
        <Input
          aria-label="Search registered users"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search users"
          className="pl-9 h-10 rounded-xl"
        />
      </div>

      {failed&&<p role="alert" className="rounded-xl border p-4 text-sm mb-4">Registered members could not load. Your accounts have not been removed. Use Refresh users to retry.</p>}
      {!users?<div className="py-10 text-sm text-muted-foreground">{failed?"Member list unavailable.":<><Loader2 size={18} className="animate-spin inline mr-2"/>Loading registered members…</>}</div>:filtered.length === 0 ? (
        <div className="py-14 text-center text-foreground/50">
          <Users size={26} className="mx-auto mb-2 opacity-40" />
          <p className="text-sm">No users found.</p>
        </div>
      ) : (
        <div>
          {filtered.map((u) => (
            <div key={u.id}><UserRow
              u={u}
              uploads={uploadCounts?uploadCounts[u.id]||0:null}
              busy={busyIds.has(u.id)}
              onCreatorRole={changeCreator}
              onToggleBlock={toggleBlock}
              onDelete={remove}
            />
            <button type="button" className="playlist-action mb-3" disabled={busyIds.has(u.id)} onClick={()=>changeGalleryAccess(u)}>{u.gallery_uploader?"Remove Gallery Uploader access":"Grant Gallery Uploader access"}</button></div>
          ))}
        </div>
      )}
    </div>
  );
}