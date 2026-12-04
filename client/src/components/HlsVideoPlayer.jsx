import { useEffect, useRef } from 'react';
import Hls from 'hls.js';

export default function HlsVideoPlayer({ src, onReady, onError }) {
  const videoRef = useRef(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    let hls = null;
    let cancelled = false;

    const handleReady = () => {
      if (!cancelled && onReady) onReady();
    };
    const handleNativeError = () => {
      if (!cancelled && onError) onError('Unable to decode stream on this server.');
    };

    video.addEventListener('canplay', handleReady);
    video.addEventListener('loadeddata', handleReady);
    video.addEventListener('error', handleNativeError);

    if (Hls.isSupported()) {
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
      });
      hls.loadSource(src);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (!cancelled) {
          video.play().catch(() => {});
          if (onReady) onReady();
        }
      });
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal && !cancelled && onError) {
          onError('Stream unavailable on this server.');
        }
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = src;
    } else if (onError) {
      onError('HLS playback is not supported in this browser.');
    }

    return () => {
      cancelled = true;
      video.removeEventListener('canplay', handleReady);
      video.removeEventListener('loadeddata', handleReady);
      video.removeEventListener('error', handleNativeError);
      if (hls) hls.destroy();
      video.removeAttribute('src');
      video.load();
    };
  }, [src]);

  return (
    <video
      ref={videoRef}
      controls
      autoPlay
      playsInline
      crossOrigin="anonymous"
      className="w-full h-full bg-black"
    />
  );
}
