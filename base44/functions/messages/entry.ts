import {createClientFromRequest} from 'npm:@base44/sdk';

const rows = page => Array.isArray(page) ? page : page?.items || [];
const fail = (message, status = 400) => { throw Object.assign(new Error(message), {status}); };

function messageReplySnapshot(message) {
  const fields = ['id', 'sender_id', 'recipient_id', 'sender_name', 'text', 'track_id', 'track', 'media_type', 'media_url'];
  return Object.fromEntries(fields.filter(field => typeof message[field] === 'string').map(field => [field, message[field]]));
}

function savedReactions(message) {
  let saved={};
  try {const value=JSON.parse(message.reactions||'{}');if(value&&typeof value==='object'&&!Array.isArray(value))saved=value;}catch{}
  return {...(message.sender_id&&message.sender_reaction?{[message.sender_id]:message.sender_reaction}:{}),...(message.recipient_id&&message.recipient_reaction?{[message.recipient_id]:message.recipient_reaction}:{}),...saved};
}

function reactionFields(message) {
  const saved = savedReactions(message);
  return {
    sender_reaction: saved[message.sender_id] ?? message.sender_reaction ?? '',
    recipient_reaction: saved[message.recipient_id] ?? message.recipient_reaction ?? '',
  };
}

// Compare-and-swap shared group state so two members cannot overwrite each other.
async function changeConversation(db, id, uid, compute, allowInvited = false) {
  const token = crypto.randomUUID();
  for (let attempt = 0; attempt < 6; attempt++) {
    const current = await db.Conversation.get(id);
    if (!current?.dm_enabled || !current.participant_ids?.includes(uid)) fail('Conversation unavailable.', 404);
    if (!allowInvited && current.is_group && current.invited_ids?.includes(uid)) fail('Accept the group invitation first.', 403);
    const patch = await compute(current);
    if(!Object.keys(patch).length)return current;
    const revision = current.group_revision == null
      ? {$or:[{group_revision:{$exists:false}},{group_revision:null}]}
      : {group_revision:current.group_revision};
    await db.Conversation.updateMany({id,...revision}, {$set:{...patch,group_revision:token,group_operations:[...(current.group_operations||[]).slice(-31),token]}});
    const saved = await db.Conversation.get(id);
    if (saved?.group_operations?.includes(token)) return saved;
  }
  fail('The group changed while saving. Please try again.', 409);
}

