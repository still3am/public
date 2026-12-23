import AutoRecover from "@/components/AutoRecover";
import { AlertCircle } from 'lucide-react';
export default function LoadError({message='Couldn’t refresh this page. Reconnecting automatically.',onRetry}){
 return <div role="alert" className="pm-retry"><AlertCircle size={22} aria-hidden="true"/><p className="text-sm">{message}</p>{onRetry&&<AutoRecover scope="LoadError.jsx311" run={onRetry}/>}</div>;
}
