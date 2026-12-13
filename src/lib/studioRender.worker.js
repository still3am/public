import {renderTake} from './publicStudio';
self.onmessage=({data})=>{
  try{const buffer=renderTake(data);self.postMessage({buffer},[buffer]);}
  catch{self.postMessage({error:true});}
};
