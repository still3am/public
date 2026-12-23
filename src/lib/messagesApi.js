import { base44 } from '@/api/base44Client';

const statusOf = (error) => Number(error?.response?.status ?? error?.status);
const rowsOf = (result) => (Array.isArray(result) ? result : result?.items || []);
const unavailable = () => Object.assign(new Error('Conversation unavailable.'), { status: 404 });

// Mirrors the server's public profile shape so the page renders identically.
function publicPerson(profile) {
  return {
    id: profile.user_id,
    display_name: profile.display_name || profile.full_name || profile.username || 'PUBLIC listener',
    username: typeof profile.username === 'string' ? profile.username : '',
    avatar_url: profile.avatar_url || '',
    avatar_preset: profile.avatar_preset || '',
    avatar_gif_url: profile.avatar_gif_url || '',
    avatar_video_url: profile.avatar_video_url || '',
    is_public_admin: profile.is_public_admin === true,
    is_artist: profile.is_artist === true,
    creator_role: profile.creator_role,
    friends_family_badge: profile.friends_family_badge === true,
    profile_background_colors: profile.profile_background_colors,
    profile_background_motion: profile.profile_background_motion,
    profile_background_speed: profile.profile_background_speed,
  };
}

function groupRead(chat, uid) {
  try {
    return JSON.parse(chat.group_reads || '{}')[uid] || '1970-01-01';
  } catch {
    return '1970-01-01';
  }
}

function savedReactions(message) {
  let saved = {};
  try {
    const value = JSON.parse(message.reactions || '{}');
    if (value && typeof value === 'object' && !Array.isArray(value)) saved = value;
  } catch {}
  return {
    ...(message.sender_id && message.sender_reaction ? { [message.sender_id]: message.sender_reaction } : {}),
    ...(message.recipient_id && message.recipient_reaction ? { [message.recipient_id]: message.recipient_reaction } : {}),
    ...saved,
  };
}

function withReactions(message) {
  const saved = savedReactions(message);
  return {
    ...message,
    sender_reaction: saved[message.sender_id] ?? message.sender_reaction ?? '',
    recipient_reaction: saved[message.recipient_id] ?? message.recipient_reaction ?? '',
  };
}

const GIF_PATTERN = '^https://media\\.giphy\\.com/media/';

