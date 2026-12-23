import {useEffect,useRef,useState} from "react";
import "./overflow-text.css";
// Every mounted list shares the same two observers. Only visible text is measured.
const labels=new WeakMap();
let viewport, sizes;
function observeLabel(root, line, measure, setVisible) {
  if(typeof ResizeObserver!=="undefined"){
    sizes??=new ResizeObserver(entries=>{
      const pending=new Set(entries.map(entry=>labels.get(entry.target)));
      for(const label of pending)if(label?.active)label.measure();
    });
  }
  const label={measure,active:false,show(active){
    if(active===label.active)return;
    label.active=active;
    if(active){sizes?.observe(root);sizes?.observe(line);measure();}
    else {sizes?.unobserve(root);sizes?.unobserve(line);}
    setVisible(active);
  }};
  labels.set(root,label);labels.set(line,label);
  if(typeof IntersectionObserver!=="undefined"){
    viewport??=new IntersectionObserver(entries=>{
      for(const entry of entries)labels.get(entry.target)?.show(entry.isIntersecting);
    },{rootMargin:"60px 0px"});
    viewport.observe(root);
  }else label.show(true);
  if(!sizes)window.addEventListener("resize",measure);
  return ()=>{
    labels.delete(root);labels.delete(line);
    viewport?.unobserve(root);sizes?.unobserve(root);sizes?.unobserve(line);
    if(!sizes)window.removeEventListener("resize",measure);
  };
}
// The second copy is visual text only: artist links remain a single accessible set.
export default function OverflowText({text="",children=null,className=""}){
 const root=useRef(null),content=useRef(null),[distance,setDistance]=useState(0),[visible,setVisible]=useState(false);
 useEffect(()=>{
  const element=root.current,line=content.current;if(!element||!line)return;
  const measure=()=>{
    const width=line.scrollWidth;
    setDistance(width>element.clientWidth+2?width+28:0);
  };
  return observeLabel(element,line,measure,setVisible);
 },[text]);
 return <span ref={root} title={text} className={"overflow-text "+(distance?"has-overflow ":"")+className} style={{"--text-travel":distance+"px","--text-duration":distance/22+"s","--text-play":visible?"running":"paused"}}><span key={text} className="overflow-text-track"><span ref={content} className="overflow-text-copy">{children||text}</span>{visible&&distance>0&&<span className="overflow-text-copy overflow-text-duplicate" aria-hidden="true">{text}</span>}</span></span>;
}
