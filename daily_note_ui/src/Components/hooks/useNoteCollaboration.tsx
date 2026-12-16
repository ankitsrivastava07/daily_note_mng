import { apiFetch } from "../../service/apiFetch";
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

  // 1. Load chat history
  useEffect(() => {
    if (!noteId || !API_BASE_URL) return;

    let isMounted = true;

    setMessages([]);

    const loadMessages = async () => {
      try {
        const response = await apiFetch(
          `${API_BASE_URL}/api/v1/collaboration/ws/${encodeURIComponent(
            noteId
          )}/messages`,
          {
          }
        );

        if (!response.ok) {
          throw new Error(
            `History fetch failed: HTTP ${response.status}`
          );
        }

        const data = await response.json();

        if (isMounted && Array.isArray(data)) {
          setMessages(data);
        }
      } catch (error) {
        console.error("Chat history error:", error);
      }
    };

    loadMessages();

    return () => {
      isMounted = false;
    };
  }, [noteId]);

  // 2. WebSocket connection and reconnect
  useEffect(() => {
    if (!noteId) return;

    let isMounted = true;

    const connect = () => {
      if (!isMounted) return;

      // Avoid creating duplicate active connections.
      const existingSocket = wsRef.current;

      if (
        existingSocket &&
        (existingSocket.readyState === WebSocket.OPEN ||
          existingSocket.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }

      console.log("Connecting WebSocket:", noteId);

      const ws = new WebSocket(
        `${WS_BASE_URL}?noteId=${encodeURIComponent(noteId)}`
      );

      wsRef.current = ws;

      ws.onopen = () => {
        if (!isMounted || wsRef.current !== ws) {
          ws.close();
          return;
        }

        console.log("WebSocket connected:", noteId);
        setIsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const incoming: ChatMessage = JSON.parse(event.data);

          if (incoming.noteId !== noteId) {
            console.log("Ignoring message for another note");
            return;
          }

          setMessages((previousMessages) => {
            if (
              incoming.eventId &&
              previousMessages.some(
                (message) => message.eventId === incoming.eventId
              )
            ) {
              return previousMessages;
            }

            return [...previousMessages, incoming];
          });
        } catch (error) {
          console.error(
            "WebSocket message parsing error:",
            event.data,
            error
          );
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

        // Ignore events from an old socket.
        if (wsRef.current !== ws) return;

        wsRef.current = null;

        if (!isMounted) return;

        setIsConnected(false);

        console.log("Reconnecting WebSocket in 3 seconds...");

        reconnectTimerRef.current = window.setTimeout(() => {
          reconnectTimerRef.current = null;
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
        console.log("Closing WebSocket during component cleanup");
        socket.close(1000, "Component cleanup");
      }

      setIsConnected(false);
    };
  }, [noteId]);

  // 3. Upload attachment to S3 through DMS
  const uploadAttachment = async (
    file: File
  ): Promise<AttachmentMetadata> => {
    if (!DMS_API_BASE_URL) {
      throw new Error("DMS API URL is not configured.");
    }

    const presignResponse = await apiFetch(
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

    if (!presignResponse.ok) {
      throw new Error(
        `Presigned URL fetch failed: HTTP ${presignResponse.status}`
      );
    }

    const payload = await presignResponse.json();

    const item = Array.isArray(payload)
      ? payload[0]
      : payload.data?.[0] || payload.uploads?.[0];

    if (!item?.uploadUrl) {
      throw new Error("Invalid presigned upload response.");
    }

    const uploadResponse = await fetch(item.uploadUrl, {
      method: item.method || "PUT",
      headers: {
        "Content-Type": file.type,
      },
      body: file,
    });

    if (!uploadResponse.ok) {
      throw new Error(
        `S3 upload failed: HTTP ${uploadResponse.status}`
      );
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

  // 4. Send message through API Gateway WebSocket
  const sendMessage = useCallback(
    async (text: string, file?: File | null) => {
      if (!text.trim() && !file) return;

      const initialSocket = wsRef.current;

      if (
        !initialSocket ||
        initialSocket.readyState !== WebSocket.OPEN
      ) {
        throw new Error(
          "WebSocket is not connected. Please try again."
        );
      }

      setIsSending(true);

      try {
        let attachment: AttachmentMetadata | undefined;

        if (file) {
          attachment = await uploadAttachment(file);
        }

        // Get the latest socket after upload.
        const socket = wsRef.current;

        if (!socket || socket.readyState !== WebSocket.OPEN) {
          throw new Error(
            "WebSocket disconnected. Please try sending again."
          );
        }

        const payload = {
          action: "sendMessage",
          body: {
            noteId,
            senderId: currentUserId,
            message: text.trim(),
            attachment,
          },
        };

        socket.send(JSON.stringify(payload));

        console.log("Chat message submitted:", {
          noteId,
          senderId: currentUserId,
          readyState: socket.readyState,
        });
      } catch (error) {
        console.error("Send message failed:", error);
        throw error;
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