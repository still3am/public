import { AlertCircle, RotateCw } from 'lucide-react';
export default function LoadError({message='Couldn’t refresh this page. Check your connection and try again.',onRetry}){
 return <div role="alert" className="pm-retry"><AlertCircle size={22} aria-hidden="true"/><p className="text-sm">{message}</p>{onRetry&&<button type="button" onClick={onRetry} className="inline-flex items-center gap-2 rounded-full border min-h-11 px-4 py-2 text-sm"><RotateCw size={15} aria-hidden="true"/>Retry</button>}</div>;
}
