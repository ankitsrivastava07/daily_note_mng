import { apiFetch } from "../service/apiFetch";


import React, { useState, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import VideoRecorderComponent from './VideoRecorderComponent';

const MAX_FILES = 3;

const ALLOWED_EXTENSIONS = ['.png', '.gif', '.jpg', '.jpeg', '.pdf'];
const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/gif',
  'image/jpeg',
  'application/pdf',
]);

const CATEGORY_TYPES = [
  { value: 'LECTURE_NOTE', label: '📚 Lecture / Study Note' },
  { value: 'MEETING_SUMMARY', label: '💼 Meeting Summary' },
  { value: 'BUG_REPORT', label: '🐞 Bug / Issue Report' },
  { value: 'QUICK_IDEA', label: '💡 Quick Idea / Brainstorm' },
  { value: 'TUTORIAL_DEMO', label: '🎥 Tutorial / Screen Demo' },
  { value: 'PERSONAL', label: '📝 Personal Reminder' },
  { value: 'Others', label: 'Others' },
];

interface CreateShortNoteProps {
  redirectDelayMs?: number;
}

const isAllowedFile = (file: File): boolean => {
  const lowerName = file.name.toLowerCase();
  const hasAllowedExt = ALLOWED_EXTENSIONS.some((ext) =>
    lowerName.endsWith(ext)
  );

  const mime = (file.type || '').toLowerCase();
  const hasAllowedMime = !mime || ALLOWED_MIME_TYPES.has(mime);

  return hasAllowedExt && hasAllowedMime;
};

