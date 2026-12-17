export function reelBadgeAppearance(person,coverColors,flowEnabled,active){
 const mode=person.profile_background_mode||'auto';
 const colors=(mode==='off'?[]:mode==='custom'?person.profile_background_colors:coverColors)||[];
 return {
  colors:colors.filter(color=>typeof color==='string'&&/^#[0-9a-f]{6}$/i.test(color)).slice(0,5),
  motion:flowEnabled&&person.profile_background_motion!=='still'?'flow':'still',
  speed:Math.max(.35,Math.min(1.6,Number(person.profile_background_speed)||1)),
  active:!!(active&&flowEnabled),
 };
}
