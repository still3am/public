import React from 'react'
import {createRoot} from 'react-dom/client'
import {AuthProvider,useAuth} from '@/lib/AuthContext'
import {PlayerProvider,usePlayer} from '@/context/PlayerContext'
function Probe(){window.pm=usePlayer();window.auth=useAuth();return <div>{auth.user?.audio_playback_mode}</div>}
createRoot(document.getElementById('root')).render(<AuthProvider><PlayerProvider><Probe/></PlayerProvider></AuthProvider>)
