import React, { useCallback, useEffect, useRef, useState } from 'react';
import './CSS/LiveStreamComponent.css';

interface LiveStreamProps {
  streamId?: string;
  onStreamStateChange?: (isLive: boolean, streamId: string) => void;
  onViewerCountChange?: (count: number) => void;
}

type ScreenMode = 'LOBBY' | 'PREVIEW' | 'CALL_UI_PREVIEW';

const Icons = {
  Mic: ({ off = false }: { off?: boolean }) => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {off ? (
        <>
          <path d="M2 2 22 22" />
          <path d="M9 9v3a3 3 0 0 0 5.1 2.1M15 9V5a3 3 0 0 0-5.8-1.1M19 10v2a7 7 0 0 1-11.8 5.1M5 10v2a7 7 0 0 0 7 7v3" />
        </>
      ) : (
        <>
          <rect x="9" y="2" width="6" height="13" rx="3" />
          <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8" />
        </>
      )}
    </svg>
  ),
  Camera: ({ off = false }: { off?: boolean }) => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {off ? (
        <>
          <path d="m2 2 20 20M10.7 6H14a2 2 0 0 1 2 2v2.5l5.2-3.1a.5.5 0 0 1 .8.4v8.2" />
          <path d="M16 16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h2" />
        </>
      ) : (
        <>
          <rect x="2" y="6" width="14" height="12" rx="2" />
          <path d="m16 10 5-3v10l-5-3" />
        </>
      )}
    </svg>
  ),
  Phone: () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 1.8L7.1 10a16 16 0 0 0 6 6l1.7-1.9a2 2 0 0 1 1.8-.6l2.8.5a2 2 0 0 1 1.6 1.9Z" /></svg>,
  Screen: () => <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2" /><path d="M8 21h8M12 17v4" /></svg>,
  Switch: () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7h-7l2.5-2.5M4 17h7l-2.5 2.5M4 7l3-3M20 17l-3 3M4 7v5m16 0v5" /></svg>,
  Expand: () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3" /></svg>,
  More: () => <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></svg>,
  Spark: () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3ZM19 16l1 2.5 2.5 1-2.5 1L19 23l-1-2.5-2.5-1 2.5-1L19 16Z" /></svg>,
};