Deno.serve(async req => {
  try {
    const client = createClientFromRequest(req);
    const user = await client.auth.me();
    if (!user?.id || user.disabled || user.is_blocked) fail('Sign in to use Messages.', 401);
    const {action, id, username, recipientId, offset, text, trackId, accept, requestId, replyId, messageId, lyrics, gifId, emoji, media, typing, background, memberIds, name, photo, memberId, enabled, cursor, kind} = await req.json();
    const db = client.asServiceRole.entities;
    const uid = user.id;
    const blocked = async peer => rows(await db.Block.filter({
      $or:[{user_id:uid,blocked_user_id:peer},{user_id:peer,blocked_user_id:uid}],
    }, '-created_date', 1)).length > 0;

    const peerId = chat => chat.participant_ids.find(member => member !== uid);
    const publicPerson = profile => ({
      id:profile.user_id,
      display_name:profile.display_name||profile.full_name||profile.username||'PUBLIC listener',
      username:typeof profile.username==='string'?profile.username:'',
      avatar_url:profile.avatar_url||'',
      avatar_preset:profile.avatar_preset||'',
      avatar_gif_url:profile.avatar_gif_url||'',
      avatar_video_url:profile.avatar_video_url||'',
      is_public_admin:profile.is_public_admin===true,
      is_artist:profile.is_artist===true,
      creator_role:profile.creator_role,
      friends_family_badge:profile.friends_family_badge===true,
      profile_background_colors:profile.profile_background_colors,
      profile_background_motion:profile.profile_background_motion,
      profile_background_speed:profile.profile_background_speed,
    });

    if (action === 'inbox') {
      const conversations = rows(await db.Conversation.filter({participant_ids:uid, dm_enabled:true}, '-last_message_at', 100));
      const ids = [...new Set(conversations.flatMap(chat=>chat.participant_ids))];
      const [profiles, blocks] = ids.length ? await Promise.all([
        db.PublicProfile.filter({user_id:{$in:ids},visible:true}, '-updated_date', 200),
        db.Block.filter({$or:[{user_id:uid,blocked_user_id:{$in:ids}},{blocked_user_id:uid,user_id:{$in:ids}}]}, '-created_date', 500),
      ]) : [[], []];
      const denied = new Set(rows(blocks).map(row=>row.user_id===uid?row.blocked_user_id:row.user_id));
      const people = new Map();
      for (const profile of rows(profiles)) {
        if (!people.has(profile.user_id)) people.set(profile.user_id,publicPerson(profile));
      }
      const chats = conversations.filter(chat=>chat.is_group || peerId(chat)&&!denied.has(peerId(chat)));
      const unread = chats.length ? rows(await db.Message.filter({
        conversation_id:{$in:chats.map(chat=>chat.id)},recipient_id:uid,read:false,
      }, '-created_date', 500)) : [];
      const unreadChats = new Set(unread.map(message=>message.conversation_id));
      return Response.json({conversations:chats.map(chat=>({...chat,...(chat.is_group&&chat.invited_ids?.includes(uid)?{last_message_text:'Group invitation',background:{type:'none'}}:{}),peer:people.get(peerId(chat))||null,unread:chat.is_group ? !(chat.muted_ids||[]).includes(uid) && chat.last_sender_id!==uid && Date.parse(chat.last_message_at||'')>Date.parse((()=>{try{return JSON.parse(chat.group_reads||'{}')[uid]||'1970-01-01';}catch{return '1970-01-01';}})()) : !(chat.muted_ids||[]).includes(uid)&&unreadChats.has(chat.id),members:chat.is_group?chat.participant_ids.map(member=>people.get(member)).filter(Boolean):undefined}))});
    }

    if (action === 'contacts') {
      const start = Number.isSafeInteger(offset) && offset >= 0 ? offset : 0;
      const followed = rows(await db.Follow.filter({follower_id:uid}, '-created_date', 51, start));
      const ids = [...new Set(followed.slice(0,50).map(follow=>follow.following_id))].filter(peer=>peer!==uid);
      const profiles = ids.length ? rows(await db.PublicProfile.filter({user_id:{$in:ids},visible:true}, '-updated_date', 100)) : [];
      const blocks = ids.length ? rows(await db.Block.filter({
        $or:[{user_id:uid,blocked_user_id:{$in:ids}},{blocked_user_id:uid,user_id:{$in:ids}}],
      }, '-created_date', 500)) : [];
      const denied = new Set(blocks.map(row=>row.user_id===uid?row.blocked_user_id:row.user_id));
      const byId = new Map(profiles.map(profile=>[profile.user_id,profile]));
      const people = ids.filter(peer=>byId.has(peer)&&!denied.has(peer)).map(peer=>{
        const profile = byId.get(peer);
        const person = publicPerson(profile);
        return {...person,name:person.display_name};
      });
      return Response.json({people,nextOffset:followed.length>50?start+50:null});
    }

    if (action === 'start') {
      const target = typeof recipientId === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(recipientId)
        ? {user_id:recipientId}
        : typeof username === 'string' && /^[a-z0-9_]{3,24}$/.test(username) ? {username} : null;
      if (!target) fail('Choose someone to message.');
      const peer = rows(await db.PublicProfile.filter({...target,visible:true}, '-updated_date', 1))[0];
      if (!peer?.user_id || peer.user_id === uid || await blocked(peer.user_id)) fail('This person is unavailable.', 404);
      const participants = [uid,peer.user_id].sort();
      const pair = participants.join(':');
      const existing = rows(await db.Conversation.filter({dm_key:pair,dm_enabled:true}, 'created_date', 1))[0];
      if (existing) return Response.json({id:existing.id});
      const follows = await Promise.all([
        db.Follow.filter({follower_id:uid,following_id:peer.user_id}, '-created_date', 1),
        db.Follow.filter({follower_id:peer.user_id,following_id:uid}, '-created_date', 1),
      ]);
      const chat = await db.Conversation.create({
        dm_enabled:true, dm_key:pair, participant_ids:participants,
        participant_names:participants.map(member => member === uid ? user.display_name || user.username || 'PUBLIC listener' : peer.display_name || peer.username),
        dm_requester:uid, dm_status:peer.profile_private!==true && follows.every(page => rows(page).length) ? 'accepted' : 'pending',
      });
      return Response.json({id:chat.id});
    }

    if (action === 'create_group') {
      if(requestId!==undefined&&(typeof requestId!=='string'||!/^[a-f0-9-]{36}$/i.test(requestId)))fail('Invalid group request.');
      const groupKey=requestId?'group:'+uid+':'+requestId:null;
      if(groupKey){const existing=rows(await db.Conversation.filter({dm_key:groupKey,is_group:true},'created_date',1))[0];if(existing&&existing.participant_ids.includes(uid))return Response.json({id:existing.id});}

      if (!Array.isArray(memberIds) || memberIds.length<2 || memberIds.length>19 || new Set(memberIds).size!==memberIds.length || memberIds.some(member=>typeof member!=='string'||member===uid||!/^[a-zA-Z0-9_-]{1,100}$/.test(member))) fail('Choose 2 to 19 people.');
      const groupName = typeof name==='string'?name.trim():'';
      if (!groupName || groupName.length>80) fail('Give your group a name up to 80 characters.');
      const profiles=rows(await db.PublicProfile.filter({user_id:{$in:memberIds},visible:true},'-updated_date',100));
      const byId=new Map(profiles.map(profile=>[profile.user_id,profile]));
      const invited=[];
      for(const member of memberIds){
        if(!byId.has(member)||await blocked(member)) fail('One of these people is unavailable.');
        const follows=await Promise.all([db.Follow.filter({follower_id:uid,following_id:member},'-created_date',1),db.Follow.filter({follower_id:member,following_id:uid},'-created_date',1)]);
        if(byId.get(member).profile_private===true || !follows.every(page=>rows(page).length)) invited.push(member);
      }
      const chat=await db.Conversation.create({dm_enabled:true,...(groupKey?{dm_key:groupKey}:{}),is_group:true,group_name:groupName,participant_ids:[uid,...memberIds],participant_names:[user.display_name||user.full_name||'PUBLIC listener',...memberIds.map(member=>byId.get(member).display_name||'PUBLIC listener')],admin_ids:[uid],invited_ids:invited,dm_status:'accepted',dm_requester:uid,last_message_at:new Date().toISOString(),last_message_text:'Group created',last_sender_id:uid});
      return Response.json({id:chat.id});
    }

    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) fail('Choose a conversation.');
    const chat = await db.Conversation.get(id);
    if (!chat?.dm_enabled || !chat.participant_ids.includes(uid)) fail('Conversation unavailable.', 404);
    const peer = chat.participant_ids.find(member => member !== uid);
    if (!chat.is_group && (!peer || await blocked(peer))) fail('Conversation unavailable.', 404);
    const invited=(chat.invited_ids||[]).includes(uid);
    const activeIds=chat.participant_ids.filter(member=>!(chat.invited_ids||[]).includes(member));
    if(chat.is_group && action==='group_respond'){
      if(typeof accept!=='boolean')fail('Choose accept or decline.');
      await changeConversation(db,id,uid,current=>{
        if(!(current.invited_ids||[]).includes(uid)) {if(accept)return {};fail('No pending invitation.');}
        const active=current.participant_ids.filter(member=>!(current.invited_ids||[]).includes(member));
        return {invited_ids:(current.invited_ids||[]).filter(member=>member!==uid),...(accept&&!active.length?{admin_ids:[uid]}:{}),...(!accept?{participant_ids:current.participant_ids.filter(member=>member!==uid),participant_names:current.participant_names.filter((_,i)=>current.participant_ids[i]!==uid)}:{})};
      },true);
      return Response.json({ok:true});
    }
    if(chat.is_group&&invited){
      if(action==='read')return Response.json({chat:{...chat,background:{type:'none'},last_message_text:'Group invitation',members:[]},messages:[]});
      fail('Accept the group invitation first.',403);
    }
    if(chat.is_group && action==='group_update'){
      const patch={};
      if(name!==undefined){if(typeof name!=='string'||!name.trim()||name.trim().length>80)fail('Choose a group name up to 80 characters.');patch.group_name=name.trim();}
      if(photo!==undefined){if(typeof photo!=='string'||photo.length>4096||photo && !/^https:\/\/media\.base44\.com\//.test(photo))fail('Upload a valid group photo.');patch.group_photo=photo;}
      if(!Object.keys(patch).length)fail('Choose something to change.');
      await changeConversation(db,id,uid,()=>patch);return Response.json({ok:true});
    }
    if(action==='mute'||chat.is_group&&action==='group_mute'){
      if(typeof enabled!=='boolean')fail('Choose a notification setting.');
      await changeConversation(db,id,uid,current=>({muted_ids:[...(current.muted_ids||[]).filter(member=>member!==uid),...(enabled?[uid]:[])]}));return Response.json({ok:true});
    }
    if(chat.is_group && ['group_leave','group_remove','group_admin','group_invite'].includes(action)){
      const target=action==='group_leave'?uid:memberId;
      if(typeof target!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(target))fail('Choose a member.');
      let profile;
      if(action==='group_invite'){
        profile=rows(await db.PublicProfile.filter({user_id:target,visible:true},'-updated_date',1))[0];
        if(!profile||target===uid||await blocked(target))fail('This person is unavailable.');
      }
      await changeConversation(db,id,uid,current=>{
        const admins=current.admin_ids||[];
        const pending=current.invited_ids||[];
        const active=current.participant_ids.filter(member=>!pending.includes(member));
        if(action!=='group_leave'&&!admins.includes(uid))fail('Only group admins can manage members.',403);
        if(action==='group_invite'){
          if(current.participant_ids.includes(target))return {};
          if(current.participant_ids.length>=20)fail('This group is full.');
          return {participant_ids:[...current.participant_ids,target],participant_names:[...current.participant_names,profile.display_name||'PUBLIC listener'],invited_ids:[...pending,target]};
        }
        if(action==='group_admin'){
          if(!active.includes(target))fail('Choose an active member.');
          return {admin_ids:[...new Set([...admins,target])]};
        }
        if(!current.participant_ids.includes(target))return {};
        const remaining=current.participant_ids.filter(member=>member!==target);
        const nextAdmins=admins.filter(member=>member!==target);
        if(!nextAdmins.length){const next=remaining.find(member=>!pending.includes(member));if(next)nextAdmins.push(next);}
        return {participant_ids:remaining,participant_names:current.participant_names.filter((_,i)=>current.participant_ids[i]!==target),admin_ids:nextAdmins,invited_ids:pending.filter(member=>member!==target),muted_ids:(current.muted_ids||[]).filter(member=>member!==target)};
      });
      return Response.json({ok:true});
    }

    if (action === 'set_background') {
      if (!background || typeof background !== 'object' || Array.isArray(background) ||
          Object.keys(background).some(key => !['type','value'].includes(key))) fail('Choose a valid conversation background.');
      const presetIds = new Set(['sky','water','aurora','dawn','sunset','dusk','flow']);
      const valid = background.type === 'none' && background.value === undefined ||
        background.type === 'preset' && presetIds.has(background.value) ||
        background.type === 'color' && typeof background.value === 'string' && /^#[0-9a-f]{6}$/i.test(background.value);
      let palette, video;
      if (background.type === 'gradient' && typeof background.value === 'string' && background.value.length <= 1024) {
        try { palette = JSON.parse(background.value); } catch {}
      }
      const validGradient = background.type === 'gradient' && palette && Array.isArray(palette.colors) &&
        palette.colors.length >= 1 && palette.colors.length <= 5 &&
        palette.colors.every(color => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) &&
        ['flow','still'].includes(palette.motion) && Number.isFinite(palette.speed) && palette.speed >= 0.35 && palette.speed <= 1.6;
      if (background.type === 'video' && typeof background.value === 'string' && background.value.length <= 4096) {
        try { video = JSON.parse(background.value); } catch {}
      }
      const videoHost = url => {
        try {
          const parsed = new URL(url);
          return parsed.protocol === 'https:' && ['svs.gsfc.nasa.gov','media.base44.com'].includes(parsed.hostname) &&
            !parsed.username && !parsed.password;
        } catch { return false; }
      };
      const validVideo = background.type === 'video' && video && videoHost(video.src) &&
        (video.poster === undefined || videoHost(video.poster)) &&
        (video.title === undefined || (typeof video.title === 'string' && video.title.length <= 80));
      let photoUrl;
      if (background.type === 'photo' && typeof background.value === 'string' && background.value.length <= 4096) {
        try { photoUrl = new URL(background.value); } catch {}
      }
      const localGalleryAsset = typeof background.value === 'string' &&
        /^\/(?:avatars|banners)\/[a-zA-Z0-9._-]+$/.test(background.value);
      const validPhoto = localGalleryAsset || photoUrl?.protocol === 'https:' &&
        (photoUrl.hostname === 'media.base44.com' || photoUrl.hostname === 'giphy.com' || photoUrl.hostname.endsWith('.giphy.com')) &&
        !photoUrl.username && !photoUrl.password;
      if (!valid && !validGradient && !validVideo && !validPhoto) fail('Choose a valid conversation background.');
      await changeConversation(db,id,uid,()=>({background}));
      const saved = await db.Conversation.get(id);
      if (!saved || saved.id !== id || saved.background?.type !== background.type ||
          (background.type !== 'none' && saved.background?.value !== background.value)) fail('Background could not be saved. Please try again.', 503);
      return Response.json({ok:true, background:saved.background});
    }

    if (action === 'typing') {
      const active = typing === true;
      const matches = rows(await db.MessageTyping.filter({conversation_id:id,user_id:uid}, '-updated_date', 1));
      const record = matches[0];
      const updatedAt = new Date().toISOString();
      if (record) await db.MessageTyping.update(record.id,{typing:active,updated_at:updatedAt});
      else await db.MessageTyping.create({conversation_id:id,user_id:uid,typing:active,updated_at:updatedAt});
      return Response.json({ok:true});
    }

    if (action === 'typing_status') {
      const otherIds = chat.is_group ? activeIds.filter(member => member !== uid) : [peer];
      const records = rows(await db.MessageTyping.filter({
        conversation_id: id,
        user_id: { $in: otherIds },
      }, '-updated_at', 100));
      const latestByPerson = new Map();
      for (const record of records) {
        if (!latestByPerson.has(record.user_id)) latestByPerson.set(record.user_id, record);
      }
      const now = Date.now();
      const typingIds = otherIds.filter(member => {
        const record = latestByPerson.get(member);
        const updatedAt = Date.parse(record?.updated_at || '');
        return record?.typing === true && Number.isFinite(updatedAt) && now - updatedAt < 5000 && updatedAt <= now + 1000;
      });
      const profiles = typingIds.length ? rows(await db.PublicProfile.filter({
        user_id: { $in: typingIds }, visible: true,
      }, '-updated_date', 100)) : [];
      const byId = new Map();
      for (const profile of profiles) {
        if (!byId.has(profile.user_id)) byId.set(profile.user_id, publicPerson(profile));
      }
      const people = typingIds.map(member => byId.get(member) || {
        id: member,
        display_name: chat.participant_names?.[chat.participant_ids.indexOf(member)] || 'PUBLIC listener',
      });
      return Response.json({ typing: people.length > 0, people });
    }

    if (action === 'open_media') {
      if (typeof messageId !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(messageId)) fail('Choose an attachment.');
      const item = rows(await db.Message.filter({id:messageId,conversation_id:id}, '-created_date', 1))[0];
      if (!item || item.id!==messageId || item.conversation_id!==id || (!chat.is_group && ![item.sender_id,item.recipient_id].includes(uid)) ||
          !['image','video'].includes(item.media_type) || !item.media_url || /^https?:/i.test(item.media_url)) fail('Attachment unavailable.',404);
      const signed = await client.asServiceRole.integrations.Core.CreateFileSignedUrl({file_uri:item.media_url,expires_in:900});
      if (!signed?.signed_url?.startsWith('https://')) fail('Attachment could not open. Try again.',503);
      return Response.json({url:signed.signed_url});
    }

    if (action === 'react') {
      if (typeof messageId !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(messageId)) fail('Choose a message.');
      if (emoji !== '' && !["❤️","👍","👎","😂","‼️","❓","🔥"].includes(emoji)) fail('Choose a reaction.');
      const findMessage = async () => {
        try {
          return rows(await db.Message.filter({conversation_id:id,id:messageId}, '-created_date', 1))
            .find(message=>message.id===messageId&&message.conversation_id===id);
        } catch (error) {
          console.error('Message reaction lookup failed', {status:error?.response?.status ?? error?.status ?? null});
          fail('Could not load this message for a reaction. Please try again.',503);
        }
      };
      const source = await findMessage();
      if (!source || source.conversation_id !== id || (!chat.is_group && source.sender_id !== uid && source.recipient_id !== uid)) fail('Message unavailable.',404);
      let current = source;
      for (let attempt=0; attempt<6; attempt++) {
        const reactions = {...savedReactions(current), [uid]:emoji};
        const match = current.reactions == null
          ? {$or:[{reactions:{$exists:false}},{reactions:null}]}
          : {reactions:current.reactions};
        try {
          await db.Message.updateMany({id:source.id,conversation_id:id,...match},{
            $set:{reactions:JSON.stringify(reactions)},
          });

        } catch (error) {
          console.error('Message reaction write failed', {status:error?.response?.status ?? error?.status ?? null});
          fail('Could not save the reaction. Please try again.',503);
        }
        current = await findMessage();
        if (!current || current.conversation_id !== id) fail('Message unavailable.',404);
        if (savedReactions(current)[uid] === emoji) {
          return Response.json({ok:true,messageId:source.id,...reactionFields(current),reactions:current.reactions});
        }
      }
      fail('Reaction could not be confirmed. Try again.',503);
    }

    if (action === 'delete_message') {
      if (typeof messageId !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(messageId)) fail('Choose a message.');
      const source = rows(await db.Message.filter({id:messageId,conversation_id:id}, '-created_date', 1))[0];
      if (source && source.sender_id !== uid) fail('You can only delete messages you sent.',403);
      if (source) await db.Message.delete(source.id);
      const latest = rows(await db.Message.filter({conversation_id:id}, '-created_date', 1))[0];
      await db.Conversation.update(id,{
        last_message_text:latest?.text || (latest?.track_id ? 'Shared a song' : latest?.media_type==='video' ? 'Sent a video' : latest?.media_type==='image' ? (latest.media_url?.startsWith('https://media.giphy.com/')?'Sent a GIF':'Sent a photo') : ''),
        last_message_at:latest?.created_date || null,
        last_sender_id:latest?.sender_id || '',
      });
      return Response.json({ok:true});
    }

    if (action === 'read' || action === 'history' || action==='shared') {
      if(action==='history'&&(typeof cursor!=='string'||!cursor||cursor.length>8192))fail('Choose a valid history page.');
      if(action==='shared'&&(!['photos','gifs','music'].includes(kind)||cursor!=null&&(typeof cursor!=='string'||!cursor||cursor.length>8192)))fail('Choose a valid shared-items page.');
      const gifPattern='^https://media\\.giphy\\.com/media/';
      const query={conversation_id:id,...(action==='shared'?kind==='music'?{track_id:{$exists:true,$nin:['',null]}}:kind==='gifs'?{media_type:'image',media_url:{$regex:gifPattern}}:{media_type:{$in:['image','video']},media_url:{$exists:true,$nin:['',null],$not:{$regex:gifPattern}}}:{})};
      const limit=action==='shared'?40:100;
      const page=await db.Message.filter(query,cursor&&action!=='read'?{cursor,limit}:{sort:'-created_date',limit});
      const messages=rows(page);
      if(messages.some(message=>message.conversation_id!==id))fail('This history page belongs to another conversation.',403);
      if(action==='shared'&&messages.some(message=>kind==='music'?!message.track_id:kind==='gifs'?!/^https:\/\/media\.giphy\.com\/media\//.test(message.media_url||''):!['image','video'].includes(message.media_type)||!message.media_url||/^https:\/\/media\.giphy\.com\/media\//.test(message.media_url)))fail('This page belongs to another attachment category.',403);
      const replyIds = [...new Set(messages.map(message => message.reply_to_id).filter(Boolean))];
      const originals = replyIds.length ? rows(await db.Message.filter({
        conversation_id: id, id: { $in: replyIds },
      }, '-created_date', 100)) : [];
      const originalsById = new Map(originals.map(original => [original.id, original]));
      for (const message of messages) {
        if (!message.reply_preview) continue;
        try {
          const preview = JSON.parse(message.reply_preview);
          const original = originalsById.get(message.reply_to_id);
          if (original && !preview.message) {
            message.reply_preview = JSON.stringify({ ...preview, message: messageReplySnapshot(original) });
          }
        } catch { /* Older text-only replies remain readable. */ }
      }
      const nextCursor=typeof page?.next_cursor==='string'?page.next_cursor:null;
      const profileIds=[...new Set([...chat.participant_ids,...messages.map(message=>message.sender_id)].filter(Boolean))];
      const profiles=await db.PublicProfile.filter({user_id:{$in:profileIds},visible:true}, '-updated_date', 200);
      const people=new Map();
      for(const profile of rows(profiles)){if(!people.has(profile.user_id))people.set(profile.user_id,publicPerson(profile));}
      const profile=people.get(peer);
      const unreadIds = messages.filter(message=>message.recipient_id===uid&&!message.read).map(message=>message.id);
      if (action==='read'&&unreadIds.length) await db.Message.updateMany({id:{$in:unreadIds},recipient_id:uid,read:false},{$set:{read:true}});
      if(action==='read'&&chat.is_group){const readAt=messages[0]?.created_date||chat.last_message_at||new Date().toISOString();await changeConversation(db,id,uid,current=>{let reads={};try{reads=JSON.parse(current.group_reads||'{}');}catch{}if(Date.parse(reads[uid]||'')>=Date.parse(readAt))return {};return {group_reads:JSON.stringify({...reads,[uid]:Date.parse(reads[uid]||'')>Date.parse(readAt)?reads[uid]:readAt})};});}
      return Response.json({nextCursor,chat:{...chat,peer:profile||null,members:chat.participant_ids.map(member=>people.get(member)).filter(Boolean)},messages:messages.reverse().map(message=>({...message,sender:people.get(message.sender_id)||null,...reactionFields(message)}))});
    }
    if (action === 'respond' && chat.dm_status === 'pending' && chat.dm_requester !== uid && typeof accept === 'boolean') {
      await db.Conversation.update(id,{dm_status:accept?'accepted':'declined'});
      return Response.json({ok:true});
    }
    if (action !== 'send' || typeof text !== 'string' || (!text.trim() && !trackId && !gifId && !media) || text.length > 2000) fail('Write a message or add an attachment.');
    if(gifId && (typeof gifId!=='string'||!/^[a-zA-Z0-9]{1,64}$/.test(gifId)))fail('Choose a valid GIF.');
    if (media && (gifId || !['image','video'].includes(media.type) || typeof media.uri!=='string' ||
        !media.uri.trim() || media.uri.length>2048 || /^[a-z][a-z0-9+.-]*:/i.test(media.uri))) fail('Choose a valid photo or video.');
    const gifUrl=gifId?'https://media.giphy.com/media/'+gifId+'/giphy.gif':'';
    if (trackId && (typeof trackId !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(trackId))) fail('Choose a valid song.');
    if (requestId !== undefined && (typeof requestId !== 'string' || !/^[a-f0-9-]{36}$/i.test(requestId))) fail('Invalid message request.');
    if (replyId && (typeof replyId !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(replyId))) fail('Choose a valid message to reply to.');
    let lyricCard = null;
    if (lyrics != null) {
      if (!trackId || !Array.isArray(lyrics.lines) || lyrics.lines.length < 1 || lyrics.lines.length > 4 ||
          lyrics.lines.some(line=>typeof line!=='string'||!line.trim()||/[\r\n]/.test(line)) ||
          lyrics.lines.join('\n').length > 400 ||
          (lyrics.startMs != null && (!Number.isSafeInteger(lyrics.startMs)||lyrics.startMs<0||lyrics.startMs>36000000))) fail('Choose up to four lyric lines.');
      lyricCard = {lines:lyrics.lines.map(line=>line.trim()),startMs:lyrics.startMs??null,...(lyrics.animated===true?{animated:true}:{})};
    }
    const previous = requestId ? rows(await db.Message.filter({
      conversation_id:id,sender_id:uid,send_request_id:requestId,
    }, '-created_date', 1))[0] : null;
    if (previous && (previous.text !== text.trim() || (previous.track_id||"") !== (trackId||"") || (previous.reply_to_id||"") !== (replyId||"") || (gifUrl && previous.media_url!==gifUrl) || (!gifUrl && previous.media_type==="image" && previous.media_url?.startsWith("https://media.giphy.com/media/")))) fail('This request already sent a different message.',409);
    if (previous && (media ? previous.media_url!==media.uri || previous.media_type!==media.type : previous.media_url && !/^https?:/i.test(previous.media_url))) fail('This request already sent a different attachment.',409);
    if(previous){
      let previousLyrics = null;
      try{previousLyrics = JSON.parse(previous.track)?.lyrics??null;}catch{}
      if(JSON.stringify(previousLyrics)!==JSON.stringify(lyricCard))fail('This request already sent a different lyric card.',409);
    }
    if (!previous) {
      if (chat.dm_status !== 'accepted' && (chat.dm_status !== 'pending' || chat.dm_requester !== uid)) fail('This conversation is awaiting approval.',403);
      if (chat.dm_status === 'pending' && rows(await db.Message.filter({conversation_id:id}, '-created_date', 1)).length) fail('Wait for this person to accept your request.',403);
      const recent = rows(await db.Message.filter({sender_id:uid,created_date:{$gte:new Date(Date.now()-60000).toISOString()}}, '-created_date', 25));
      if (recent.length >= 25) fail('Give it a moment before sending again.',429);
      let quote = {};
      if (replyId) {
        const source = rows(await db.Message.filter({id:replyId,conversation_id:id}, '-created_date', 1))[0];
        if (!source) fail('That message is unavailable.',404);
        const senderIndex = chat.participant_ids.indexOf(source.sender_id);
        quote = {
          reply_to_id:source.id,
          reply_preview:JSON.stringify({
            message:messageReplySnapshot(source),
            sender_name:source.sender_name||chat.participant_names?.[senderIndex]||'PUBLIC listener',
            text:(source.text || (source.track_id ? 'Shared music' :
              source.media_type === 'video' ? 'Sent a video' :
              source.media_type === 'image' ? (/^https:\/\/media\.giphy\.com\/media\//.test(source.media_url || '') ? 'Sent a GIF' : 'Sent a photo') :
              'Message')).slice(0,180),
          }),
        };
      }
      let attachment = {};
      if (trackId) {
        const song = rows(await db.Track.filter({id:trackId,is_published:true,approval_status:'approved'}, '-created_date', 1))[0];
        if (!song || (song.uploader_id && await blocked(song.uploader_id))) fail('This song is unavailable.',404);
        if(lyricCard?.startMs!=null && song.duration_seconds>0 && lyricCard.startMs>=song.duration_seconds*1000)fail("This lyric timestamp is outside the song.");
        attachment = {track_id:song.id,track:JSON.stringify({title:song.title,artist:song.artist||song.uploader_name,cover_art_url:song.cover_art_url, ...(lyricCard?{lyrics:lyricCard}:{})})};
      }
      if(gifUrl){
        const key=Deno.env.get('GIPHY_API_KEY');
        if(!key)fail('GIFs are temporarily unavailable.',503);
        const response=await fetch('https://api.giphy.com/v1/gifs/'+gifId+'?'+new URLSearchParams({api_key:key}),{signal:AbortSignal.timeout(5000)});
        if(!response.ok)fail('Could not verify this GIF. Try again.',503);
        const {data}=await response.json();
        if(data?.id!==gifId||data?.rating!=='g')fail('Choose a different GIF.',422);
        Object.assign(attachment,{media_type:'image',media_url:gifUrl});
      }
      if (media) {
        const signed = await client.integrations.Core.CreateFileSignedUrl({file_uri:media.uri,expires_in:60});
        if (!signed?.signed_url?.startsWith('https://')) fail('Could not verify this attachment.',422);
        Object.assign(attachment,{media_type:media.type,media_url:media.uri});
      }
      let recipients=activeIds;
      if(chat.is_group){
        const current=await db.Conversation.get(id);
        if(!current?.participant_ids?.includes(uid)||current.invited_ids?.includes(uid))fail('You are no longer an active member of this group.',403);
        recipients=current.participant_ids.filter(member=>!current.invited_ids?.includes(member));
      }
      await db.Message.create({conversation_id:id,sender_id:uid,recipient_id:chat.is_group?'':peer,recipient_ids:chat.is_group?recipients:[],sender_name:user.display_name||user.full_name||'PUBLIC listener',sender_avatar_url:user.avatar_url||'',text:text.trim(),...attachment,...quote,...(requestId?{send_request_id:requestId}:{})});
    }
    const latest = rows(await db.Message.filter({conversation_id:id}, '-created_date', 1))[0];
    if (latest) await db.Conversation.update(id,{
      last_message_text:latest.text || (latest.track_id ? "Shared a song" : latest.media_type==="video" ? "Sent a video" : latest.media_type==="image" ? (latest.media_url?.startsWith("https://media.giphy.com/")?"Sent a GIF":"Sent a photo") : ""),last_message_at:latest.created_date||new Date().toISOString(),last_sender_id:latest.sender_id,
    });
    return Response.json({ok:true});
  } catch (error) {
    const status = Number(error.status || error.response?.status) || 500;
    return Response.json({error:status < 500 ? error.message : 'Messages are temporarily unavailable.'},{status});
  }
});
