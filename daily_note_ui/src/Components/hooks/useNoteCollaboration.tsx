import { useCallback, useEffect, useRef, useState } from "react";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;
const DMS_API_BASE_URL = import.meta.env.VITE_DMS_API_BASE_URL;
const WS_BASE_URL = "wss://pa6jf3rdwi.execute-api.ap-south-1.amazonaws.com/prod";
export interface AttachmentMetadata {
  fileName: string;
  objectKey: string;
  contentType?: string;
  fileSizeBytes?: number;
  downloadUrl?: string;
}

export interface ChatMessage {
  eventId?: string;
  noteId: string;
  senderId: string;
  message: string;
  attachment?: AttachmentMetadata;
  createdAtEpochMs: string;
}

export function useNoteCollaboration(noteId: string, currentUserId = "ankit0397") {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);

  // 1. Load initial chat history via HTTP GET
  useEffect(() => {
    if (!noteId || !API_BASE_URL) return;

    fetch(`${API_BASE_URL}/api/v1/collaboration/notes/${noteId}/messages`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data)) setMessages(data);
      })
      .catch((err) => console.error("History fetch error:", err));
  }, [noteId]);

  // 2. Open persistent WebSocket with auto-reconnect
  useEffect(() => {
    if (!noteId || !WS_BASE_URL) return;
    let isMounted = true;

    const connect = () => {
      const ws = new WebSocket(`${WS_BASE_URL}?noteId=${encodeURIComponent(noteId)}`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (isMounted) setIsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const incoming: ChatMessage = JSON.parse(event.data);
          if (incoming.noteId === noteId) {
            setMessages((prev) =>
              prev.some((m) => m.eventId && m.eventId === incoming.eventId)
                ? prev
                : [...prev, incoming]
            );
          }
        } catch (e) {
          console.error("WS message parse error:", e);
        }
      };

      ws.onclose = () => {
        if (!isMounted) return;
        setIsConnected(false);
        reconnectTimerRef.current = window.setTimeout(connect, 3000);
      };
    };

    connect();

    return () => {
      isMounted = false;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);

      const socket = wsRef.current;
      if (socket) {
        if (socket.readyState === WebSocket.OPEN) {
          socket.close();
        } else if (socket.readyState === WebSocket.CONNECTING) {
          socket.onopen = () => socket.close();
        }
      }
    };
  }, [noteId]);

  // 3. Upload attachment directly to S3 via DMS Presigned URL
  const uploadAttachment = async (file: File): Promise<AttachmentMetadata> => {
    const presignRes = await fetch(`${DMS_API_BASE_URL}/api/v1/files/presigned-upload`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: currentUserId,
        files: [{ fileName: file.name, contentType: file.type }],
      }),
    });

    if (!presignRes.ok) throw new Error("Presigned URL fetch failed");
    const payload = await presignRes.json();
    const item = Array.isArray(payload)
      ? payload[0]
      : payload.data?.[0] || payload.uploads?.[0];

    const putRes = await fetch(item.uploadUrl, {
      method: item.method || "PUT",
      headers: { "Content-Type": file.type },
      body: file,
    });

    if (!putRes.ok) throw new Error("S3 upload failed");

    const objectKey =
      item.objectKey || new URL(item.uploadUrl).pathname.replace(/^\/+/, "");

    return {
      fileName: file.name,
      objectKey,
      contentType: file.type,
      fileSizeBytes: file.size,
    };
  };

  // 4. Send message over WebSocket
  const sendMessage = useCallback(
    async (text: string, file?: File | null) => {
      if (
        (!text.trim() && !file) ||
        !wsRef.current ||
        wsRef.current.readyState !== WebSocket.OPEN
      ) {
        return;
      }

      setIsSending(true);
      try {
        let attachment: AttachmentMetadata | undefined;
        if (file) {
          attachment = await uploadAttachment(file);
        }

        wsRef.current.send(
          JSON.stringify({
            action: "sendMessage",
            noteId,
            senderId: currentUserId,
            message: text.trim(),
            attachment,
          })
        );
      } finally {
        setIsSending(false);
      }
    },
    [noteId, currentUserId]
  );

  return { messages, isConnected, isSending, sendMessage };
}
