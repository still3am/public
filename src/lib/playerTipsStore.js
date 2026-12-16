import {getUserMusicPreferences,saveUserMusicPreferences} from '@/lib/userGenres';
import {createPlayerTips} from './playerTips';
const storage={getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value),removeItem:key=>localStorage.removeItem(key)};
export default createPlayerTips({read:getUserMusicPreferences,write:saveUserMusicPreferences,storage});
