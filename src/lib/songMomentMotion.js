// UI-only reaction motion; never changes seek position or playback rate.
export const SONG_MOMENT_FLOAT_MS=1900;
export function crossedSongMomentReactions(items,previous,next,duration){
 if(!previous||!next||previous.key!==next.key||!previous.playing||!next.playing||
    !Number.isFinite(previous.position)||!Number.isFinite(next.position)||!Number.isFinite(duration)||duration<=0)return [];
 const delta=next.position-previous.position;
 // Ignore scrubbing, skips, stalls, backwards movement and track transitions.
 if(delta<=0||delta>2.2)return [];
 const start=previous.position*1000,end=next.position*1000;
 const keys=new Set(),result=[];
 for(const row of items){
  if(row?.kind!=='reaction'||typeof row.emoji!=='string'||!row.emoji||
     !Number.isSafeInteger(row.timestamp_ms)||row.timestamp_ms<0||row.timestamp_ms>=duration*1000||
     !(row.timestamp_ms>start&&row.timestamp_ms<=end||start===0&&row.timestamp_ms===0))continue;
  const key=JSON.stringify([row.bucket_ms,row.emoji]);if(keys.has(key))continue;keys.add(key);
  result.push({timestamp_ms:row.timestamp_ms,emoji:row.emoji});
 }
 return result.sort((a,b)=>a.timestamp_ms-b.timestamp_ms).slice(0,3);
}

// The panel follows the selected timestamp within the actual app viewport,
// including iPad Stage Manager, zoom and the mobile keyboard.
export function layoutSongMomentPopover({point,viewport,view='reactions'}){
 const x0=Number.isFinite(viewport?.left)?viewport.left:0,y0=Number.isFinite(viewport?.top)?viewport.top:0;
 const w=Number.isFinite(viewport?.width)&&viewport.width>0?viewport.width:390,h=Number.isFinite(viewport?.height)&&viewport.height>0?viewport.height:700;
 const full=Number.isFinite(viewport?.layoutHeight)&&viewport.layoutHeight>0?viewport.layoutHeight:y0+h;
 const gutter=Math.min(12,w/8,h/8),gap=14;
 const width=Math.max(1,Math.min(354,w-gutter*2));
 const rawX=Number.isFinite(point?.x)?point.x:x0+w/2;
 const rawY=Number.isFinite(point?.y)?point.y:y0+h/2;
 const left=Math.max(x0+gutter+width/2,Math.min(x0+w-gutter-width/2,rawX));
 const y=Math.max(y0+gutter,Math.min(y0+h-gutter,rawY));
 const above=y-(y0+gutter)-gap,below=y0+h-gutter-y-gap;
 const desired=view==='reactions'?120:view==='emoji'?300:340;
 const placement=Math.max(above,below)<Math.min(120,desired)?'center':above>=desired||above>=below?'above':'below';
 const maxHeight=Math.max(1,Math.min(placement==='center'?h-gutter*2:placement==='above'?above:below,view==='emoji'?320:440));
 return {placement,style:{left,width,maxHeight,...(placement==='above'?{bottom:Math.max(0,full-y+gap)}:placement==='below'?{top:y+gap}:{top:y0+gutter}),'--moment-pointer':Math.max(18,Math.min(width-18,rawX-left+width/2))+'px'}};
}

// The existing PUBLIC reaction dock sits in the visual viewport, rather than
// inside the playback card; its shared arc stays intact in Stage Manager.
export function layoutSongMomentDock(viewport,globe=false){
 const left=Number.isFinite(viewport?.left)?viewport.left:0,top=Number.isFinite(viewport?.top)?viewport.top:0;
 const width=Number.isFinite(viewport?.width)&&viewport.width>0?viewport.width:390,height=Number.isFinite(viewport?.height)&&viewport.height>0?viewport.height:700;
 const layoutWidth=Number.isFinite(viewport?.layoutWidth)?viewport.layoutWidth:left+width,layoutHeight=Number.isFinite(viewport?.layoutHeight)?viewport.layoutHeight:top+height;
 const gutter=Math.min(8,height/8),maxHeight=Math.max(1,height-gutter*2);
 return {left,right:Math.max(0,layoutWidth-left-width),width:Math.min(510,width),maxHeight,...(globe?{top:top+height/2,bottom:'auto'}:{top:'auto',bottom:Math.max(0,layoutHeight-top-height)})};
}
