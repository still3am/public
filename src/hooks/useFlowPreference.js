import {useCallback,useEffect,useState} from 'react';
import {useAuth} from '@/lib/AuthContext';
import preferences from '@/lib/flowPreferences';
export default function useFlowPreference(){
 const {user}=useAuth(),uid=user?.id||null;
 const [state,setState]=useState(()=>preferences.snapshot(uid));
 useEffect(()=>{
  const refresh=()=>setState(preferences.snapshot(uid));
  const unsubscribe=preferences.subscribe(refresh);refresh();preferences.load(uid);return unsubscribe;
 },[uid]);
 const setEnabled=useCallback(value=>preferences.set(uid,value),[uid]);
 const retry=useCallback(()=>preferences.refresh(uid),[uid]);
 const current=state.uid===uid?state:preferences.snapshot(uid);
 return {...current,loading:!current.ready,setEnabled,retry};
}
