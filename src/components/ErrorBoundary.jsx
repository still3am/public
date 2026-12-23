import AutoRecover from "@/components/AutoRecover";
import {Component} from 'react';
export default class ErrorBoundary extends Component {
 state={error:false};
 static getDerivedStateFromError(){return {error:true};}
 componentDidCatch(error){console.error('PUBLIC screen error',error);}
 componentDidUpdate(previous){if(this.state.error && previous.resetKey!==this.props.resetKey)this.setState({error:false});}
 render(){
  if(!this.state.error)return this.props.children;
  const page=this.props.scope==="page";
  return <div role="alert" className="max-w-md mx-auto my-8 p-6 rounded-2xl border border-border space-y-4">
   <h1 className="text-xl font-semibold">{page?"This page could not load":"This screen could not load"}</h1>
   <p className="text-sm text-muted-foreground">PUBLIC will try to restore this screen automatically.</p>
   <AutoRecover scope={page?"page":"app"} run={()=>this.setState({error:false})}/>
   <a className="block underline text-sm" href="/support">Contact support</a>
  </div>;
 }
}
