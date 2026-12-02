
import { useCallback, useEffect, useRef, useState } from "react";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;
const DMS_API_BASE_URL = import.meta.env.VITE_DMS_API_BASE_URL;
const WS_BASE_URL =
  "wss://pa6jf3rdwi.execute-api.ap-south-1.amazonaws.com/prod";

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

export function useNoteCollaboration(
  noteId: string,
  currentUserId = "ankit0397"
) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);

  // 1. Load initial chat history
  useEffect(() => {
    if (!noteId || !API_BASE_URL) return;

    let isMounted = true;

    setMessages([]);

    fetch(
      `${API_BASE_URL}/api/v1/collaboration/notes/${encodeURIComponent(noteId)}/messages`
    )
      .then((res) => {
        if (!res.ok) {
          throw new Error(`History fetch failed: ${res.status}`);
        }
        return res.json();
      })
      .then((data) => {
        if (isMounted && Array.isArray(data)) {
          setMessages(data);
        }
      })
      .catch((err) => {
        console.error("History fetch error:", err);
      });

    return () => {
      isMounted = false;
    };
  }, [noteId]);

  // 2. WebSocket connection with auto reconnect
  useEffect(() => {
    if (!noteId) return;

    let isMounted = true;

    const connect = () => {
      if (!isMounted) return;

      const ws = new WebSocket(
        `${WS_BASE_URL}?noteId=${encodeURIComponent(noteId)}`
      );

      wsRef.current = ws;

      ws.onopen = () => {
        if (!isMounted) {
          ws.close();
          return;
        }

        console.log("WebSocket connected:", noteId);
        setIsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const incoming: ChatMessage = JSON.parse(event.data);

          if (incoming.noteId !== noteId) return;

          setMessages((prev) => {
            if (
              incoming.eventId &&
              prev.some((m) => m.eventId === incoming.eventId)
            ) {
              return prev;
            }

            return [...prev, incoming];
          });
        } catch (err) {
          console.error("WebSocket message parse error:", err);
        }
      };

      ws.onerror = (event) => {
        console.error("WebSocket error:", event);
      };

      ws.onclose = (event) => {
        console.log(
          "WebSocket closed:",
          event.code,
          event.reason
        );

        if (wsRef.current === ws) {
          wsRef.current = null;
        }

        if (!isMounted) return;

        setIsConnected(false);

        reconnectTimerRef.current = window.setTimeout(() => {
          connect();
        }, 3000);
      };
    };

    connect();

    return () => {
      isMounted = false;

      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      const socket = wsRef.current;
      wsRef.current = null;

      if (
        socket &&
        (socket.readyState === WebSocket.OPEN ||
          socket.readyState === WebSocket.CONNECTING)
      ) {
        socket.close();
      }

      setIsConnected(false);
    };
  }, [noteId]);

  // 3. Upload attachment directly to S3 using DMS presigned URL
  const uploadAttachment = async (
    file: File
  ): Promise<AttachmentMetadata> => {
    if (!DMS_API_BASE_URL) {
      throw new Error("DMS API URL is not configured.");
    }

    const presignRes = await fetch(
      `${DMS_API_BASE_URL}/api/v1/files/presigned-upload`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId: currentUserId,
          files: [
            {
              fileName: file.name,
              contentType: file.type,
            },
          ],
        }),
      }
    );

    if (!presignRes.ok) {
      throw new Error(
        `Presigned URL fetch failed: HTTP ${presignRes.status}`
      );
    }

    const payload = await presignRes.json();

    const item = Array.isArray(payload)
      ? payload[0]
      : payload.data?.[0] || payload.uploads?.[0];

    if (!item?.uploadUrl) {
      throw new Error("Invalid presigned upload response.");
    }

    const putRes = await fetch(item.uploadUrl, {
      method: item.method || "PUT",
      headers: {
        "Content-Type": file.type,
      },
      body: file,
    });

    if (!putRes.ok) {
      throw new Error(`S3 upload failed: HTTP ${putRes.status}`);
    }

    const objectKey =
      item.objectKey ||
      new URL(item.uploadUrl).pathname.replace(/^\/+/, "");

    return {
      fileName: file.name,
      objectKey,
      contentType: file.type,
      fileSizeBytes: file.size,
    };
  };

  // 4. Send chat message through API Gateway WebSocket
  const sendMessage = useCallback(
    async (text: string, file?: File | null) => {
      if (!text.trim() && !file) return;

      const socket = wsRef.current;

      if (!socket || socket.readyState !== WebSocket.OPEN) {
        throw new Error("WebSocket is not connected. Please try again.");
      }

      setIsSending(true);

      try {
        let attachment: AttachmentMetadata | undefined;

        if (file) {
          attachment = await uploadAttachment(file);
        }

        // Check connection again after attachment upload
        if (socket.readyState !== WebSocket.OPEN) {
          throw new Error(
            "WebSocket disconnected. Please try sending again."
          );
        }

        // IMPORTANT:
        // Backend onSendMessage() reads payload.path("body")
        socket.send(
          JSON.stringify({
            action: "sendMessage",
            body: {
              noteId,
              senderId: currentUserId,
              message: text.trim(),
              attachment,
            },
          })
        );

        console.log("Chat message sent:", noteId);
      } catch (err) {
        console.error("Send message error:", err);
        throw err;
      } finally {
        setIsSending(false);
      }
    },
    [noteId, currentUserId]
  );

  return {
    messages,
    isConnected,
    isSending,
    sendMessage,
  };
}
