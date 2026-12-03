import {useEffect, useMemo, useState} from 'react';
import {useSafety} from '@/context/SafetyContext';
import {getPublishedTracks} from '@/lib/catalogCache';
import {linkedAlbumRecords} from '@/lib/albumData';
import {buildRecap} from '@/lib/recapModel';
import {recapMix} from '@/lib/recapPresentation';
import {useRecapHistory} from './useRecapHistory';

export function useRecapData(uid, selection, includeAlbums = false) {
  const {blocked} = useSafety();
  const history = useRecapHistory(uid);
  const [catalog, setCatalog] = useState({tracks: [], loading: true, error: false});
  const [albumData, setAlbumData] = useState(null);
  const [revision, setRevision] = useState(0);
  const valid = !!selection;

  useEffect(() => {
    if (!uid || !valid) return;
    let active = true;
    setCatalog({tracks: [], loading: true, error: false});
    getPublishedTracks(revision > 0).then(tracks => {
      if (active) setCatalog({tracks, loading: false, error: false});
    }).catch(() => {
      if (active) setCatalog({tracks: [], loading: false, error: true});
    });
    return () => { active = false; };
  }, [revision, uid, valid]);

  useEffect(() => {
    const refresh = () => setRevision(value => value + 1);
    window.addEventListener('catalog:invalidate', refresh);
    return () => window.removeEventListener('catalog:invalidate', refresh);
  }, []);

  const ready = valid && !history.loading && !catalog.loading;
  const error = history.error || catalog.error;
  const sessions = history.sessions;
  const albumIds = useMemo(() => {
    if (!includeAlbums || !ready || error) return '';
    const trackIds = new Set(sessions.map(session => session.track_id));
    const ids = new Set(catalog.tracks.filter(track => trackIds.has(track.id) && track.album_id).map(track => track.album_id));
    return JSON.stringify([...ids].sort());
  }, [includeAlbums, ready, error, sessions, catalog]);
  useEffect(() => {
    if (!albumIds || albumIds === '[]') return;
    let active = true;
    linkedAlbumRecords(JSON.parse(albumIds).map(id => ({album_id:id}))).catch(() => []).then(records => {
      if (active) setAlbumData({uid, records});
    });
    return () => { active = false; };
  }, [albumIds, uid]);

  const records = albumData && albumData.uid === uid ? albumData.records : [];
  const albumsReady = !includeAlbums || albumIds === '[]' || (albumData && albumData.uid === uid);
  const retry = () => { history.retry(); setRevision(value => value + 1); };
  if (!ready || error || !albumsReady) return {mix: null, error, retry};

  const recap = buildRecap(sessions, history.events, catalog.tracks.filter(track => !blocked.has(track.uploader_id)),
    selection.period, selection.date, includeAlbums ? records : []);
  return {mix: recapMix(selection, recap), error: false, retry};
}
