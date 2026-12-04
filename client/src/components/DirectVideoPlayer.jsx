import { useEffect, useRef } from 'react';
import Hls from 'hls.js';
import { resolveMediaUrl } from '../utils/api';

export default function DirectVideoPlayer({ stream, onReady, onError }) {
  const videoRef = useRef(null);

  useEffect(() => {
    const video = videoRef.current;
    const playUrl = resolveMediaUrl(stream?.playUrl);
    if (!video || !playUrl) return;

    let hls = null;
    let cancelled = false;

    const handleCanPlay = () => {
      if (!cancelled && onReady) onReady();
    };
    const handleNativeError = () => {
      if (!cancelled && onError) onError('Unable to decode this stream in browser.');
    };

    video.addEventListener('canplay', handleCanPlay);
    video.addEventListener('loadeddata', handleCanPlay);
    video.addEventListener('error', handleNativeError);

    if (stream.format === 'm3u8') {
      if (Hls.isSupported()) {
        hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
        });
        hls.loadSource(playUrl);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (!cancelled) {
            video.play().catch(() => {});
            if (onReady) onReady();
          }
        });
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (data.fatal && !cancelled && onError) {
            onError('HLS stream failed on this server. Try another server.');
          }
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = playUrl;
      } else if (onError) {
        onError('HLS is not supported in this browser.');
      }
    } else {
      video.src = playUrl;
    }

    return () => {
      cancelled = true;
      video.removeEventListener('canplay', handleCanPlay);
      video.removeEventListener('loadeddata', handleCanPlay);
      video.removeEventListener('error', handleNativeError);
      if (hls) {
        hls.destroy();
      }
      video.removeAttribute('src');
      video.load();
    };
  }, [stream?.streamId, stream?.playUrl, stream?.format]);

  return (
    <video
      ref={videoRef}
      controls
      autoPlay
      playsInline
      crossOrigin="anonymous"
      className="w-full h-full bg-black"
    >
      {(stream?.subtitles || []).map((sub, idx) => (
        <track
          key={sub.url}
          kind="subtitles"
          src={resolveMediaUrl(sub.url)}
          label={sub.label}
          default={idx === 0}
        />
      ))}
    </video>
  );
}