export const CreateShortNote: React.FC<CreateShortNoteProps> = ({
  redirectDelayMs = 700,
}) => {
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [categoryType, setCategoryType] = useState<string>('LECTURE_NOTE');
  const [content, setContent] = useState('');
  const [attachedVideoKey, setAttachedVideoKey] = useState<string | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadedDocNames, setUploadedDocNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const submittingRef = useRef(false);

  const dmsApiBaseUrl =
    import.meta.env.VITE_DMS_API_BASE_URL || 'http://localhost:9095';

  const apiBaseUrl =
    import.meta.env.VITE_API_BASE_URL || 'http://localhost:9091';

  const userId = localStorage.getItem('userId') || 'unknown_user';
  const accessToken = localStorage.getItem('accessToken') || '';

  const recorderReferenceId = useMemo(
    () => `${categoryType.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_ref_${Date.now()}`,
    [categoryType]
  );

  const handleVideoUploadSuccess = (fileName: string) => {
    setAttachedVideoKey(fileName);
    setSuccessMsg('Video recording attached successfully.');
  };

  // ==========================================
  // UPLOAD SINGLE ATTACHMENT TO DMS
  // ==========================================

  const uploadSingleAttachmentToDms = async (
    file: File,
    refId: string
  ) => {
    const contentType = file.type || 'application/octet-stream';

    const presignUrl =
      `${dmsApiBaseUrl}/api/v1/${encodeURIComponent(refId)}/file/dms/presigned` +
      `?fileName=${encodeURIComponent(file.name)}` +
      `&contentType=${encodeURIComponent(contentType)}`;

    const presignRes = await apiFetch(presignUrl, {
      method: 'GET',
      headers: {
        userId,
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!presignRes.ok) {
      throw new Error(
        `Presigned URL request failed: ${presignRes.status}`
      );
    }

    const payload = await presignRes.json();
    const firstItem = payload?.data?.[0];

    const uploadUrl: string | undefined =
      typeof firstItem === 'string'
        ? firstItem
        : firstItem?.uploadUrl || firstItem?.url;

    if (!uploadUrl) {
      throw new Error('Presigned upload URL missing in response');
    }

    // Upload directly to S3

    const s3Res = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
      },
      body: file,
    });

    if (!s3Res.ok) {
      const s3Err = await s3Res.text().catch(() => '');

      throw new Error(
        `S3 PUT failed: ${s3Res.status} ${s3Err}`
      );
    }

    return { uploadUrl };
  };

  // ==========================================
  // UPLOAD ALL ATTACHMENTS
  // ==========================================

  const uploadAllAttachmentsToDms = async (
    files: File[],
    refId: string
  ) => {
    if (files.length === 0) return;

    setUploadingFile(true);
    setError(null);

    const uploaded: string[] = [];

    try {
      for (const file of files) {
        await uploadSingleAttachmentToDms(file, refId);

        uploaded.push(file.name);
        setUploadedDocNames([...uploaded]);
      }
    } catch (err) {
      console.error('Attachment upload error:', err);

      setError(
        'Kuch attachments upload nahi ho paayi. Please try again.'
      );

      throw err;
    } finally {
      setUploadingFile(false);
    }
  };

  // ==========================================
  // FILE SELECTION
  // ==========================================

  const handleFileChange = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const incoming = Array.from(e.target.files || []);

    if (incoming.length === 0) return;

    setError(null);

    const validFiles: File[] = [];
    const invalidFiles: string[] = [];

    for (const file of incoming) {
      if (isAllowedFile(file)) {
        validFiles.push(file);
      } else {
        invalidFiles.push(file.name);
      }
    }

    const remainingSlots = MAX_FILES - selectedFiles.length;
    const allowedToAdd = validFiles.slice(
      0,
      Math.max(0, remainingSlots)
    );

    if (allowedToAdd.length > 0) {
      setSelectedFiles((prev) => [
        ...prev,
        ...allowedToAdd,
      ]);
    }

    const messages: string[] = [];

    if (invalidFiles.length > 0) {
      messages.push(
        `Sirf PNG, GIF, JPG aur PDF files allowed hain: ${invalidFiles.join(', ')}`
      );
    }

    if (remainingSlots <= 0) {
      messages.push(
        `Maximum ${MAX_FILES} files hi attach kar sakte hain.`
      );
    } else if (validFiles.length > remainingSlots) {
      messages.push(
        `Sirf ${MAX_FILES} files allowed hain — extra files ignore kar di gayi hain.`
      );
    }

    if (messages.length > 0) {
      setError(messages.join(' | '));
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // ==========================================
  // REMOVE ATTACHMENT
  // ==========================================

  const handleRemoveAttachment = (indexToRemove: number) => {
    setSelectedFiles((prev) => {
      const removedFile = prev[indexToRemove];

      if (removedFile) {
        setUploadedDocNames((docs) =>
          docs.filter((name) => name !== removedFile.name)
        );
      }

      return prev.filter(
        (_, idx) => idx !== indexToRemove
      );
    });

    setError(null);
  };

  // ==========================================
  // RESET FORM
  // ==========================================

  const resetForm = () => {
    setTitle('');
    setCategoryType('LECTURE_NOTE');
    setContent('');
    setAttachedVideoKey(null);
    setSelectedFiles([]);
    setUploadedDocNames([]);
    setError(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // ==========================================
  // CREATE SHORT NOTE
  // ==========================================

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (submittingRef.current || uploadingFile || loading) {
      return;
    }

    if (selectedFiles.length > MAX_FILES) {
      setError(`Maximum ${MAX_FILES} files hi upload kar sakte hain.`);
      return;
    }

    if (!selectedFiles.every(isAllowedFile)) {
      setError(
        'Sirf PNG, GIF, JPG aur PDF files hi upload kar sakte hain.'
      );
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    const refId =
      attachedVideoKey || selectedFiles.length > 0
        ? recorderReferenceId
        : `${categoryType.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Date.now()}`;

    const payload = {
      title: title.trim(),
      categoryType,
      content: content.trim(),
      videoKey: attachedVideoKey,
      referenceId: refId,
      userId,
      attachement: selectedFiles.length,
    };

    try {
      // 1. CREATE SHORT NOTE

      const response = await apiFetch(
        `${apiBaseUrl}/api/v1/short-note/create`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            "Authorization": `Bearer ${accessToken || ''}`,
            "userId": userId,
          },
          body: JSON.stringify(payload),
        }
      );

      const data = await response.json().catch(() => ({}));

      if (response.status === 409) {
        throw new Error(
          data.message || 'Duplicate note conflict.'
        );
      }

      if (!response.ok) {
        throw new Error(
          data.message || `Server error: ${response.status}`
        );
      }

      if (data.success === false || data.status === false) {
        throw new Error(
          data.message || 'Unable to create short note.'
        );
      }

      // 2. GET CREATED NOTE ID

      const createdNoteId =
        data?.data?.id ?? data?.id;

      const noteRefId =
        createdNoteId || data?.data?.referenceId || refId;

      if (!createdNoteId) {
        throw new Error(
          'Short note created, but note ID is missing in API response.'
        );
      }

      // 3. UPLOAD ATTACHMENTS TO DMS

      if (selectedFiles.length > 0) {
        await uploadAllAttachmentsToDms(
          selectedFiles,
          String(noteRefId)
        );
      }

      // 4. SUCCESS MESSAGE

      setSuccessMsg(
        'Short note created successfully. Redirecting...'
      );

      // 5. RESET FORM

      resetForm();

      // 6. REDIRECT TO SHORT NOTE VIEW

      const targetRoute =
        `/short-note/${encodeURIComponent(String(createdNoteId))}`;

      window.setTimeout(() => {
        navigate(targetRoute, {
          state: {
            noteId: createdNoteId,
            referenceId: noteRefId,
            createdNote: data?.data ?? data,
          },
        });
      }, redirectDelayMs);

    } catch (err: any) {
      console.error('Save error:', err);

      setError(
        err.message || 'Unable to save this time. Try again.'
      );
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  // ==========================================
  // UI
  // ==========================================

  return (
    <div style={styles.container}>
      <h2 style={styles.heading}>
        ✨ Create Short Note with Studio Recording
      </h2>

      {error && (
        <div style={styles.errorBanner}>
          {error}
        </div>
      )}

      {successMsg && (
        <div style={styles.successBanner}>
          {successMsg}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        onKeyDown={(e) => {
          if (
            e.key === 'Enter' &&
            (e.target as HTMLElement).tagName === 'BUTTON'
          ) {
            e.preventDefault();
          }
        }}
        style={styles.form}
      >
        <div style={styles.row}>
          <div style={{ ...styles.inputGroup, flex: 2 }}>
            <label style={styles.label}>
              Note Title
            </label>

            <input
              type="text"
              placeholder="Enter quick title..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              style={styles.textInput}
            />
          </div>

          <div style={{ ...styles.inputGroup, flex: 1 }}>
            <label style={styles.label}>
              Category Type
            </label>

            <select
              value={categoryType}
              onChange={(e) =>
                setCategoryType(e.target.value)
              }
              required
              style={styles.selectInput}
            >
              {CATEGORY_TYPES.map((cat) => (
                <option
                  key={cat.value}
                  value={cat.value}
                >
                  {cat.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={styles.inputGroup}>
          <label style={styles.label}>
            Note Content / Description
          </label>

          <textarea
            placeholder="Write your quick note here..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={4}
            required
            style={styles.textarea}
          />
        </div>

        <div style={styles.attachmentSection}>
          <label style={styles.label}>
            📎 File Attachment ({selectedFiles.length}/{MAX_FILES} max — PNG, GIF, JPG, PDF only)
          </label>

          <div style={styles.attachmentRow}>
            <input
              type="file"
              multiple
              accept=".png,.gif,.jpg,.jpeg,.pdf,image/png,image/gif,image/jpeg,application/pdf"
              ref={fileInputRef}
              onChange={handleFileChange}
              style={{ display: 'none' }}
            />

            <button
              type="button"
              disabled={
                uploadingFile ||
                loading ||
                selectedFiles.length >= MAX_FILES
              }
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              style={{
                ...styles.attachBtn,
                opacity:
                  selectedFiles.length >= MAX_FILES
                    ? 0.5
                    : 1,
                cursor:
                  selectedFiles.length >= MAX_FILES
                    ? 'not-allowed'
                    : 'pointer',
              }}
            >
              {uploadingFile
                ? 'Uploading...'
                : `📎 Attach Files (${selectedFiles.length}/${MAX_FILES})`}
            </button>

            {selectedFiles.map((file, idx) => {
              const isUploaded =
                uploadedDocNames.includes(file.name);

              return (
                <div
                  key={`${file.name}-${idx}`}
                  style={styles.fileChip}
                >
                  <span>
                    {file.name}
                    {isUploaded
                      ? ' ✓'
                      : uploadingFile
                        ? ' (uploading...)'
                        : ''}
                  </span>

                  <button
                    type="button"
                    disabled={uploadingFile || loading}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleRemoveAttachment(idx);
                    }}
                    style={styles.removeBtn}
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div style={styles.attachmentSection}>
          <label style={styles.label}>
            🎥 Live Video Recorder Studio
          </label>

          {attachedVideoKey ? (
            <div style={styles.successBadge}>
              <span>
                ✅ Video Attached: {attachedVideoKey}
              </span>

              <div style={styles.actionGroup}>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setAttachedVideoKey(null);
                  }}
                  style={styles.removeBtn}
                >
                  Record Again / Change
                </button>
              </div>
            </div>
          ) : (
            <div
              style={styles.recorderContainer}
              onClick={(e) => e.stopPropagation()}
            >
              <VideoRecorderComponent
                referenceId={recorderReferenceId}
                onUploadSuccess={handleVideoUploadSuccess}
              />
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={loading || uploadingFile}
          style={{
            ...styles.submitBtn,
            opacity: loading ? 0.7 : 1,
            cursor: loading ? 'wait' : 'pointer',
          }}
        >
          {loading
            ? 'Saving Note...'
            : 'Save Short Note'}
        </button>
      </form>
    </div>
  );
};

// ==========================================
// STYLES
// ==========================================

const styles: Record<string, React.CSSProperties> = {
  container: {
    maxWidth: '800px',
    margin: '40px auto',
    backgroundColor: '#121214',
    border: '1px solid #27272a',
    borderRadius: '12px',
    padding: '32px',
    color: '#ffffff',
    fontFamily: 'Inter, system-ui, sans-serif',
    boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
  },

  heading: {
    fontSize: '20px',
    fontWeight: 700,
    marginBottom: '24px',
    color: '#f4f4f5',
  },

  errorBanner: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    border: '1px solid #ef4444',
    color: '#ef4444',
    padding: '10px 14px',
    borderRadius: '6px',
    fontSize: '13px',
    marginBottom: '16px',
  },

  successBanner: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    border: '1px solid #10b981',
    color: '#34d399',
    padding: '10px 14px',
    borderRadius: '6px',
    fontSize: '13px',
    marginBottom: '16px',
  },

  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '20px',
  },

  row: {
    display: 'flex',
    gap: '16px',
    flexWrap: 'wrap',
  },

  inputGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },

  label: {
    fontSize: '13px',
    fontWeight: 600,
    color: '#a1a1aa',
  },

  textInput: {
    backgroundColor: '#18181b',
    border: '1px solid #27272a',
    borderRadius: '8px',
    padding: '12px',
    color: '#ffffff',
    fontSize: '14px',
    outline: 'none',
  },

  selectInput: {
    backgroundColor: '#18181b',
    border: '1px solid #27272a',
    borderRadius: '8px',
    padding: '12px',
    color: '#ffffff',
    fontSize: '14px',
    outline: 'none',
    cursor: 'pointer',
  },

  textarea: {
    backgroundColor: '#18181b',
    border: '1px solid #27272a',
    borderRadius: '8px',
    padding: '12px',
    color: '#ffffff',
    fontSize: '14px',
    outline: 'none',
    resize: 'vertical',
  },

  attachmentSection: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },

  attachmentRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    flexWrap: 'wrap',
  },

  attachBtn: {
    backgroundColor: '#27272a',
    color: '#f4f4f5',
    border: '1px solid #3f3f46',
    borderRadius: '8px',
    padding: '10px 16px',
    fontSize: '13px',
    fontWeight: 600,
    cursor: 'pointer',
  },

  fileChip: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    backgroundColor: '#18181b',
    border: '1px solid #27272a',
    padding: '8px 12px',
    borderRadius: '6px',
    fontSize: '13px',
    color: '#e4e4e7',
  },

  successBadge: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '12px',
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    border: '1px solid #10b981',
    color: '#34d399',
    padding: '12px 16px',
    borderRadius: '8px',
    fontSize: '13px',
  },

  actionGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '14px',
  },

  removeBtn: {
    background: 'transparent',
    border: 'none',
    color: '#ef4444',
    cursor: 'pointer',
    fontWeight: 600,
    fontSize: '12px',
  },

  recorderContainer: {
    borderRadius: '8px',
    overflow: 'hidden',
    border: '1px solid #27272a',
  },

  submitBtn: {
    backgroundColor: '#3b82f6',
    color: '#ffffff',
    border: 'none',
    borderRadius: '8px',
    padding: '12px 20px',
    fontSize: '14px',
    fontWeight: 600,
    cursor: 'pointer',
    marginTop: '10px',
    transition: 'background 0.2s',
  },
};

export default CreateShortNote;
