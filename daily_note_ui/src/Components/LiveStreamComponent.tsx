
import React, { useCallback, useEffect, useRef, useState } from 'react';
import './CSS/LiveStreamComponent.css';

interface LiveStreamProps {
  streamId?: string;
  onStreamStateChange?: (isLive: boolean, streamId: string) => void;
  onViewerCountChange?: (count: number) => void;
}

type ScreenMode = 'LOBBY' | 'PREVIEW' | 'CALL_UI_PREVIEW';

interface IncomingCall {
  callId: string;
  senderId: string;
}

interface SignalingMessage {
  event: string;
  userId?: string;
  callId?: string;
  senderId?: string;
  payload?: any;
}

const VIDEO_WS_URL = import.meta.env.VITE_VIDEO_WS_URL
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
  Phone: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.4 19.4 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.5 2.8a2 2 0 0 1-.6 1.8L7.1 10a16 16 0 0 0 6 6l1.7-1.9a2 2 0 0 1 1.8-.6l2.8.5a2 2 0 0 1 1.6 1.9Z" />
    </svg>
  ),
  Screen: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </svg>
  ),
  Switch: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 7h-7l2.5-2.5M4 17h7l-2.5 2.5M4 7l3-3M20 17l-3 3M4 7v5m16 0v5" />
    </svg>
  ),
  Expand: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3" />
    </svg>
  ),
  More: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
    </svg>
  ),
  Spark: () => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3ZM19 16l1 2.5 2.5 1-2.5 1L19 23l-1-2.5-2.5-1 2.5-1L19 16Z" />
    </svg>
  ),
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

  const [userId, setUserId] = useState('');
  const [receiverId, setReceiverId] = useState('');
  const [callStatus, setCallStatus] = useState('Connecting...');
  const [incomingCall, setIncomingCall] = useState<IncomingCall | null>(null);
  const [activeCallId, setActiveCallId] = useState<string | null>(null);
  const [remoteVideoReady, setRemoteVideoReady] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const displayVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const displayStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const callIdRef = useRef<string | null>(null);
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);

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

  const sendSignal = useCallback(
    (action: string, data: Record<string, unknown> = {}) => {
      const socket = wsRef.current;

      if (!socket || socket.readyState !== WebSocket.OPEN) {
        setErrorMsg('Video signaling connection is not ready.');
        return false;
      }

      socket.send(JSON.stringify({ action, ...data }));
      return true;
    },
    []
  );

  const cleanupPeerConnection = useCallback(() => {
    peerConnectionRef.current?.close();
    peerConnectionRef.current = null;

    remoteStreamRef.current?.getTracks().forEach((track) => track.stop());
    remoteStreamRef.current = null;

    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }

    pendingIceCandidatesRef.current = [];
    callIdRef.current = null;

    setActiveCallId(null);
    setIncomingCall(null);
    setRemoteVideoReady(false);
  }, []);

  const getOutgoingVideoTrack = useCallback(() => {
    const displayTrack = displayStreamRef.current?.getVideoTracks()[0];

    if (displayTrack && displayTrack.readyState === 'live') {
      return displayTrack;
    }

    return streamRef.current?.getVideoTracks()[0];
  }, []);

  const createPeerConnection = useCallback(() => {
    if (peerConnectionRef.current) {
      return peerConnectionRef.current;
    }

    if (!streamRef.current) {
      throw new Error('Camera and microphone are not initialized.');
    }

    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
      ],
    });

    streamRef.current.getAudioTracks().forEach((track) => {
      pc.addTrack(track, streamRef.current!);
    });

    const outgoingVideoTrack = getOutgoingVideoTrack();

    if (outgoingVideoTrack) {
      pc.addTrack(outgoingVideoTrack, streamRef.current);
    }

    pc.onicecandidate = (event) => {
      if (event.candidate && callIdRef.current) {
        sendSignal('ICE_CANDIDATE', {
          callId: callIdRef.current,
          payload: event.candidate.toJSON(),
        });
      }
    };

    pc.ontrack = (event) => {
      let remoteStream = event.streams[0];

      if (!remoteStream) {
        remoteStream = remoteStreamRef.current ?? new MediaStream();
        remoteStream.addTrack(event.track);
      }

      remoteStreamRef.current = remoteStream;
      setRemoteVideoReady(true);

      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
        void remoteVideoRef.current.play().catch(() => undefined);
      }
    };

    pc.onconnectionstatechange = () => {
      setCallStatus(pc.connectionState);

      if (pc.connectionState === 'failed') {
        setErrorMsg(
          'WebRTC connection failed. A TURN server may be required for this network.'
        );
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (
        pc.iceConnectionState === 'connected' ||
        pc.iceConnectionState === 'completed'
      ) {
        setCallStatus('Connected');
      }
    };

    peerConnectionRef.current = pc;
    return pc;
  }, [getOutgoingVideoTrack, sendSignal]);

  const flushIceCandidates = useCallback(async (pc: RTCPeerConnection) => {
    const candidates = pendingIceCandidatesRef.current.splice(0);

    for (const candidate of candidates) {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    }
  }, []);

  const stopDisplayShare = useCallback(async () => {
    const displayStream = displayStreamRef.current;

    displayStream?.getTracks().forEach((track) => track.stop());
    displayStreamRef.current = null;
    setIsScreenSharing(false);

    const cameraTrack = streamRef.current?.getVideoTracks()[0];
    const videoSender = peerConnectionRef.current
      ?.getSenders()
      .find((sender) => sender.track?.kind === 'video');

    if (videoSender && cameraTrack) {
      await videoSender.replaceTrack(cameraTrack);
    }

    if (localVideoRef.current && streamRef.current) {
      localVideoRef.current.srcObject = streamRef.current;
    }
  }, []);

  const stopAllTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;

    displayStreamRef.current?.getTracks().forEach((track) => track.stop());
    displayStreamRef.current = null;

    remoteStreamRef.current?.getTracks().forEach((track) => track.stop());
    remoteStreamRef.current = null;

    setIsScreenSharing(false);
  }, []);

  const initializePreview = useCallback(
    async (rearPreferred = false) => {
      setErrorMsg(null);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: {
              ideal: rearPreferred ? 'environment' : 'user',
            },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });

        const previousStream = streamRef.current;
        streamRef.current = stream;

        stream.getAudioTracks().forEach((track) => {
          track.enabled = !isMutedRef.current;
        });

        stream.getVideoTracks().forEach((track) => {
          track.enabled = !isCameraOffRef.current;
        });

        const newVideoTrack = stream.getVideoTracks()[0];
        const videoSender = peerConnectionRef.current
          ?.getSenders()
          .find((sender) => sender.track?.kind === 'video');

        if (videoSender && newVideoTrack && !displayStreamRef.current) {
          await videoSender.replaceTrack(newVideoTrack);
        }

        previousStream?.getTracks().forEach((track) => track.stop());

        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
          await localVideoRef.current.play().catch(() => undefined);
        }

        setMode((currentMode) =>
          currentMode === 'CALL_UI_PREVIEW' ? 'CALL_UI_PREVIEW' : 'PREVIEW'
        );
      } catch (err) {
        console.error('[StreamInitError]:', err);
        setErrorMsg(
          'Camera or microphone access is unavailable. Check browser permissions and try again.'
        );
        setMode('LOBBY');
      }
    },
    []
  );

  const handleSignalingMessage = useCallback(
    async (message: SignalingMessage) => {
      try {
        switch (message.event) {
          case 'CONNECTED':
            if (message.userId) {
              setUserId(message.userId);
              setCallStatus('Ready');
            }
            break;

          case 'INCOMING_CALL':
            if (!message.callId || !message.senderId) {
              throw new Error('Incoming call information is incomplete.');
            }

            callIdRef.current = message.callId;
            setActiveCallId(message.callId);
            setIncomingCall({
              callId: message.callId,
              senderId: message.senderId,
            });
            setCallStatus('Incoming call');
            break;

          case 'CALL_ACCEPT': {
            if (!message.callId) {
              throw new Error('Call ID is missing from CALL_ACCEPT.');
            }

            callIdRef.current = message.callId;
            setActiveCallId(message.callId);
            setCallStatus('Creating offer...');

            const pc = createPeerConnection();
            const offer = await pc.createOffer();

            await pc.setLocalDescription(offer);

            sendSignal('OFFER', {
              callId: message.callId,
              payload: pc.localDescription,
            });
            break;
          }

          case 'OFFER': {
            if (!message.callId || !message.payload) {
              throw new Error('Offer information is incomplete.');
            }

            callIdRef.current = message.callId;
            setActiveCallId(message.callId);

            const pc = createPeerConnection();

            await pc.setRemoteDescription(
              new RTCSessionDescription(message.payload)
            );

            await flushIceCandidates(pc);

            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);

            sendSignal('ANSWER', {
              callId: message.callId,
              payload: pc.localDescription,
            });
            break;
          }

          case 'ANSWER': {
            if (!message.payload) {
              throw new Error('Answer payload is missing.');
            }

            const pc = peerConnectionRef.current;

            if (!pc) {
              throw new Error('Peer connection is not initialized.');
            }

            await pc.setRemoteDescription(
              new RTCSessionDescription(message.payload)
            );

            await flushIceCandidates(pc);
            setCallStatus('Connected');
            break;
          }

          case 'ICE_CANDIDATE': {
            if (!message.payload) {
              break;
            }

            const candidate = message.payload as RTCIceCandidateInit;
            const pc = peerConnectionRef.current;

            if (pc?.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(candidate));
            } else {
              pendingIceCandidatesRef.current.push(candidate);
            }
            break;
          }

          case 'CALL_REJECT':
            setCallStatus('Call rejected');
            cleanupPeerConnection();
            break;

          case 'CALL_END':
            setCallStatus('Call ended');
            cleanupPeerConnection();
            break;

          default:
            console.info(
              '[VideoSignaling] Unhandled event:',
              message.event
            );
        }
      } catch (error) {
        console.info('[WebRTC] Signaling handling failed:', error);

        setErrorMsg(
          error instanceof Error
            ? error.message
            : 'Video call signaling failed.'
        );
      }
    },
    [
      createPeerConnection,
      flushIceCandidates,
      sendSignal,
      cleanupPeerConnection,
    ]
  );

  useEffect(() => {
    let socket: WebSocket;

    try {
      socket = new WebSocket(VIDEO_WS_URL);
      wsRef.current = socket;
    } catch (error) {
      console.info('[VideoWebSocket] Connection initialization failed:', error);
      setErrorMsg('Unable to initialize video signaling connection.');
      setCallStatus('Disconnected');
      return;
    }

    socket.onopen = () => {
      console.info('[VideoWebSocket] Connected');

      socket.send(
        JSON.stringify({
          action: 'REGISTER',
        })
      );
    };

    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data) as SignalingMessage;
        void handleSignalingMessage(message);
      } catch (error) {
        console.info('[VideoWebSocket] Invalid message:', error);
      }
    };

    socket.onerror = () => {
      setErrorMsg('Unable to connect to video signaling server.');
      setCallStatus('Connection error');
    };

    socket.onclose = () => {
      setCallStatus('Disconnected');
      wsRef.current = null;
    };

    return () => {
      socket.onopen = null;
      socket.onmessage = null;
      socket.onerror = null;
      socket.onclose = null;

      if (
        socket.readyState === WebSocket.OPEN ||
        socket.readyState === WebSocket.CONNECTING
      ) {
        socket.close();
      }

      if (wsRef.current === socket) {
        wsRef.current = null;
      }

      peerConnectionRef.current?.close();
      peerConnectionRef.current = null;

      stopAllTracks();
    };
  }, [handleSignalingMessage, stopAllTracks]);

  useEffect(() => {
    if (
      (mode === 'PREVIEW' || mode === 'CALL_UI_PREVIEW') &&
      localVideoRef.current &&
      streamRef.current
    ) {
      localVideoRef.current.srcObject = streamRef.current;
      void localVideoRef.current.play().catch(() => undefined);
    }

    if (isScreenSharing && displayVideoRef.current && displayStreamRef.current) {
      displayVideoRef.current.srcObject = displayStreamRef.current;
      void displayVideoRef.current.play().catch(() => undefined);
    }

    if (remoteVideoReady && remoteVideoRef.current && remoteStreamRef.current) {
      remoteVideoRef.current.srcObject = remoteStreamRef.current;
      void remoteVideoRef.current.play().catch(() => undefined);
    }
  }, [mode, isScreenSharing, remoteVideoReady]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullView(Boolean(document.fullscreenElement));
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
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
      await stopDisplayShare();

      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });

      displayStreamRef.current = displayStream;

      const displayTrack = displayStream.getVideoTracks()[0];
      const videoSender = peerConnectionRef.current
        ?.getSenders()
        .find((sender) => sender.track?.kind === 'video');

      if (videoSender && displayTrack) {
        await videoSender.replaceTrack(displayTrack);
      }

      setIsScreenSharing(true);

      if (displayVideoRef.current) {
        displayVideoRef.current.srcObject = displayStream;
        await displayVideoRef.current.play().catch(() => undefined);
      }

      displayTrack?.addEventListener(
        'ended',
        () => {
          void stopDisplayShare();
        },
        { once: true }
      );
    } catch (err) {
      console.error('[ScreenShareError]:', err);
      setErrorMsg('Screen sharing was cancelled or could not be started.');
    }
  };

  const openCallLayoutPreview = () => {
    if (!streamRef.current) {
      setErrorMsg('Start your camera preview before opening the call screen.');
      return;
    }

    setMode('CALL_UI_PREVIEW');
  };

  const closeCallLayoutPreview = () => {
    if (activeCallId) {
      endVideoCall();
      return;
    }

    setMode('PREVIEW');
    void stopDisplayShare();
  };

  const startVideoCall = () => {
    if (!streamRef.current) {
      setErrorMsg('Start camera preview before calling.');
      return;
    }

    if (!receiverId.trim()) {
      setErrorMsg('Enter the receiver Guest ID.');
      return;
    }

    if (!userId) {
      setErrorMsg('Waiting for your Guest ID. Please wait for connection.');
      return;
    }

    const sent = sendSignal('CALL_INITIATE', {
      receiverId: receiverId.trim(),
      payload: { type: 'video' },
    });

    if (sent) {
      setErrorMsg(null);
      setCallStatus('Calling...');
    }
  };

  const acceptVideoCall = () => {
    if (!incomingCall) return;

    try {
      createPeerConnection();

      const accepted = sendSignal('CALL_ACCEPT', {
        callId: incomingCall.callId,
      });

      if (accepted) {
        callIdRef.current = incomingCall.callId;
        setActiveCallId(incomingCall.callId);
        setIncomingCall(null);
        setCallStatus('Call accepted. Connecting...');
      }
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Unable to accept incoming call.'
      );
    }
  };

  const rejectVideoCall = () => {
    if (!incomingCall) return;

    sendSignal('CALL_REJECT', {
      callId: incomingCall.callId,
    });

    cleanupPeerConnection();
    setCallStatus('Call rejected');
  };

  const endVideoCall = () => {
    if (activeCallId) {
      sendSignal('CALL_END', {
        callId: activeCallId,
      });
    }

    cleanupPeerConnection();
    void stopDisplayShare();
    setCallStatus('Call ended');
  };

  const endPreview = () => {
    if (activeCallId) {
      endVideoCall();
    }

    void stopDisplayShare();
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
          <div className="lsc-brand__mark">
            <Icons.Spark />
          </div>
          <div>
            <div className="lsc-brand__name">
              Daily Note <span>Meet</span>
            </div>
            <div className="lsc-brand__sub">
              {isCallLayout ? 'Video call' : 'Private video room'}
            </div>
          </div>
        </div>

        <div className="lsc-header__actions">
          <span className="lsc-room-chip">{streamId}</span>
          <button
            type="button"
            className="lsc-ghost-btn"
            onClick={toggleFullscreen}
            aria-label="Toggle fullscreen"
          >
            <Icons.Expand />
            <span>{isFullView ? 'Exit full screen' : 'Full screen'}</span>
          </button>
        </div>
      </header>

      {errorMsg && (
        <div className="lsc-error-banner" role="alert">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      {mode === 'LOBBY' && (
        <main className="lsc-lobby">
          <div className="lsc-lobby__copy">
            <span className="lsc-eyebrow">DAILY NOTE VIDEO</span>
            <h2>
              Make every conversation <span>Easy.</span>
            </h2>
            <p>Set up your camera and microphone before joining a call.</p>

            <div className="lsc-lobby__features">
              <span><i /> Camera preview</span>
              <span><i /> Audio controls</span>
              <span><i /> Screen sharing</span>
            </div>

            <button
              type="button"
              className="lsc-primary-btn"
              onClick={() => initializePreview(useRearCamera)}
            >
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
            <div className="lsc-art-bubble lsc-art-bubble--top">
              <Icons.Camera />
            </div>
            <div className="lsc-art-bubble lsc-art-bubble--bottom">
              <Icons.Mic />
            </div>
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
              style={{
                transform: useRearCamera ? 'scaleX(1)' : 'scaleX(-1)',
              }}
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
              <button
                type="button"
                className={`lsc-control ${isMuted ? 'is-off' : ''}`}
                onClick={toggleMic}
                aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
              >
                <Icons.Mic off={isMuted} />
                <span>{isMuted ? 'Unmute' : 'Mute'}</span>
              </button>

              <button
                type="button"
                className={`lsc-control ${isCameraOff ? 'is-off' : ''}`}
                onClick={toggleVideo}
                aria-label={isCameraOff ? 'Turn camera on' : 'Turn camera off'}
              >
                <Icons.Camera off={isCameraOff} />
                <span>{isCameraOff ? 'Camera on' : 'Camera off'}</span>
              </button>

              <button
                type="button"
                className="lsc-control"
                onClick={flipCamera}
                aria-label="Switch camera"
              >
                <Icons.Switch />
                <span>Switch</span>
              </button>
            </div>
          </div>

          <div className="lsc-preview__footer">
            <button type="button" className="lsc-text-btn" onClick={endPreview}>
              Cancel
            </button>
            <button
              type="button"
              className="lsc-primary-btn"
              onClick={openCallLayoutPreview}
            >
              <Icons.Phone /> Open call screen
            </button>
          </div>
        </main>
      )}

      {isCallLayout && (
        <main className="lsc-call">
          <div className="lsc-call__topline">
            <div className="lsc-call__person">
              <div className="lsc-mini-avatar">DN</div>
              <div>
                <strong>Daily Note contact</strong>
                <span>{callStatus}</span>
              </div>
            </div>

            <span className="lsc-preview-badge">
              {userId ? `Guest: ${userId}` : callStatus}
            </span>
          </div>

          <div className="lsc-call__stage">
            {remoteVideoReady ? (
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className="lsc-remote-video"
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  background: '#050914',
                }}
              />
            ) : (
              <div className="lsc-remote-placeholder">
                <div className="lsc-remote-avatar">DN</div>
                <h2>
                  {incomingCall
                    ? 'Incoming video call'
                    : activeCallId
                      ? 'Connecting...'
                      : 'Ready to connect?'}
                </h2>
                <p>
                  {incomingCall
                    ? `Incoming call from ${incomingCall.senderId}`
                    : 'The other participant video will appear here when connected.'}
                </p>
                <span className="lsc-connection-note">
                  <i /> {callStatus}
                </span>
              </div>
            )}

            <div className="lsc-local-tile">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={`lsc-local-tile__video ${isCameraOff ? 'is-hidden' : ''}`}
                style={{
                  transform: useRearCamera ? 'scaleX(1)' : 'scaleX(-1)',
                }}
              />
              {isCameraOff && (
                <div className="lsc-local-tile__off">Camera off</div>
              )}
              <span>You</span>
            </div>

            {isScreenSharing && (
              <div className="lsc-share-tile">
                <video ref={displayVideoRef} autoPlay playsInline muted />
                <span>Screen sharing</span>
              </div>
            )}
          </div>

          <div className="lsc-call__bottom">
            <div className="lsc-call__hint">
              {userId ? `Your Guest ID: ${userId}` : callStatus}
            </div>

            {incomingCall && (
              <div style={{ padding: '10px', textAlign: 'center' }}>
                <strong>Incoming call from: {incomingCall.senderId}</strong>
              </div>
            )}

            {!activeCallId && !incomingCall && (
              <div
                style={{
                  display: 'flex',
                  gap: '8px',
                  justifyContent: 'center',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  padding: '10px',
                }}
              >
                <input
                  value={receiverId}
                  onChange={(event) => setReceiverId(event.target.value)}
                  placeholder="Enter receiver Guest ID"
                  aria-label="Receiver Guest ID"
                  style={{
                    width: '250px',
                    maxWidth: '100%',
                    padding: '10px',
                    borderRadius: '8px',
                    border: '1px solid #888',
                  }}
                />
                <button
                  type="button"
                  className="lsc-control lsc-control--call"
                  onClick={startVideoCall}
                  disabled={!userId || !receiverId.trim()}
                >
                  <Icons.Phone />
                  <span>Call</span>
                </button>
              </div>
            )}

            <div className="lsc-call__controls">
              {incomingCall && (
                <>
                  <button
                    type="button"
                    className="lsc-control lsc-control--call"
                    onClick={acceptVideoCall}
                  >
                    <Icons.Phone />
                    <span>Accept</span>
                  </button>

                  <button
                    type="button"
                    className="lsc-end-call"
                    onClick={rejectVideoCall}
                  >
                    <Icons.Phone />
                    <span>Reject</span>
                  </button>
                </>
              )}

              <button
                type="button"
                className={`lsc-control lsc-control--call ${isMuted ? 'is-off' : ''}`}
                onClick={toggleMic}
              >
                <Icons.Mic off={isMuted} />
                <span>{isMuted ? 'Unmute' : 'Mute'}</span>
              </button>

              <button
                type="button"
                className={`lsc-control lsc-control--call ${isCameraOff ? 'is-off' : ''}`}
                onClick={toggleVideo}
              >
                <Icons.Camera off={isCameraOff} />
                <span>{isCameraOff ? 'Camera on' : 'Camera off'}</span>
              </button>

              <button
                type="button"
                className={`lsc-control lsc-control--call ${isScreenSharing ? 'is-selected' : ''}`}
                onClick={isScreenSharing ? () => void stopDisplayShare() : startScreenShare}
              >
                <Icons.Screen />
                <span>{isScreenSharing ? 'Stop share' : 'Share screen'}</span>
              </button>

              <button
                type="button"
                className="lsc-control lsc-control--call"
                onClick={flipCamera}
              >
                <Icons.Switch />
                <span>Switch</span>
              </button>

              <button
                type="button"
                className="lsc-end-call"
                onClick={activeCallId ? endVideoCall : closeCallLayoutPreview}
                aria-label="Leave call"
              >
                <Icons.Phone />
                <span>Leave</span>
              </button>
            </div>
          </div>
        </main>
      )}
    </div>
  );
};

export default LiveStreamComponent;
