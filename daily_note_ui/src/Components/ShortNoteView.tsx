import { apiFetch } from "../service/apiFetch";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";

import "./CSS/ShortNoteComponent.css";
import "./CSS/ShortNoteViewCss.css";
import NoteCollaborationPanel from "./NoteCollaborationPanel";
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;
const DMS_API_BASE_URL = import.meta.env.VITE_DMS_API_BASE_URL;

const DEFAULT_USER_ID = "ankit0397";
const MAX_ATTACHMENTS = 3;
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|gif|pdf)$/i;
const ALLOWED_MIME_TYPES = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "application/pdf"
]);

interface Attachment {
    id?: string | number;
    fileName: string;
    downloadUrl: string;
    key?: string;
    contentType?: string;
}

interface PresignedUploadItem {
    fileName: string;
    uploadUrl: string;
    fileId?: string | number;
    objectKey?: string;
    method?: "PUT" | "POST";
    headers?: Record<string, string>;
    fields?: Record<string, string>;
}

interface ShortNote {
    id: string;
    name?: string | null;
    title?: string | null;
    content?: string | null;
    categoryId?: string | null;
    createdAt?: string;
    updatedAt?: string;
    numberOfAttachments?: number;
    downloadUrl: Attachment[];
    [key: string]: any;
}

const isAllowedFile = (file: File): boolean => {
    if (ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
        return true;
    }
    return ALLOWED_EXTENSIONS.test(file.name);
};

// Extract the complete S3 object key from a presigned S3 URL.
// URL query parameters (X-Amz-*) are excluded automatically.
const extractObjectKeyFromUrl = (url: string): string | undefined => {
    try {
        const pathname = new URL(url).pathname;
        return decodeURIComponent(pathname.replace(/^\/+/, "")) || undefined;
    } catch {
        return undefined;
    }
};

const normalizePresignedItems = (payload: any, files: File[]): PresignedUploadItem[] => {
    const rawList = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.data)
            ? payload.data
            : Array.isArray(payload?.data?.uploads)
                ? payload.data.uploads
                : Array.isArray(payload?.uploads)
                    ? payload.uploads
                    : payload?.data && typeof payload.data === "object"
                        ? [payload.data]
                        : payload && typeof payload === "object"
                            ? [payload]
                            : [];

    return rawList
        .map((item: any, index: number) => {
            const matchedFile =
                files.find((f) => f.name === item?.fileName || f.name === item?.originalFileName) ||
                files[index];

            const uploadUrl =
                typeof item === "string"
                    ? item
                    : item?.uploadUrl || item?.presignedUrl || item?.downloadUrl || item?.url;

            if (typeof uploadUrl !== "string" || !uploadUrl.startsWith("http")) {
                return null;
            }

            return {
                fileName: item?.fileName || matchedFile?.name || `file-${index + 1}`,
                uploadUrl,
                fileId:
                    item?.fileId ??
                    (extractObjectKeyFromUrl(uploadUrl) || "")
                        .split("/")
                        .pop()
                        ?.replace(/\.[^/.]+$/, ""),
                objectKey: item?.objectKey || item?.key || extractObjectKeyFromUrl(uploadUrl),
                method: (item?.method || "PUT").toUpperCase() === "POST" ? "POST" : "PUT",
                headers: item?.headers && typeof item.headers === "object" ? item.headers : undefined,
                fields: item?.fields && typeof item.fields === "object" ? item.fields : undefined
            } as PresignedUploadItem;
        })
        .filter((item: PresignedUploadItem | null): item is PresignedUploadItem => item !== null);
};

