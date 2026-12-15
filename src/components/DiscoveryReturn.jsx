import {useLocation,useNavigate} from 'react-router-dom';
import {ChevronLeft} from 'lucide-react';

export default function DiscoveryReturn(){
  const {state}=useLocation();
  const navigate=useNavigate();
  if(!state?.fromDiscovery)return null;
  return <button type="button" className="pm-discovery-back" onClick={()=>window.history.state?.idx>0?navigate(-1):navigate('/search',{replace:true})}>
    <ChevronLeft size={18} aria-hidden="true"/>Search
  </button>;
}
