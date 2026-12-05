
import { useEffect, useRef, useState } from "react";
import { useNoteCollaboration } from "./hooks/useNoteCollaboration";

const ALLOWED_EXTENSIONS = /\.(jpe?g|png|gif|pdf)$/i;

interface Props {
  noteId: string;
  currentUserId?: string;
}

export default function NoteCollaborationPanel({
  noteId,
  currentUserId = "ankit0397",
}: Props) {
  const validNoteId = noteId?.trim() || "";
  const {
    messages,
    isConnected,
    isSending,
    sendMessage,
  } = useNoteCollaboration(validNoteId, currentUserId);

  const [inputText, setInputText] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sendError, setSendError] = useState("");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll when messages arrive
  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages]);

  // Validate and select file
  const handleFileSelect = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!ALLOWED_EXTENSIONS.test(file.name)) {
      setSendError("Only JPG, PNG, GIF, or PDF files are allowed.");
      event.target.value = "";
      return;
    }

    setSelectedFile(file);
    setSendError("");
  };

  // Send chat message
  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!validNoteId) {
      setSendError(
        "Note ID is missing. Please reopen the selected note."
      );

      console.error("Chat send failed: Missing noteId", {
        noteId,
      });

      return;
    }

    if (!inputText.trim() && !selectedFile) {
      return;
    }

    if (!currentUserId?.trim()) {
      setSendError("User ID is missing.");
      return;
    }

    setSendError("");

    try {
      console.log("Sending chat message:", {
        noteId: validNoteId,
        senderId: currentUserId,
        message: inputText.trim(),
        fileName: selectedFile?.name ?? null,
      });

      await sendMessage(inputText.trim(), selectedFile);

      setInputText("");
      setSelectedFile(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (error) {
      console.error("Chat message sending failed:", error);

      setSendError(
        error instanceof Error
          ? error.message
          : "Unable to send message. Please try again."
      );
    }
  };

  // Remove selected file
  const removeSelectedFile = () => {
    setSelectedFile(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    setSendError("");
  };

  // Format timestamp
  const formatTime = (epochMs: string) => {
    const timestamp = Number(epochMs);

    if (!Number.isFinite(timestamp)) {
      return "";
    }

    return new Date(timestamp).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="ndp-container">

      {/* Header */}
      <div className="ndp-header">
        <div className="ndp-title-group">
          <span className="ndp-icon">💬</span>

          <h4 className="ndp-title">
            Live Note Discussion
          </h4>
        </div>

        <span
          className={`ndp-status ${isConnected ? "online" : "offline"
            }`}
        >
          <span className="ndp-dot" />

          {isConnected ? "Live" : "Reconnecting..."}
        </span>
      </div>

      {/* Messages */}
      <div className="ndp-messages">

        {messages.length === 0 && (
          <div className="ndp-empty">
            No messages yet. Share a thought or attach a file!
          </div>
        )}

        {messages.map((msg, index) => {
          const isMine = msg.senderId === currentUserId;

          return (
            <div
              key={
                msg.eventId ||
                `${msg.createdAtEpochMs}-${index}`
              }
              className={`ndp-msg-row ${isMine ? "mine" : "theirs"
                }`}
            >
              <div className="ndp-bubble">

                <div className="ndp-meta">
                  <span className="ndp-sender">
                    {isMine ? "You" : msg.senderId}
                  </span>

                  <span className="ndp-time">
                    {formatTime(msg.createdAtEpochMs)}
                  </span>
                </div>

                {msg.message && (
                  <p className="ndp-text">
                    {msg.message}
                  </p>
                )}

                {/* Attachment */}
                {msg.attachment?.downloadUrl && (
                  <div className="ndp-attachment">

                    {msg.attachment.contentType?.startsWith(
                      "image/"
                    ) ? (
                      <a
                        href={msg.attachment.downloadUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <img
                          src={msg.attachment.downloadUrl}
                          alt={msg.attachment.fileName}
                          className="ndp-preview-img"
                        />
                      </a>
                    ) : (
                      <a
                        href={msg.attachment.downloadUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="ndp-file-pill"
                      >
                        📄 {msg.attachment.fileName}
                      </a>
                    )}

                  </div>
                )}

              </div>
            </div>
          );
        })}

        <div ref={bottomRef} />

      </div>

      {/* Selected File */}
      {selectedFile && (
        <div className="ndp-selected-file">
          <span>📎 {selectedFile.name}</span>

          <button
            type="button"
            className="ndp-remove-file"
            onClick={removeSelectedFile}
            disabled={isSending}
          >
            ✕
          </button>
        </div>
      )}

      {/* Error */}
      {sendError && (
        <div className="ndp-error">
          {sendError}
        </div>
      )}

      {/* Message Input */}
      <form
        className="ndp-input-bar"
        onSubmit={handleSubmit}
      >

        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.gif,.pdf"
          onChange={handleFileSelect}
          hidden
        />

        {/* Attachment Button */}
        <button
          type="button"
          className="ndp-attach-btn"
          title="Attach image or PDF"
          onClick={() => fileInputRef.current?.click()}
          disabled={isSending}
        >
          📎
        </button>

        {/* Text Input */}
        <input
          type="text"
          className="ndp-text-input"
          value={inputText}
          onChange={(event) => {
            setInputText(event.target.value);
            setSendError("");
          }}
          placeholder="Write a message..."
          disabled={isSending}
        />

        {/* Send Button */}
        <button
          type="submit"
          className="ndp-send-btn"
          disabled={
            isSending ||
            !validNoteId ||
            (!inputText.trim() && !selectedFile)
          }
        >
          {isSending ? "Sending..." : "Send ➤"}
        </button>

      </form>
    </div>
  );
}
