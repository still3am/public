export const THEME_PALETTES = Object.freeze({
  light: ["Original", "Pearl Blue", "Soft Sage", "Warm Sand", "Lavender", "Rose Quartz", "Sea Glass", "Peach Cream", "Lemon Sorbet", "Ice Blue", "Lilac Mist", "Apricot", "Pistachio", "Cornflower", "Pink Guava", "Mahogany", "Duck Egg Blue", "Royal Purple", "Candy Pink", "Crimson", "Grape", "Silver", "Periwinkle", "Electric Blue", "Pale Peach", "Spearmint", "Mulberry", "Cobalt", "Cherry Red", "Saffron", "Grass Green", "Rust", "Raspberry", "Celadon", "Maroon", "Sapphire", "Yuzu", "Porcelain Blue", "Papaya", "Tea Leaf", "Iris Smoke", "Poppy", "Tamarind", "Chalk Mint", "Arctic Sky", "Kiwi"],
  dark: ["Original", "Midnight Blue", "Deep Forest", "Dark Cocoa", "Black Plum", "Black Cherry", "Deep Teal", "Burnt Amber", "Olive Night", "Storm Slate", "Indigo Ink", "Neon Orchid", "Petrol Blue", "Copper Ember", "Jade Night", "Pine Green", "Electric Lime", "Ultramarine", "Pastel Purple", "Butter", "Seafoam", "Violet", "Fuchsia", "Magenta", "Plum", "Bubblegum Pink", "Pea Green", "Salmon", "Spruce", "Aquamarine", "Aubergine", "Eggshell", "Heather", "Watermelon", "Caramel", "Cerulean", "Malachite", "Gold Leaf", "Glacier", "Chili Oil", "Black Olive", "Blue Steel", "Hot Copper", "Imperial Purple", "Dragon Fruit", "Electric Jade"],
});

export const THEME_PALETTE_KEYS = Object.freeze({
  light: "public-theme-light-palette",
  dark: "public-theme-dark-palette",
});

export function themePaletteKey(mode, accountId) {
  const key = THEME_PALETTE_KEYS[mode];
  return accountId ? key + ":" + accountId : key;
}

export function readThemePalette(mode, storage, accountId) {
  try {
    const value = storage.getItem(themePaletteKey(mode, accountId));
    return THEME_PALETTES[mode].includes(value)||customSets(storage,accountId).some(p=>p.id===value) ? value : "Original";
  } catch {
    return "Original";
  }
}

// Palettes are available to everyone. Older shortcuts still call these helpers.
export function hasPaletteDiscovery(){return true;}
export function claimPaletteDiscovery(){return false;}
export const customKey=uid=>"public:color-sets:v1:"+(uid||"guest");
export const flowKey=uid=>"public:flow-source:v1:"+(uid||"guest");
export function customSets(storage,uid){
 try{
  const list=JSON.parse(storage.getItem(customKey(uid))||"[]");
  return list.filter(p=>/^custom-[a-z0-9-]+$/.test(p?.id)&&typeof p.name==="string"&&Array.isArray(p.colors)&&p.colors.length>=2&&p.colors.length<=5&&p.colors.every(c=>/^#[0-9a-f]{6}$/i.test(c)));
 }catch{return []}
}
export function hexHsl(hex){
 const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
 const high=Math.max(r,g,b),low=Math.min(r,g,b),delta=high-low,light=(high+low)/2;
 const hue=!delta?0:high===r?(g-b)/delta:high===g?2+(b-r)/delta:4+(r-g)/delta;
 return [(360+hue*60)%360,delta?100*delta/(1-Math.abs(2*light-1)):0,light*100];
}
export function hslHex(h,s,l){
 const a=s/100*Math.min(l,100-l);
 return "#"+[0,8,4].map(n=>{
  const k=(n+h/30)%12;
  return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)))/100).toString(16).padStart(2,"0");
 }).join("");
}
// PUBLIC profile appearance is presentation data only. The visitor keeps
// their own device theme and never writes the owner's palette into storage.
export function profilePaletteMode(name) {
  if (!name || name === "Original") return undefined;
  return Object.keys(THEME_PALETTES).find(mode => THEME_PALETTES[mode].includes(name));
}

export function viewedProfilePalette(profile, {viewerId, targetId, active} = {}) {
  if (!active || !targetId || viewerId === targetId) return null;
  // Original is an explicit neutral visitor scope, including loading, unavailable,
  // private, and blocked profiles. Never inherit the visitor's local palette.
  if (profile?.id !== targetId || profile.profile_private === true || profile.visible === false) return "Original";
  return profilePaletteMode(profile.theme_palette) ? profile.theme_palette : "Original";
}

// Native owner-authorized entity path: one presentation field, no integrations,
// service role, visibility changes, or profile creation.
export async function persistProfilePalette(client, ownerId, name, {onlyIfUnset = false, current = () => true} = {}) {
  if (!ownerId || (name !== "Original" && !profilePaletteMode(name)) || !current()) return false;
  const authorized = async () => {
    const account = await client.auth.me();
    return current() && account?.id === ownerId && !account.disabled && !account.is_blocked;
  };
  if (!await authorized()) return false;
  const page = await client.entities.PublicProfile.filter({user_id:ownerId, visible:true}, "-updated_date", 1);
  const row = (Array.isArray(page) ? page : page?.items || [])[0];
  if (!row || row.user_id !== ownerId || row.visible === false || !await authorized()) return false;
  if (row.theme_palette === name || (onlyIfUnset && row.theme_palette !== undefined && row.theme_palette !== null && row.theme_palette !== "")) return true;
  let failure;
  try { await client.entities.PublicProfile.update(row.id, {theme_palette:name}); } catch(error) { failure=error; }
  // Base44 may acknowledge updates while omitting unsupported or unavailable
  // fields. Only clear a pending sync after the real owner row confirms it.
  if (!await authorized()) return false;
  const refreshed = await client.entities.PublicProfile.filter({user_id:ownerId, visible:true}, "-updated_date", 1);
  const confirmed = (Array.isArray(refreshed) ? refreshed : refreshed?.items || [])[0];
  if (!current()) return false;
  if (confirmed?.id !== row.id || confirmed.user_id !== ownerId || confirmed.theme_palette !== name) {
    if (failure) throw failure;
    throw Error("Profile palette was not confirmed");
  }
  return true;
}
