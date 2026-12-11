// Media Session is shared by all audio elements in the document.
export const STATION_MEDIA_START = 'sully-station-media-start';
export const STATION_MEDIA_END = 'sully-station-media-end';
let activeAudio: HTMLAudioElement | undefined;

export const stationOwnsMediaSession = () => !!activeAudio;

const actions = ['play', 'pause', 'seekto', 'seekforward', 'seekbackward', 'stop', 'nexttrack', 'previoustrack'] as const;

function setHandler(session: MediaSession, action: MediaSessionAction, handler: MediaSessionActionHandler | null) {
  try { session.setActionHandler(action, handler); } catch { /* Optional platform action. */ }
}

export function takeStationMediaSession(audio: HTMLAudioElement, title: string, artist: string, resume: () => void, stop: () => void) {
  activeAudio = audio;
  window.dispatchEvent(new Event(STATION_MEDIA_START));
  const session = navigator.mediaSession;
  if (!session) return;
  try { session.metadata = new MediaMetadata({ title, artist, album: '回神小站' }); } catch { /* Older web views. */ }
  for (const action of actions) setHandler(session, action, null);
  const seek = (position: number) => {
    if (Number.isFinite(audio.duration) && Number.isFinite(position)) audio.currentTime = Math.max(0, Math.min(audio.duration, position));
  };
  setHandler(session, 'play', resume);
  setHandler(session, 'pause', () => audio.pause());
  setHandler(session, 'stop', stop);
  setHandler(session, 'seekto', details => { if (details.seekTime != null) seek(details.seekTime); });
  setHandler(session, 'seekbackward', details => seek(audio.currentTime - (details.seekOffset || 10)));
  setHandler(session, 'seekforward', details => seek(audio.currentTime + (details.seekOffset || 10)));
  updateStationMediaSession(audio);
}

export function updateStationMediaSession(audio: HTMLAudioElement) {
  if (activeAudio !== audio || !navigator.mediaSession) return;
  const session = navigator.mediaSession;
  try {
    session.playbackState = audio.paused ? 'paused' : 'playing';
    if (Number.isFinite(audio.duration) && audio.duration > 0) session.setPositionState({
      duration: audio.duration, position: Math.min(audio.duration, audio.currentTime), playbackRate: audio.playbackRate,
    });
  } catch { /* Platform controls are optional. */ }
}

export function releaseStationMediaSession(audio: HTMLAudioElement) {
  if (activeAudio !== audio) return;
  activeAudio = undefined;
  const session = navigator.mediaSession;
  if (session) {
    for (const action of actions) setHandler(session, action, null);
    try { session.metadata = null; session.playbackState = 'none'; session.setPositionState(); } catch { /* Optional platform state. */ }
  }
  window.dispatchEvent(new Event(STATION_MEDIA_END));
}