// Read-only fallback used when the server call is refused. Every query below is
// still subject to the entity access rules: conversations are only readable by
// their participants and messages only by their sender or recipients.
async function readConversations(action, data, user) {
  const uid = user.id;
  const { Block, Conversation, Follow, Message, PublicProfile } = base44.entities;
  const blockQuery = { $or: [{ user_id: uid }, { blocked_user_id: uid }] };
  const blocks = [];
  let cursor;
  do {
    const page = await Block.filter(blockQuery, { limit: 500, ...(cursor ? { cursor } : {}) });
    blocks.push(...rowsOf(page));
    if (Array.isArray(page) || !page.has_more) break;
    if (!page.next_cursor || page.next_cursor === cursor) throw unavailable();
    cursor = page.next_cursor;
  } while (cursor);
  const denied = new Set(blocks.map(row => (row.user_id === uid ? row.blocked_user_id : row.user_id)));

  async function peopleFor(ids) {
    const unique = [...new Set(ids.filter(Boolean))];
    if (!unique.length) return new Map();
    const profiles = rowsOf(await PublicProfile.filter({ user_id: { $in: unique }, visible: true }, { sort: '-updated_date', limit: 200 }));
    const map = new Map();
    for (const profile of profiles) {
      if (!map.has(profile.user_id)) map.set(profile.user_id, publicPerson(profile));
    }
    return map;
  }

  if (action === 'inbox') {
    const conversations = rowsOf(await Conversation.filter({ participant_ids: uid, dm_enabled: true }, { sort: '-last_message_at', limit: 100 }));
    const peerOf = (chat) => (chat.participant_ids || []).find(member => member !== uid);
    const visible = conversations.filter(chat => chat.participant_ids?.includes(uid) && (chat.is_group ? !chat.participant_ids.some(id=>denied.has(id)) : (peerOf(chat) && !denied.has(peerOf(chat)))));
    const people = await peopleFor(visible.flatMap(chat => chat.participant_ids || []));
    const unread = visible.length
      ? rowsOf(await Message.filter({ conversation_id: { $in: visible.map(chat => chat.id) }, recipient_id: uid, read: false }, { limit: 500 }))
      : [];
    const unreadChats = new Set(unread.map(message => message.conversation_id));
    return {
      conversations: visible.map(chat => {
        const peer = peerOf(chat);
        const invited = chat.is_group && (chat.invited_ids || []).includes(uid);
        const muted = (chat.muted_ids || []).includes(uid);
        const unreadChat = chat.is_group
          ? !muted && chat.last_sender_id !== uid && Date.parse(chat.last_message_at || '') > Date.parse(groupRead(chat, uid))
          : !muted && unreadChats.has(chat.id);
        return {
          ...chat,
          ...(invited ? { last_message_text: 'Group invitation', background: { type: 'none' } } : {}),
          peer: people.get(peer) || null,
          unread: unreadChat,
          members: chat.is_group ? (chat.participant_ids || []).map(member => people.get(member)).filter(Boolean) : undefined,
        };
      }),
    };
  }

  if (action === 'contacts') {
    const start = Number.isSafeInteger(data.offset) && data.offset >= 0 ? data.offset : 0;
    const followed = rowsOf(await Follow.filter({ follower_id: uid }, '-created_date', 51, start));
    const ids = [...new Set(followed.slice(0, 50).map(follow => follow.following_id))].filter(peer => peer !== uid);
    const people = await peopleFor(ids);
    return {
      people: ids.filter(id => people.has(id) && !denied.has(id)).map(id => {
        const person = people.get(id);
        return { ...person, name: person.display_name };
      }),
      nextOffset: followed.length > 50 ? start + 50 : null,
    };
  }

  if (!['read', 'history', 'shared'].includes(action)) throw unavailable();

  const chat = await Conversation.get(data.id).catch(() => null);
  if (!chat?.dm_enabled || !(chat.participant_ids || []).includes(uid)) throw unavailable();
  const peer = (chat.participant_ids || []).find(member => member !== uid);
  if(chat.participant_ids.some(id=>denied.has(id))) throw unavailable();
  if (!chat.is_group && (!peer || denied.has(peer))) throw unavailable();
  if (chat.is_group && (chat.invited_ids || []).includes(uid)) {
    if (action !== 'read') throw unavailable();
    return { nextCursor: null, chat: { ...chat, background: { type: 'none' }, last_message_text: 'Group invitation', members: [] }, messages: [] };
  }

  const kind = data.kind;
  if (action === 'shared' && !['music', 'gifs', 'photos'].includes(kind)) throw unavailable();
  const query = {
    conversation_id: chat.id,
    ...(action === 'shared'
      ? kind === 'music'
        ? { track_id: { $exists: true, $nin: ['', null] } }
        : kind === 'gifs'
          ? { media_type: 'image', media_url: { $regex: GIF_PATTERN } }
          : { media_type: { $in: ['image', 'video'] }, media_url: { $exists: true, $nin: ['', null], $not: { $regex: GIF_PATTERN } } }
      : {}),
  };
  const page = action === 'read'
    ? await Message.filter(query, { sort: '-created_date', limit: 100 })
    : await Message.filter(query, { sort: '-created_date', limit: action === 'shared' ? 40 : 100, ...(data.cursor ? { cursor: data.cursor } : {}) });
  const messages = rowsOf(page).filter(m=>m.conversation_id===chat.id && !denied.has(m.sender_id) &&
    (m.sender_id===uid || m.recipient_id===uid || (Array.isArray(m.recipient_ids)&&m.recipient_ids.includes(uid)))).reverse();
  const people = await peopleFor([...(chat.participant_ids || []), ...messages.map(message => message.sender_id)]);
  return {
    nextCursor: typeof page?.next_cursor === 'string' ? page.next_cursor : null,
    chat: {
      ...chat,
      peer: people.get(peer) || null,
      members: (chat.participant_ids || []).map(member => people.get(member)).filter(Boolean),
    },
    messages: messages.map(message => withReactions({ ...message, sender: people.get(message.sender_id) || null })),
  };
}

async function checkedRead(action,data,user){
  const result=await readConversations(action,data,user);
  const current=await base44.auth.me();
  if(current?.id!==user.id||current.disabled||current.is_blocked)throw unavailable();
  return result;
}

export async function messagesApi(action, data = {}) {
  if(['contacts','history','shared'].includes(action)){
    const user=await base44.auth.me();
    if(!user?.id||user.disabled||user.is_blocked)throw unavailable();
    return checkedRead(action,data,user);
  }
  try {
    const result = await base44.functions.invoke('messages', { action, ...data });
    if (!result.data || result.data.error) throw Error(result.data?.error || 'Messages are unavailable.');
    return result.data;
  } catch (error) {
    const failure = Object.assign(new Error(error.response?.data?.error || error.message), {
      status: error.response?.status || error.status,
    });
    if (statusOf(failure) === 402 && ['inbox', 'read', 'history', 'shared', 'contacts'].includes(action)) {
      const user = await base44.auth.me().catch(() => null);
      if (user?.id && !user.disabled && !user.is_blocked) {
        return checkedRead(action,data,user);
      }
    }
    if (statusOf(failure) === 402) failure.message = 'Messages are temporarily unavailable. Please try again later.';
    throw failure;
  }
}