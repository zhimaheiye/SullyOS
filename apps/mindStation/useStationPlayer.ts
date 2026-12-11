import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { MeditationRecording } from '../../utils/mindStationTypes';
import { isVoiceAudioPriming, playVoiceAudio, primeVoiceAudio, stopVoiceAudio } from '../../utils/voicePlayback';
import { releaseStationMediaSession, takeStationMediaSession, updateStationMediaSession } from '../../utils/stationMediaSession';

export interface StationTrack {
  recording: MeditationRecording;
  blob: Blob;
  sessionId?: string;
  preview?: boolean;
}

export function useStationPlayer() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const url = useRef('');
  const trackRef = useRef<StationTrack>();
  const ended = useRef(false);
  const onStart = useRef<() => void>();
  const [track, setTrack] = useState<StationTrack>();
  const [status, setStatus] = useState<'ready' | 'playing' | 'paused' | 'blocked' | 'ended'>('ready');
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);

  const clear = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      stopVoiceAudio(audio);
      releaseStationMediaSession(audio);
      audio.removeAttribute('src');
      audio.load();
    }
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = '';
    trackRef.current = undefined;
    onStart.current = undefined;
    ended.current = false;
    setTrack(undefined);
    setPosition(0);
    setDuration(0);
    setStatus('ready');
  }, []);

  const finish = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !trackRef.current) return;
    ended.current = true;
    audio.pause();
    releaseStationMediaSession(audio);
    setStatus('ended');
  }, []);

  const resume = useCallback(() => {
    const audio = audioRef.current;
    const current = trackRef.current;
    if (!audio || !current) return;
    takeStationMediaSession(audio, current.recording.title, current.recording.charName, () => {
      void audio.play().catch(() => setStatus('blocked'));
    }, finish);
    if (ended.current || audio.ended) audio.currentTime = 0;
    ended.current = false;
    void audio.play().catch(() => {
      if (trackRef.current === current) {
        releaseStationMediaSession(audio);
        setStatus('blocked');
      }
    });
  }, [finish]);

  const start = useCallback((next: StationTrack, onStarted?: () => void) => {
    const audio = audioRef.current;
    if (!audio) return;
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = URL.createObjectURL(next.blob);
    trackRef.current = next;
    ended.current = false;
    onStart.current = onStarted;
    setTrack(next);
    setPosition(0);
    setDuration(next.recording.totalDurationMs / 1000);
    setStatus('ready');
    takeStationMediaSession(audio, next.recording.title, next.recording.charName, resume, finish);
    void playVoiceAudio(audio, url.current, {
      onPlaying: () => { if (!ended.current) setStatus('playing'); },
      onStopped: () => { if (audio.ended) finish(); else if (!ended.current) setStatus('paused'); },
      onError: () => { releaseStationMediaSession(audio); setStatus('blocked'); },
    });
  }, [finish, resume]);

  const prime = () => {
    clear();
    if (audioRef.current) primeVoiceAudio(audioRef.current);
  };

  useLayoutEffect(() => {
    const audio = audioRef.current;
    const otherPlaying = () => {
      if (!audio || !trackRef.current) return;
      audio.pause();
      releaseStationMediaSession(audio);
    };
    window.addEventListener('sully-music-playing', otherPlaying);
    window.addEventListener('sully-podcast-playing', otherPlaying);
    return () => {
      window.removeEventListener('sully-music-playing', otherPlaying);
      window.removeEventListener('sully-podcast-playing', otherPlaying);
      if (audio) {
        stopVoiceAudio(audio);
        releaseStationMediaSession(audio);
      }
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = '';
    };
  }, []);

  const sync = () => {
    const audio = audioRef.current;
    if (!audio || !trackRef.current || isVoiceAudioPriming(audio)) return;
    setPosition(audio.currentTime);
    if (Number.isFinite(audio.duration)) setDuration(audio.duration);
    updateStationMediaSession(audio);
  };

  return { audioRef, track, status, position, duration, clear, prime, start, finish, resume,
    pause: () => audioRef.current?.pause(),
    seek: (seconds: number) => { if (audioRef.current && duration > 0) audioRef.current.currentTime = seconds; },
    audioEvents: { onTimeUpdate: sync, onLoadedMetadata: sync, onSeeked: sync, onPause: sync,
      onPlaying: () => {
        if (!trackRef.current || ended.current) return;
        setStatus('playing');
        sync();
        const callback = onStart.current;
        onStart.current = undefined;
        callback?.();
      } },
  };
}
