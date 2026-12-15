import wordmark from '@/assets/public-wordmark.svg';
import monogram from '@/assets/public-monogram.svg';
import './brand.css';

export const LOGO_URL = wordmark;

// Both files carry their own original artwork. Never stretch the wordmark to fit.
export default function Logo({width, size, color='currentColor', align='middle', label='PUBLIC', compact=false, className=''}) {
  const length=width ?? (size ? (compact ? size : size*930/194) : compact ? 28 : 146);
  const image=compact ? monogram : wordmark;
  return <span className={'pm-brand '+className} role={label?'img':undefined} aria-label={label||undefined} aria-hidden={label?undefined:true}
    style={{width:length,verticalAlign:align,color,aspectRatio:compact?'1':'930 / 194','--mark-image':'url("'+image+'")'}}>
    <img src={image} alt="" draggable={false}/>
  </span>;
}

export function BrandMark({label='PUBLIC'}) {
  return <Logo width="3.68em" align="-.055em" label={label} className="pm-inline-mark"/>;
}

// Only for product-authored strings. Listener names, track titles and visibility labels stay literal.
export function BrandCopy({children}) {
  if(typeof children!=='string')return children;
  return children.split(/(\bPUBLIC\b\.?)/g).map((part,i)=>/^PUBLIC\.?$/.test(part)?<BrandMark key={i}/>:part);
}
