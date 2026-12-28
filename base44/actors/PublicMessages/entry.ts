import {Actor,ActorError} from 'base44:runtime/actors';
// Retired endpoint: old clients are refused. No access to application data.
export default class PublicMessages extends Actor {
 static callable=['request'];
 handleConnect(conn){conn.reject(4003,'This feature has been retired.');}
 async request(){throw new ActorError(410,'This feature has been retired.');}
}
