// Keep real circles for the shared notification pulse and reduced-motion styles.
export default function MenuDots({size}){
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{overflow:"visible"}}>
   {[4.5,12,19.5].map(x=><circle key={x} cx={x} cy={12} r={1.7}/>)}
 </svg>;
}