function ShortNoteView() {
    const { id } = useParams();
    const navigate = useNavigate();
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const attachmentCountRef = useRef<number>(0);

    const [shortNote, setShortNote] = useState<ShortNote | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [attachmentError, setAttachmentError] = useState("");
    const [attachmentLoading, setAttachmentLoading] = useState(false);
    const [openingAttachment, setOpeningAttachment] = useState<string | null>(null);
    const [retryCount, setRetryCount] = useState(0);
    const [deletingId, setDeletingId] = useState<string | number | null>(null);

    // File upload state (max 3 files total: existing + selected)
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [uploadingFiles, setUploadingFiles] = useState(false);
    const [uploadMessage, setUploadMessage] = useState("");
    const [uploadError, setUploadError] = useState("");
    const [attachmentRefreshKey, setAttachmentRefreshKey] = useState(0);

    const handleDeleteShortNote = async () => {
        if (!window.confirm("Are you sure you want to delete this note?")) return;

        const hasAttachments =
            Number(shortNote?.numberOfAttachments || 0) > 0;

        try {
            const noteId = id?.trim() || "";
            const deleteUrl = `${API_BASE_URL}/api/v1/short-note/${encodeURIComponent(noteId)}?attachment=${hasAttachments}`;

            console.info("[ShortNote] Delete URL:", JSON.stringify(deleteUrl));

            const res = await apiFetch(
                deleteUrl,
                {
                    method: "DELETE",
                    headers: {
                        "Content-Type": "application/json",
                        userId: localStorage.getItem("userId") || DEFAULT_USER_ID,
                        Authorization: `Bearer ${localStorage.getItem("accessToken") || ""}`
                    }
                }
            );
            if (!res.ok) {
                const errText = await res.text().catch(() => "");
                throw new Error(errText || `Delete failed (HTTP ${res.status})`);
            }
            navigate("/get-all-short-notes");
        } catch (err: any) {
            console.error("Note delete error:", err);
            alert(err.message || "Failed to delete note.");
        }
    };

    const updateShortNoteAttachmentCount = async (
        noteId: string,
        userId: string,
        attachmentCount: number
    ) => {
        if (!API_BASE_URL) {
            throw new Error("Note API URL is not configured.");
        }

        const patchUrl = `${API_BASE_URL}/api/v1/short-note/${encodeURIComponent(noteId)}?attachment=${encodeURIComponent(String(attachmentCount))}`;

        const patchResponse = await apiFetch(patchUrl, {
            method: "PATCH",
            headers: {
                userId,
                Accept: "application/json"
            }
        });

        if (!patchResponse.ok) {
            const errText = await patchResponse.text().catch(() => "");
            throw new Error(
                errText || `Failed to update attachment count on note (HTTP ${patchResponse.status})`
            );
        }
    };

    const handleAttachmentDeleteReq = async (
        refId: string,
        objectKey: string | undefined
    ) => {
        if (!objectKey) {
            setAttachmentError("S3 Object Key missing. Cannot delete attachment.");
            return;
        }

        if (!window.confirm("Are you sure you want to delete this attachment?")) {
            return;
        }

        try {
            setDeletingId(objectKey);
            setAttachmentError("");

            const userId = localStorage.getItem("userId") || DEFAULT_USER_ID;

            // 1. Delete actual S3 object through backend
            const res = await apiFetch(
                `${DMS_API_BASE_URL}/api/v1/${encodeURIComponent(refId)}/file/dms`,
                {
                    method: "DELETE",
                    headers: {
                        "Content-Type": "application/json",
                        userId
                    },
                    body: JSON.stringify({
                        objectKey: objectKey
                    })
                }
            );

            if (!res.ok) {
                const errText = await res.text().catch(() => "");
                throw new Error(errText || `Delete failed (HTTP ${res.status})`);
            }

            // 2. Remove deleted attachment from UI
            const remaining = (shortNote?.downloadUrl || []).filter(
                attachment => attachment.key !== objectKey
            );

            attachmentCountRef.current = remaining.length;

            setShortNote(prev =>
                prev
                    ? {
                        ...prev,
                        downloadUrl: remaining,
                        numberOfAttachments: remaining.length
                    }
                    : null
            );

            // 3. Update ShortNote attachment count
            await updateShortNoteAttachmentCount(
                refId,
                userId,
                remaining.length
            );

            setUploadMessage("Attachment deleted successfully.");

        } catch (err: any) {
            console.error("Attachment delete error:", err);
            setAttachmentError(
                err.message || "Failed to delete attachment."
            );
        } finally {
            setDeletingId(null);
        }
    };

    // ==========================================
    // EFFECT 1: FETCH SHORT NOTE ONLY (ISOLATED)
    // ==========================================
    useEffect(() => {
        const controller = new AbortController();

        const fetchShortNote = async () => {
            try {
                setLoading(true);
                setError("");
                setShortNote(null);
                attachmentCountRef.current = 0;

                if (!API_BASE_URL) {
                    throw new Error("Note API URL is not configured.");
                }

                if (!id) {
                    throw new Error("Short note ID is missing.");
                }

                const userId = localStorage.getItem("userId") || DEFAULT_USER_ID;
                const noteResponse = await apiFetch(
                    `${API_BASE_URL}/api/v1/short-note/${encodeURIComponent(id)}`,
                    {
                        method: "GET",
                        headers: {
                            userid: userId,
                            Accept: "application/json",
                            Authorization: `Bearer ${localStorage.getItem("accessToken") || ""}`
                        },
                        signal: controller.signal
                    }
                );

                if (!noteResponse.ok) {
                    const status = noteResponse.status;

                    if ([408, 502, 503, 504].includes(status)) {
                        throw new Error(
                            "Request Timeout. The server is taking too long to respond. Please try again."
                        );
                    }

                    const responseText = await noteResponse.text();
                    throw new Error(
                        responseText || `Unable to load short note (HTTP ${status}).`
                    );
                }

                const noteResult = await noteResponse.json();

                if (!noteResult.success || !noteResult.data) {
                    throw new Error(
                        noteResult.message || "Unable to fetch short note."
                    );
                }

                const note = noteResult.data;
                const referenceId = note.id || id;
                attachmentCountRef.current = Number(note.numberOfAttachments) || 0;

                setShortNote({
                    ...note,
                    id: referenceId,
                    downloadUrl: []
                });
            } catch (err: any) {
                // Ignore errors caused by component unmounting
                if (err.name === "AbortError") return;

                // "TypeError: Failed to fetch" lands here
                if (err.message === "Failed to fetch") {
                    setError("Unable to connect to the server. Please check your internet connection.");
                } else {
                    setError(err.message);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        };

        fetchShortNote();
        return () => controller.abort();
    }, [id, retryCount]);

    // ==========================================
    // EFFECT 2: FETCH DMS ATTACHMENTS SEPARATELY
    // ==========================================
    useEffect(() => {
        if (!shortNote?.id || !DMS_API_BASE_URL) return;

        const controller = new AbortController();

        const fetchAttachments = async () => {
            const expectedCount = Math.max(
                attachmentCountRef.current,
                shortNote.numberOfAttachments || 0,
                attachmentRefreshKey > 0 ? 1 : 0
            );

            if (expectedCount <= 0) {
                setAttachmentLoading(false);
                return;
            }

            try {
                setAttachmentLoading(true);
                setAttachmentError("");

                const userId = localStorage.getItem("userId") || DEFAULT_USER_ID;
                const dmsUrl = `${DMS_API_BASE_URL}/api/v1/${encodeURIComponent(shortNote.id)}/file/dms`;

                const minTimerPromise = new Promise((resolve) => setTimeout(resolve, 1000));

                const dmsPromise = apiFetch(dmsUrl, {
                    method: "GET",
                    headers: {
                        userid: userId,
                        Accept: "application/json"
                    },
                    signal: controller.signal
                });

                const [dmsResponse] = await Promise.all([dmsPromise, minTimerPromise]);

                if (!dmsResponse.ok) {
                    throw new Error(
                        (await dmsResponse.text()) ||
                        `DMS API failed: ${dmsResponse.status}`
                    );
                }

                const dmsResult = await dmsResponse.json();

                if (dmsResult.success === false) {
                    throw new Error(dmsResult.message || "DMS retrieval failed.");
                }

                const files = Array.isArray(dmsResult.data)
                    ? dmsResult.data
                    : Array.isArray(dmsResult.data?.files)
                        ? dmsResult.data.files
                        : [];

                const attachments: Attachment[] = files
                    .map((file: any, index: number) => {
                        const downloadUrl =
                            typeof file === "string"
                                ? file
                                : file.downloadUrl ||
                                file.presignedUrl ||
                                file.url;

                        if (
                            typeof downloadUrl !== "string" ||
                            !downloadUrl.startsWith("https://")
                        ) {
                            return null;
                        }

                        const rawName: string =
                            (typeof file === "object" && file !== null
                                ? file.fileName || file.originalFileName || file.name
                                : null) || thisGetFileName(downloadUrl, index);

                        // "777904374274300.jpeg" -> "777904374274300"
                        // Agar backend ko extension ke saath id chahiye to derivedId ki jagah rawName use karo
                        const derivedId = rawName.replace(/\.[^/.]+$/, "");

                        return {
                            id:
                                typeof file === "object" && file !== null
                                    ? file.id ?? file.documentId ?? file.fileId ?? derivedId
                                    : derivedId,
                            fileName: rawName,
                            downloadUrl,
                            key:
                                typeof file === "object" && file !== null
                                    ? file.key || file.objectKey || extractObjectKeyFromUrl(downloadUrl)
                                    : extractObjectKeyFromUrl(downloadUrl),
                            contentType:
                                typeof file === "object" && file !== null
                                    ? file.contentType || file.mimeType || ""
                                    : ""
                        };
                    })
                    .filter((file: Attachment | null): file is Attachment => file !== null);

                if (!controller.signal.aborted) {
                    attachmentCountRef.current = attachments.length;
                    setShortNote((prev) =>
                        prev
                            ? {
                                ...prev,
                                numberOfAttachments: attachments.length,
                                downloadUrl: attachments
                            }
                            : null
                    );
                }
            } catch (dmsError: any) {
                if (dmsError.name !== "AbortError") {
                    console.error("DMS error:", dmsError);
                    if (!controller.signal.aborted) {
                        setAttachmentError(
                            dmsError.message || "Unable to retrieve attachments (502 Timeout)."
                        );
                    }
                }
            } finally {
                if (!controller.signal.aborted) {
                    setAttachmentLoading(false);
                }
            }
        };

        fetchAttachments();
        return () => controller.abort();
    }, [shortNote?.id, attachmentRefreshKey]);

    // ==========================================
    // ATTACHMENT SELECTION & PRESIGNED UPLOAD
    // ==========================================
    const handleOpenFilePicker = () => {
        setUploadError("");
        setUploadMessage("");

        const existingCount = Math.max(0, Number(shortNote?.numberOfAttachments ?? shortNote?.downloadUrl.length) || 0);
        const remainingSlots = MAX_ATTACHMENTS - existingCount - selectedFiles.length;

        if (remainingSlots <= 0) {
            setUploadError(`Maximum ${MAX_ATTACHMENTS} files are allowed per note.`);
            return;
        }

        fileInputRef.current?.click();
    };

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        setUploadError("");
        setUploadMessage("");

        const pickedFiles = Array.from(event.target.files || []);
        event.target.value = "";

        if (pickedFiles.length === 0) return;

        const invalidFiles = pickedFiles.filter((file) => !isAllowedFile(file));
        if (invalidFiles.length > 0) {
            setUploadError(
                `Unsupported file type (${invalidFiles.map((f) => f.name).join(", ")}). Only JPG, PNG, GIF, and PDF files are allowed.`
            );
            return;
        }

        const existingCount = Math.max(0, Number(shortNote?.numberOfAttachments ?? shortNote?.downloadUrl.length) || 0);
        const currentPendingCount = selectedFiles.length;
        const totalAfterAdd = existingCount + currentPendingCount + pickedFiles.length;

        if (totalAfterAdd > MAX_ATTACHMENTS) {
            const allowedNow = Math.max(0, MAX_ATTACHMENTS - existingCount - currentPendingCount);
            setUploadError(
                `Maximum ${MAX_ATTACHMENTS} files allowed in total. You currently have ${existingCount} uploaded and ${currentPendingCount} selected (can add ${allowedNow} more).`
            );
            return;
        }

        const deduped = [...selectedFiles];
        for (const file of pickedFiles) {
            const exists = deduped.some(
                (item) => item.name === file.name && item.size === file.size
            );
            if (!exists) {
                deduped.push(file);
            }
        }

        setSelectedFiles(deduped);
    };

    const handleRemoveSelectedFile = (indexToRemove: number) => {
        setUploadError("");
        setSelectedFiles((prev) => prev.filter((_, idx) => idx !== indexToRemove));
    };

    const fetchPresignedUrls = async (
        referenceId: string,
        userId: string,
        files: File[]
    ): Promise<PresignedUploadItem[]> => {
        const params = new URLSearchParams();
        files.forEach((file) => {
            params.append("fileName", file.name);
        });
        const commonContentType = files[0]?.type || "application/octet-stream";
        params.append("contentType", commonContentType);

        const presignUrl = `${DMS_API_BASE_URL}/api/v1/${encodeURIComponent(referenceId)}/file/dms/presigned?${params.toString()}`;

        const presignResponse = await apiFetch(presignUrl, {
            method: "GET",
            headers: {
                userId,
                Accept: "application/json"
            }
        });

        if (!presignResponse.ok) {
            const errText = await presignResponse.text().catch(() => "");
            throw new Error(
                errText || `Failed to get presigned URLs (HTTP ${presignResponse.status})`
            );
        }

        const presignPayload = await presignResponse.json();
        const items = normalizePresignedItems(presignPayload, files);

        if (items.length !== files.length) {
            throw new Error("Could not match presigned URLs for all selected files.");
        }

        return items;
    };

    const uploadSingleViaPresignedUrl = async (file: File, presigned: PresignedUploadItem) => {
        if (presigned.method === "POST" && presigned.fields) {
            const formData = new FormData();
            Object.entries(presigned.fields).forEach(([key, val]) => {
                formData.append(key, val);
            });
            formData.append("file", file);

            const s3Response = await fetch(presigned.uploadUrl, {
                method: "POST",
                body: formData
            });

            if (!s3Response.ok) {
                const errText = await s3Response.text().catch(() => "");
                throw new Error(
                    `S3 upload failed for ${file.name} (HTTP ${s3Response.status}) ${errText}`
                );
            }
            return;
        }

        const headers: Record<string, string> = { ...(presigned.headers || {}) };
        if (!headers["Content-Type"] && file.type) {
            headers["Content-Type"] = file.type;
        }

        const s3Response = await fetch(presigned.uploadUrl, {
            method: "PUT",
            headers,
            body: file
        });

        if (!s3Response.ok) {
            const errText = await s3Response.text().catch(() => "");
            throw new Error(
                `S3 upload failed for ${file.name} (HTTP ${s3Response.status}) ${errText}`
            );
        }
    };

    const handleUploadAttachments = async () => {
        if (!shortNote?.id) return;

        if (!DMS_API_BASE_URL) {
            setUploadError("DMS API URL is not configured.");
            return;
        }

        if (selectedFiles.length === 0) {
            setUploadError("Please select at least one JPG, PNG, GIF, or PDF file.");
            return;
        }

        const existingCount = Math.max(0, Number(shortNote.numberOfAttachments ?? shortNote.downloadUrl.length) || 0);
        if (existingCount + selectedFiles.length > MAX_ATTACHMENTS) {
            setUploadError(`Maximum ${MAX_ATTACHMENTS} files are allowed per note.`);
            return;
        }

        try {
            setUploadingFiles(true);
            setUploadError("");
            setUploadMessage("");

            const userId = localStorage.getItem("userId") || DEFAULT_USER_ID;

            // 1. GET presigned URLs
            const presignedItems = await fetchPresignedUrls(shortNote.id, userId, selectedFiles);

            // 2. Upload files directly to S3 in parallel
            await Promise.all(
                selectedFiles.map((file, idx) =>
                    uploadSingleViaPresignedUrl(file, presignedItems[idx])
                )
            );

            // 3. Extract complete S3 object keys from the presigned URLs.
            const uploadedObjectKeys = presignedItems.map((item) =>
                extractObjectKeyFromUrl(item.uploadUrl)
            );

            if (uploadedObjectKeys.some((key) => !key)) {
                throw new Error("Unable to extract S3 object key from upload URL.");
            }

            console.log("Uploaded S3 object keys:", uploadedObjectKeys);

            // 4. Update attachment count on Short Note
            const uploadedCount = selectedFiles.length;
            const newAttachmentCount = existingCount + uploadedCount;
            await updateShortNoteAttachmentCount(shortNote.id, userId, newAttachmentCount);

            setSelectedFiles([]);
            setUploadMessage(
                `${uploadedCount} file${uploadedCount > 1 ? "s" : ""} uploaded and saved successfully.`
            );
            attachmentCountRef.current = newAttachmentCount;
            setShortNote((prev) =>
                prev ? { ...prev, numberOfAttachments: newAttachmentCount } : null
            );
            setAttachmentRefreshKey((prev) => prev + 1);
        } catch (err: any) {
            console.error("Attachment upload flow error:", err);
            setUploadError(err.message || "Failed to complete attachment upload.");
        } finally {
            setUploadingFiles(false);
        }
    };

    // ==========================================
    // GET FILE NAME FROM PRESIGNED URL
    // ==========================================
    const thisGetFileName = (url: string, index: number) => {
        try {
            const pathname = new URL(url).pathname;
            const encodedName = pathname.split("/").pop();

            if (!encodedName) {
                return `Attachment ${index + 1}`;
            }

            let fileName = decodeURIComponent(encodedName);
            const uuidPrefix =
                /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}_/i;

            fileName = fileName.replace(uuidPrefix, "");
            return fileName || `Attachment ${index + 1}`;
        } catch {
            return `Attachment ${index + 1}`;
        }
    };

    // ==========================================
    // FORMAT DATE IN IST
    // ==========================================
    const formatDate = (dateValue?: string) => {
        if (!dateValue) return "Not available";
        const date = new Date(dateValue);

        if (Number.isNaN(date.getTime())) {
            return "Invalid date";
        }

        return date.toLocaleString("en-IN", {
            day: "2-digit",
            month: "long",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
            timeZone: "Asia/Kolkata"
        });
    };

    // ==========================================
    // CHECK IMAGE
    // ==========================================
    const isImage = (attachment: Attachment) => {
        if (attachment.contentType?.startsWith("image/")) {
            return true;
        }
        return /\.(jpg|jpeg|png|gif|webp|bmp|svg)$/i.test(attachment.fileName);
    };

    // ==========================================
    // OPEN DOCUMENT ATTACHMENT
    // ==========================================
    const handleOpenDocument = (attachment: Attachment) => {
        setOpeningAttachment(attachment.downloadUrl);

        const documentWindow = window.open(attachment.downloadUrl, "_blank");

        if (!documentWindow) {
            setOpeningAttachment(null);
            setAttachmentError(
                "The document could not be opened. Please allow pop-ups and try again."
            );
            return;
        }

        let spinnerCleared = false;
        const clearSpinner = () => {
            if (spinnerCleared) return;
            spinnerCleared = true;
            window.clearTimeout(fallbackTimer);
            setOpeningAttachment((current) =>
                current === attachment.downloadUrl ? null : current
            );
        };

        const fallbackTimer = window.setTimeout(clearSpinner, 15000);

        try {
            documentWindow.addEventListener("load", clearSpinner, { once: true });
        } catch {
            // Fallback timer handles cleanup
        }
    };

    // ==========================================
    // RENDER CLICKABLE URLS
    // ==========================================
    const renderContentLine = (line: string, index: number) => {
        const urlPattern = /(https?:\/\/[^\s]+)/g;
        const parts = line.split(urlPattern);

        return (
            <p className="short-note-content-line" key={index}>
                {parts.map((part, partIndex) => {
                    if (/^https?:\/\//i.test(part)) {
                        const cleanUrl = part.replace(/[.,;!?]+$/, "");

                        return (
                            <a
                                key={partIndex}
                                href={cleanUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="short-note-link"
                            >
                                {cleanUrl} ↗
                            </a>
                        );
                    }

                    return <span key={partIndex}>{part}</span>;
                })}
            </p>
        );
    };

    // ==========================================
    // LOADING & ERROR STATES
    // ==========================================
    if (loading) {
        return (
            <main className="short-note-view-container">
                <div className="short-note-state">
                    <span className="short-note-spinner" />
                    <h3>Loading ...</h3>
                </div>
            </main>
        );
    }

    if (error) {
        return (
            <main className="short-note-view-container">
                <div className="short-note-state short-note-error-card">
                    <h2>Unable to load note</h2>
                    <h4>{error}</h4>
                    <div
                        className="short-note-error-actions"
                        style={{
                            display: "flex",
                            flexWrap: "wrap",
                            justifyContent: "center",
                            alignItems: "center",
                            gap: "12px",
                            marginTop: "18px"
                        }}
                    >
                        <button
                            type="button"
                            onClick={() => {
                                setError("");
                                setLoading(true);
                                setRetryCount((current) => current + 1);
                            }}
                            style={{
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                gap: "8px",
                                padding: "10px 20px",
                                border: "1px solid #0d6efd",
                                borderRadius: "8px",
                                backgroundColor: "#0d6efd",
                                color: "#ffffff",
                                fontSize: "14px",
                                fontWeight: 600,
                                lineHeight: 1.5,
                                cursor: "pointer",
                                boxShadow: "0 2px 6px rgba(13, 110, 253, 0.2)"
                            }}
                        >
                            <span aria-hidden="true">↻</span>
                            Try Again
                        </button>
                        <Link
                            to="/get-all-short-notes"
                            className="short-note-back-button"
                        >
                            ← Back to Short Notes
                        </Link>
                    </div>
                </div>
            </main>
        );
    }

    if (!shortNote) {
        return (
            <main className="short-note-view-container">
                <div className="short-note-state">
                    <h2>Short note not found</h2>
                    <Link to="/get-all-short-notes">Back to Short Notes</Link>
                </div>
            </main>
        );
    }

    const contentLines = (shortNote.content || "")
        .split(/\r?\n/)
        .filter((line: string) => line.trim() !== "");

    const existingAttachmentCount = Math.max(0, Number(shortNote.numberOfAttachments ?? shortNote.downloadUrl.length) || 0);
    const totalUsedSlots = existingAttachmentCount + selectedFiles.length;
    const isLimitReached = totalUsedSlots >= MAX_ATTACHMENTS;

    return (
        <>
            <style>{`
                .short-note-error-actions {
                    display: flex;
                    flex-wrap: wrap;
                    justify-content: center;
                    align-items: center;
                    gap: 10px;
                    margin-top: 16px;
                }
                .short-note-error-actions button {
                    cursor: pointer;
                    font: inherit;
                }
                .short-note-document-open-button {
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    border: 0;
                    padding: 8px;
                    background: transparent;
                    font-size: 2.5rem;
                    cursor: pointer;
                }
                .short-note-document-open-button:disabled {
                    cursor: wait;
                    opacity: 0.75;
                }
                .short-note-document-spinner {
                    display: inline-block;
                    width: 28px;
                    height: 28px;
                    border: 3px solid rgba(100, 116, 139, 0.25);
                    border-top-color: currentColor;
                    border-radius: 50%;
                    animation: short-note-document-spin 0.75s linear infinite;
                }
                .short-note-attachment-loading {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    gap: 8px;
                    padding: 18px 0;
                    color: #64748b;
                    text-align: center;
                }
                .short-note-dms-loading-gif {
                    display: block;
                    width: 150px;
                    height: 115px;
                    max-width: 100%;
                    object-fit: contain;
                }
                .short-note-attachment-loading p {
                    margin: 0;
                }
                .short-note-attachments-header {
                    display: flex;
                    flex-wrap: wrap;
                    align-items: center;
                    justify-content: space-between;
                    gap: 12px;
                    margin-bottom: 12px;
                }
                .short-note-attachment-upload-controls {
                    display: flex;
                    flex-wrap: wrap;
                    align-items: center;
                    gap: 10px;
                }
                .short-note-attach-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    padding: 8px 14px;
                    border: 1px solid #0d6efd;
                    border-radius: 8px;
                    background-color: #ffffff;
                    color: #0d6efd;
                    font-size: 13px;
                    font-weight: 600;
                    cursor: pointer;
                }
                .short-note-attach-btn:hover:not(:disabled) {
                    background-color: #f0f6ff;
                }
                .short-note-attach-btn:disabled {
                    opacity: 0.55;
                    cursor: not-allowed;
                }
                .short-note-upload-submit-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    padding: 8px 14px;
                    border: 1px solid #198754;
                    border-radius: 8px;
                    background-color: #198754;
                    color: #ffffff;
                    font-size: 13px;
                    font-weight: 600;
                    cursor: pointer;
                }
                .short-note-upload-submit-btn:disabled {
                    opacity: 0.65;
                    cursor: not-allowed;
                }
                .short-note-selected-files-box {
                    margin-top: 10px;
                    margin-bottom: 12px;
                    padding: 10px 12px;
                    border: 1px dashed #cbd5e1;
                    border-radius: 8px;
                    background-color: #f8fafc;
                }
                .short-note-selected-file-chip {
                    display: inline-flex;
                    align-items: center;
                    gap: 8px;
                    padding: 4px 10px;
                    margin: 4px 6px 4px 0;
                    border-radius: 6px;
                    background-color: #e2e8f0;
                    color: #0f172a;
                    font-size: 12px;
                    font-weight: 500;
                }
                .short-note-remove-file-btn {
                    border: 0;
                    background: transparent;
                    color: #dc2626;
                    font-weight: 700;
                    cursor: pointer;
                    padding: 0 2px;
                }
                @keyframes short-note-document-spin {
                    to { transform: rotate(360deg); }
                }
            `}</style>
            <main className="short-note-view-container">
                <div className="short-note-view-topbar">
                    <Link to="/get-all-short-notes" className="short-note-back-button">
                        ← Back to Short Notes
                    </Link>
                    <div className="short-note-view-actions">
                        <button
                            type="button"
                            className="sn-delete-button"
                            onClick={handleDeleteShortNote}
                            aria-label={`Delete ${shortNote.title || "note"}`}
                        >
                            Delete
                        </button>
                        <Link to={`/short-note/${shortNote.id}/update`} className="short-note-edit-button">
                            ✎ Edit Note
                        </Link>
                    </div>
                </div>

                <article className="short-note-detail-card">
                    <div className="short-note-detail-header">
                        <div className="short-note-detail-meta">
                            <span className="short-note-category-badge">
                                {shortNote.categoryId || "Uncategorized"}
                            </span>
                            <span className="short-note-type">SHORT NOTE</span>
                        </div>
                        <h1 className="short-note-detail-title">
                            {shortNote.title || "Untitled Note"}
                        </h1>
                        <p className="short-note-detail-subtitle">Your saved note and information</p>
                    </div>

                    <div className="short-note-detail-divider" />

                    <section className="short-note-detail-body">
                        <h3 className="short-note-section-title">Note Content</h3>
                        {contentLines.length > 0 ? (
                            <div className="short-note-formatted-content">
                                {contentLines.map((line: string, index: number) =>
                                    renderContentLine(line, index)
                                )}
                            </div>
                        ) : (
                            <p className="short-note-no-content">No content available.</p>
                        )}
                    </section>

                    {/* DMS ATTACHMENTS SECTION */}
                    <div className="short-note-detail-divider" />
                    <section className="short-note-attachments">
                        <div className="short-note-attachments-header">
                            <h3 className="short-note-section-title" style={{ margin: 0 }}>
                                {attachmentLoading
                                    ? `Attachments (Max ${MAX_ATTACHMENTS})`
                                    : `Attachments (${existingAttachmentCount}/${MAX_ATTACHMENTS})`}
                            </h3>

                            <div className="short-note-attachment-upload-controls">
                                <button
                                    type="button"
                                    className="btn btn-sm btn-primary"
                                    onClick={() => setAttachmentRefreshKey((prev) => prev + 1)}
                                    disabled={attachmentLoading || uploadingFiles || existingAttachmentCount === 0}
                                    title={existingAttachmentCount === 0 ? "No attachments to refresh" : "Refresh attachments"}
                                    aria-label="Refresh attachments"
                                >
                                    {attachmentLoading ? "Refreshing..." : "↻ Refresh"}
                                </button>

                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    multiple
                                    accept=".jpg,.jpeg,.png,.gif,.pdf,image/jpeg,image/png,image/gif,application/pdf"
                                    onChange={handleFileChange}
                                    style={{ display: "none" }}
                                />

                                <button
                                    type="button"
                                    className="short-note-attach-btn"
                                    onClick={handleOpenFilePicker}
                                    disabled={uploadingFiles || isLimitReached}
                                    title={
                                        isLimitReached
                                            ? `Maximum ${MAX_ATTACHMENTS} files allowed`
                                            : "Select JPG, PNG, GIF, or PDF (max 3 files)"
                                    }
                                >
                                    📎 Attachment
                                </button>

                                {selectedFiles.length > 0 && (
                                    <button
                                        type="button"
                                        className="short-note-upload-submit-btn"
                                        onClick={handleUploadAttachments}
                                        disabled={uploadingFiles}
                                    >
                                        {uploadingFiles
                                            ? "Uploading..."
                                            : `Upload (${selectedFiles.length})`}
                                    </button>
                                )}
                            </div>
                        </div>

                        <p className="text-muted small mb-2">
                            Allowed formats: JPG, PNG, GIF, PDF • Maximum {MAX_ATTACHMENTS} files per note.
                        </p>

                        {selectedFiles.length > 0 && (
                            <div className="short-note-selected-files-box">
                                <div className="small fw-semibold mb-1">
                                    Selected files ({totalUsedSlots}/{MAX_ATTACHMENTS} slots used):
                                </div>
                                <div>
                                    {selectedFiles.map((file, idx) => (
                                        <span
                                            key={`${file.name}-${file.size}-${idx}`}
                                            className="short-note-selected-file-chip"
                                        >
                                            <span>{file.name}</span>
                                            <button
                                                type="button"
                                                className="short-note-remove-file-btn"
                                                onClick={() => handleRemoveSelectedFile(idx)}
                                                disabled={uploadingFiles}
                                                aria-label={`Remove ${file.name}`}
                                            >
                                                ✕
                                            </button>
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}

                        {uploadError && (
                            <div className="alert alert-danger py-2 px-3 small my-2" role="alert">
                                {uploadError}
                            </div>
                        )}

                        {uploadMessage && (
                            <div className="alert alert-success py-2 px-3 small my-2" role="status">
                                {uploadMessage}
                            </div>
                        )}

                        {attachmentLoading && (
                            <div className="short-note-attachment-loading">
                                <img
                                    src="/professional-dms-loader.gif"
                                    alt="Loading attachments"
                                    className="short-note-dms-loading-gif"
                                />
                                <p>Loading...</p>
                            </div>
                        )}

                        {!attachmentLoading && shortNote.downloadUrl.length > 0 && (
                            <div className="short-note-attachment-grid">
                                {shortNote.downloadUrl.map((attachment, index) => {
                                    const fileName = attachment.fileName;
                                    const image = isImage(attachment);

                                    return (
                                        <div
                                            className="short-note-attachment-card"
                                            key={`${attachment.downloadUrl}-${index}`}
                                        >
                                            {image ? (
                                                <a
                                                    href={attachment.downloadUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="short-note-image-link"
                                                >
                                                    <img
                                                        src={attachment.downloadUrl}
                                                        alt={fileName}
                                                        className="short-note-attachment-image"
                                                        loading="lazy"
                                                    />
                                                </a>
                                            ) : (
                                                <div className="short-note-file-icon">
                                                    <button
                                                        type="button"
                                                        className="short-note-document-open-button"
                                                        onClick={() => handleOpenDocument(attachment)}
                                                        disabled={openingAttachment === attachment.downloadUrl}
                                                        aria-label={`Open ${fileName}`}
                                                        title={`Open ${fileName}`}
                                                    >
                                                        {openingAttachment === attachment.downloadUrl ? (
                                                            <span
                                                                className="short-note-document-spinner"
                                                                aria-label="Opening document"
                                                            />
                                                        ) : (
                                                            "📄"
                                                        )}
                                                    </button>
                                                </div>
                                            )}

                                            <div className="short-note-attachment-info">
                                                <span className="short-note-attachment-name" title={fileName}>
                                                    {fileName}
                                                </span>
                                                <button
                                                    type="button"
                                                    className="sn-delete-button"
                                                    disabled={!attachment.key || deletingId === attachment.key}
                                                    onClick={() =>
                                                        handleAttachmentDeleteReq(shortNote.id, attachment.key)
                                                    }
                                                    aria-label={`Delete ${fileName}`}
                                                >
                                                    {deletingId === attachment.key ? "Deleting..." : "Delete"}
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {!attachmentLoading && shortNote.downloadUrl.length === 0 && !attachmentError && (
                            <p className="text-muted small my-2">No attachments found for this note.</p>
                        )}

                        {attachmentError && (
                            <div className="short-note-error-card p-3 border rounded bg-light text-center mt-3">
                                <div className="text-danger fw-semibold mb-1">
                                    ⚠️ Attachment Error
                                </div>
                                <p className="text-muted small mb-2">
                                    {attachmentError}
                                </p>
                                <button
                                    type="button"
                                    className="btn btn-sm btn-outline-primary"
                                    onClick={() => setAttachmentRefreshKey((prev) => prev + 1)}
                                >
                                    🔄 Retry Loading Attachments
                                </button>
                            </div>
                        )}
                    </section>

                    <div className="short-note-detail-divider" />

                    <section className="short-note-detail-footer">
                        <div className="short-note-info-item">
                            <span className="short-note-info-label">Short ID</span>
                            <span className="short-note-info-value note-id">{shortNote.id}</span>
                        </div>
                        <div className="short-note-info-item">
                            <span className="short-note-info-label">Created At</span>
                            <span className="short-note-info-value">{formatDate(shortNote.createdAt)}</span>
                        </div>

                        {id && (
                            <NoteCollaborationPanel
                                noteId={id}
                                currentUserId={DEFAULT_USER_ID}
                            />
                        )}

                        {shortNote.updatedAt && (
                            <div className="short-note-info-item">
                                <span className="short-note-info-label">Updated At</span>
                                <span className="short-note-info-value">{formatDate(shortNote.updatedAt)}</span>
                            </div>
                        )}
                    </section>
                </article>
            </main>
        </>
    );
}

export default ShortNoteView;
