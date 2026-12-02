import { useEffect, useRef, useState } from "react";
import { useNoteCollaboration } from "./hooks/useNoteCollaboration";
import "./NoteCollaborationPanel.css";

const ALLOWED_EXTENSIONS = /\.(jpe?g|png|gif|pdf)$/i;

interface Props {
  noteId: string;
  currentUserId?: string;
}

export default function NoteCollaborationPanel({
  noteId,
  currentUserId = "ankit0397",
}: Props) {

  const { messages, isConnected, isSending, sendMessage } =
    useNoteCollaboration(noteId, currentUserId);

  const [inputText, setInputText] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Naya message aate hi automatically bottom par scroll karein
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_EXTENSIONS.test(file.name)) {
      alert("Only JPG, PNG, GIF, or PDF files are allowed.");
      e.target.value = "";
      return;
    }
    setSelectedFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() && !selectedFile) return;

    await sendMessage(inputText, selectedFile);
    setInputText("");
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const formatTime = (epochMs: string) => {
    const num = Number(epochMs);
    if (Number.isNaN(num)) return "";
    return new Date(num).toLocaleTimeString([], {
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
          <h4 className="ndp-title">Live Note Discussion</h4>
        </div>
        <span className={`ndp-status ${isConnected ? "online" : "offline"}`}>
          <span className="ndp-dot" />
          {isConnected ? "Live" : "Reconnecting..."}
        </span>
      </div>

      {/* Messages Feed */}
      <div className="ndp-messages">
        {messages.length === 0 && (
          <div className="ndp-empty">
            No messages yet. Share a thought or attach a file!
          </div>
        )}

        {messages.map((msg, idx) => {
          const isMine = msg.senderId === currentUserId;
          return (
            <div
              key={msg.eventId || idx}
              className={`ndp-msg-row ${isMine ? "mine" : "theirs"}`}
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

                {msg.message && <p className="ndp-text">{msg.message}</p>}

                {msg.attachment?.downloadUrl && (
                  <div className="ndp-attachment">
                    {msg.attachment.contentType?.startsWith("image/") ? (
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

      {/* Selected File Chip */}
      {selectedFile && (
        <div className="ndp-selected-file">
          <span>📎 {selectedFile.name}</span>
          <button
            type="button"
            className="ndp-remove-file"
            onClick={() => {
              setSelectedFile(null);
              if (fileInputRef.current) fileInputRef.current.value = "";
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Input Bar */}
      <form className="ndp-input-bar" onSubmit={handleSubmit}>
        <input
          ref={fileInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.gif,.pdf"
          onChange={handleFileSelect}
          hidden
        />
        <button
          type="button"
          className="ndp-attach-btn"
          title="Attach image or PDF"
          onClick={() => fileInputRef.current?.click()}
          disabled={isSending}
        >
          📎
        </button>

        <input
          type="text"
          className="ndp-text-input"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Write a message..."
          disabled={isSending}
        />

        <button
          type="submit"
          className="ndp-send-btn"
          disabled={isSending || (!inputText.trim() && !selectedFile)}
        >
          {isSending ? "..." : "Send ➤"}
        </button>
      </form>
    </div>
  );
}