export const LiveStreamComponent: React.FC<LiveStreamProps> = ({
  streamId = 'studio-room-1',
  onStreamStateChange,
  onViewerCountChange,
}) => {
  const [mode, setMode] = useState<ScreenMode>('LOBBY');
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [useRearCamera, setUseRearCamera] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isFullView, setIsFullView] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const displayVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const displayStreamRef = useRef<MediaStream | null>(null);
  const isMutedRef = useRef(false);
  const isCameraOffRef = useRef(false);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    isCameraOffRef.current = isCameraOff;
  }, [isCameraOff]);

  useEffect(() => {
    onViewerCountChange?.(0);
  }, [onViewerCountChange]);

  const stopDisplayShare = useCallback(() => {
    displayStreamRef.current?.getTracks().forEach((track) => track.stop());
    displayStreamRef.current = null;
    setIsScreenSharing(false);
    if (localVideoRef.current && streamRef.current) {
      localVideoRef.current.srcObject = streamRef.current;
    }
  }, []);

  const stopAllTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    displayStreamRef.current?.getTracks().forEach((track) => track.stop());
    displayStreamRef.current = null;
    setIsScreenSharing(false);
  }, []);

  const initializePreview = useCallback(async (rearPreferred = false) => {
    setErrorMsg(null);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setIsCameraOff(false);
    isCameraOffRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: rearPreferred ? 'environment' : 'user' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      stream.getAudioTracks().forEach((track) => {
        track.enabled = !isMutedRef.current;
      });
      streamRef.current = stream;

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        await localVideoRef.current.play().catch(() => undefined);
      }

      setMode('PREVIEW');
    } catch (err) {
      console.error('[StreamInitError]:', err);
      setErrorMsg('Camera or microphone access is unavailable. Check browser permissions and try again.');
      setMode('LOBBY');
    }
  }, []);

  useEffect(() => {
    return () => {
      stopAllTracks();
    };
  }, [stopAllTracks]);

  // Re-attach media streams whenever the preview/call UI mounts a video element.
  useEffect(() => {
    if ((mode === 'PREVIEW' || mode === 'CALL_UI_PREVIEW') && localVideoRef.current && streamRef.current) {
      localVideoRef.current.srcObject = streamRef.current;
      void localVideoRef.current.play().catch(() => undefined);
    }

    if (isScreenSharing && displayVideoRef.current && displayStreamRef.current) {
      displayVideoRef.current.srcObject = displayStreamRef.current;
      void displayVideoRef.current.play().catch(() => undefined);
    }
  }, [mode, isScreenSharing]);

  useEffect(() => {
    const handleFullscreenChange = () => setIsFullView(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      setErrorMsg('Fullscreen is not available in this browser.');
    }
  };

  const toggleMic = () => {
    if (!streamRef.current) return;
    const nextMuted = !isMutedRef.current;
    streamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    isMutedRef.current = nextMuted;
    setIsMuted(nextMuted);
  };

  const toggleVideo = () => {
    if (!streamRef.current) return;
    const nextCameraOff = !isCameraOffRef.current;
    streamRef.current.getVideoTracks().forEach((track) => {
      track.enabled = !nextCameraOff;
    });
    isCameraOffRef.current = nextCameraOff;
    setIsCameraOff(nextCameraOff);
  };

  const flipCamera = async () => {
    const nextRear = !useRearCamera;
    setUseRearCamera(nextRear);
    await initializePreview(nextRear);
  };

  const startScreenShare = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setErrorMsg('Screen sharing is not supported by this browser.');
      return;
    }
    try {
      stopDisplayShare();
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      displayStreamRef.current = displayStream;
      setIsScreenSharing(true);
      if (displayVideoRef.current) {
        displayVideoRef.current.srcObject = displayStream;
        await displayVideoRef.current.play().catch(() => undefined);
      }
      displayStream.getVideoTracks()[0].addEventListener('ended', stopDisplayShare, { once: true });
    } catch (err) {
      console.error('[ScreenShareError]:', err);
      setErrorMsg('Screen sharing was cancelled or could not be started.');
    }
  };

  const openCallLayoutPreview = () => {
    if (!streamRef.current) {
      setErrorMsg('Start your camera preview before opening the call layout.');
      return;
    }
    setMode('CALL_UI_PREVIEW');
  };

  const closeCallLayoutPreview = () => {
    setMode('PREVIEW');
    stopDisplayShare();
  };

  const endPreview = () => {
    stopDisplayShare();
    stopAllTracks();
    setIsMuted(false);
    setIsCameraOff(false);
    isMutedRef.current = false;
    isCameraOffRef.current = false;
    setMode('LOBBY');
    onStreamStateChange?.(false, streamId);
  };

  const isCallLayout = mode === 'CALL_UI_PREVIEW';

  return (
    <div
      ref={containerRef}
      className={`lsc-shell ${isFullView ? 'lsc-shell--full' : 'lsc-shell--compact'} ${isCallLayout ? 'lsc-shell--call' : ''}`}
    >
      <header className="lsc-header">
        <div className="lsc-brand">
          <div className="lsc-brand__mark"><Icons.Spark /></div>
          <div>
            <div className="lsc-brand__name">Daily Note <span>Meet</span></div>
            <div className="lsc-brand__sub">{isCallLayout ? 'Video call layout preview' : 'Private video room'}</div>
          </div>
        </div>
        <div className="lsc-header__actions">
          <span className="lsc-room-chip">{streamId}</span>
          <button type="button" className="lsc-ghost-btn" onClick={toggleFullscreen} aria-label="Toggle fullscreen">
            <Icons.Expand />
            <span>{isFullView ? 'Exit full screen' : 'Full screen'}</span>
          </button>
        </div>
      </header>

      {errorMsg && (
        <div className="lsc-error-banner" role="alert">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} aria-label="Dismiss error">×</button>
        </div>
      )}

      {mode === 'LOBBY' && (
        <main className="lsc-lobby">
          <div className="lsc-lobby__copy">
            <span className="lsc-eyebrow">DAILY NOTE VIDEO</span>
            <h2>Make every conversation <span>face to face.</span></h2>
            <p>Set up your camera and microphone before joining a call.</p>
            <div className="lsc-lobby__features">
              <span><i /> Camera preview</span>
              <span><i /> Audio controls</span>
              <span><i /> Screen sharing</span>
            </div>
            <button type="button" className="lsc-primary-btn" onClick={() => initializePreview(useRearCamera)}>
              <Icons.Camera /> Set up camera
            </button>
          </div>
          <div className="lsc-lobby__art" aria-hidden="true">
            <div className="lsc-art-orbit lsc-art-orbit--one" />
            <div className="lsc-art-orbit lsc-art-orbit--two" />
            <div className="lsc-art-card">
              <div className="lsc-art-avatar">DN</div>
              <div className="lsc-art-lines"><b /><span /><span /></div>
              <div className="lsc-art-status"><i /> Ready when you are</div>
            </div>
            <div className="lsc-art-bubble lsc-art-bubble--top"><Icons.Camera /></div>
            <div className="lsc-art-bubble lsc-art-bubble--bottom"><Icons.Mic /></div>
          </div>
        </main>
      )}

      {mode === 'PREVIEW' && (
        <main className="lsc-preview">
          <div className="lsc-preview__heading">
            <div>
              <span className="lsc-eyebrow">DEVICE CHECK</span>
              <h2>You're looking good.</h2>
              <p>Check your camera and microphone before opening the call screen.</p>
            </div>
            <span className="lsc-ready-pill"><i /> Camera ready</span>
          </div>
          <div className="lsc-preview__stage">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className={`lsc-local-video ${isCameraOff ? 'is-hidden' : ''}`}
              style={{ transform: useRearCamera ? 'scaleX(1)' : 'scaleX(-1)' }}
            />
            {isCameraOff && (
              <div className="lsc-camera-placeholder">
                <div className="lsc-avatar">ME</div>
                <strong>Your camera is off</strong>
                <span>Turn it on when you're ready.</span>
              </div>
            )}
            <div className="lsc-preview__label"><i /> Your camera preview</div>
            <div className="lsc-preview__controls">
              <button type="button" className={`lsc-control ${isMuted ? 'is-off' : ''}`} onClick={toggleMic} aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}>
                <Icons.Mic off={isMuted} /><span>{isMuted ? 'Unmute' : 'Mute'}</span>
              </button>
              <button type="button" className={`lsc-control ${isCameraOff ? 'is-off' : ''}`} onClick={toggleVideo} aria-label={isCameraOff ? 'Turn camera on' : 'Turn camera off'}>
                <Icons.Camera off={isCameraOff} /><span>{isCameraOff ? 'Camera on' : 'Camera off'}</span>
              </button>
              <button type="button" className="lsc-control" onClick={flipCamera} aria-label="Switch camera">
                <Icons.Switch /><span>Switch</span>
              </button>
            </div>
          </div>
          <div className="lsc-preview__footer">
            <button type="button" className="lsc-text-btn" onClick={endPreview}>Cancel</button>
            <button type="button" className="lsc-primary-btn" onClick={openCallLayoutPreview}>
              <Icons.Phone /> Preview call screen
            </button>
          </div>
        </main>
      )}

      {isCallLayout && (
        <main className="lsc-call">
          <div className="lsc-call__topline">
            <div className="lsc-call__person">
              <div className="lsc-mini-avatar">DN</div>
              <div><strong>Daily Note contact</strong><span>Call interface preview</span></div>
            </div>
            <span className="lsc-preview-badge">UI PREVIEW ONLY</span>
          </div>

          <div className="lsc-call__stage">
            <div className="lsc-remote-placeholder">
              <div className="lsc-remote-avatar">DN</div>
              <h2>Ready to connect?</h2>
              <p>The other participant's video will appear here once calling is connected.</p>
              <span className="lsc-connection-note"><i /> Signaling backend not connected</span>
            </div>
            <div className="lsc-local-tile">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={`lsc-local-tile__video ${isCameraOff ? 'is-hidden' : ''}`}
                style={{ transform: useRearCamera ? 'scaleX(1)' : 'scaleX(-1)' }}
              />
              {isCameraOff && <div className="lsc-local-tile__off">Camera off</div>}
              <span>You</span>
            </div>
            {isScreenSharing && (
              <div className="lsc-share-tile">
                <video ref={displayVideoRef} autoPlay playsInline muted />
                <span>Screen share preview</span>
              </div>
            )}
          </div>

          <div className="lsc-call__bottom">
            <div className="lsc-call__hint">This is a visual preview. No call is being placed.</div>
            <div className="lsc-call__controls">
              <button type="button" className={`lsc-control lsc-control--call ${isMuted ? 'is-off' : ''}`} onClick={toggleMic}>
                <Icons.Mic off={isMuted} /><span>{isMuted ? 'Unmute' : 'Mute'}</span>
              </button>
              <button type="button" className={`lsc-control lsc-control--call ${isCameraOff ? 'is-off' : ''}`} onClick={toggleVideo}>
                <Icons.Camera off={isCameraOff} /><span>{isCameraOff ? 'Camera on' : 'Camera off'}</span>
              </button>
              <button type="button" className={`lsc-control lsc-control--call ${isScreenSharing ? 'is-selected' : ''}`} onClick={isScreenSharing ? stopDisplayShare : startScreenShare}>
                <Icons.Screen /><span>{isScreenSharing ? 'Stop share' : 'Share screen'}</span>
              </button>
              <button type="button" className="lsc-control lsc-control--call" onClick={flipCamera}>
                <Icons.Switch /><span>Switch</span>
              </button>
              <button type="button" className="lsc-end-call" onClick={closeCallLayoutPreview} aria-label="Leave call preview">
                <Icons.Phone /><span>Leave</span>
              </button>
            </div>
          </div>
        </main>
      )}
    </div>
  );
};

export default LiveStreamComponent;
