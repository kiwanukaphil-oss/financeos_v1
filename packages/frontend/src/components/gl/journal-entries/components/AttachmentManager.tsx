// FILE: packages/frontend/src/components/gl/journal-entries/components/AttachmentManager.tsx
// Component for managing journal entry attachments

import React, { useState, useRef } from "react";
import { Upload, X, Download, File, Trash2, Paperclip } from "lucide-react";
import { API_BASE } from "../utils";
import { formatDate } from "../../../../utils/dateUtils";

interface Attachment {
  id: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  uploadedAt: string;
  uploadedBy: string;
  description?: string;
}

interface AttachmentManagerProps {
  journalEntryId?: string; // Optional for create mode
  attachments: Attachment[];
  onAttachmentsChange: (attachments: Attachment[]) => void;
  readOnly?: boolean;
  isDraft?: boolean;
}

export const AttachmentManager: React.FC<AttachmentManagerProps> = ({
  journalEntryId,
  attachments,
  onAttachmentsChange,
  readOnly = false,
  isDraft = true,
}) => {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + " " + sizes[i];
  };

  const getFileIcon = (fileType: string) => {
    if (fileType.includes("pdf")) return "📄";
    if (fileType.includes("excel") || fileType.includes("spreadsheet"))
      return "📊";
    if (fileType.includes("word") || fileType.includes("document")) return "📝";
    if (fileType.includes("image")) return "🖼️";
    return "📎";
  };

  const handleFileSelect = (files: FileList | null) => {
    if (!files || files.length === 0) return;

    const file = files[0];

    // Validate file size (10MB limit)
    if (file.size > 10 * 1024 * 1024) {
      setUploadError("File size must be less than 10MB");
      return;
    }

    // Validate file type
    const allowedTypes = [
      "application/pdf",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "image/jpeg",
      "image/png",
      "image/gif",
      "text/csv",
    ];

    if (!allowedTypes.includes(file.type)) {
      setUploadError(
        "Invalid file type. Allowed: PDF, Excel, Word, Images, CSV"
      );
      return;
    }

    uploadFile(file);
  };

  const uploadFile = async (file: File) => {
    if (!journalEntryId) {
      setUploadError("Cannot upload attachments before saving the journal entry");
      return;
    }

    setUploading(true);
    setUploadError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(
        `${API_BASE}/journal-entries/${journalEntryId}/attachments`,
        {
          method: "POST",
          body: formData,
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to upload file");
      }

      const data = await response.json();

      // Add new attachment to list
      onAttachmentsChange([...attachments, data.attachment]);

      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (error: any) {
      setUploadError(error.message || "Failed to upload file");
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (attachment: Attachment) => {
    try {
      const response = await fetch(
        `${API_BASE}/journal-entries/attachments/${attachment.id}`
      );

      if (!response.ok) {
        throw new Error("Failed to download file");
      }

      // Create blob from response
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);

      // Create temporary link and trigger download
      const a = document.createElement("a");
      a.href = url;
      a.download = attachment.fileName;
      document.body.appendChild(a);
      a.click();

      // Cleanup
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error: any) {
      alert(error.message || "Failed to download file");
    }
  };

  const handleDelete = async (attachmentId: string) => {
    if (!confirm("Are you sure you want to delete this attachment?")) {
      return;
    }

    try {
      const response = await fetch(
        `${API_BASE}/journal-entries/attachments/${attachmentId}`,
        {
          method: "DELETE",
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to delete attachment");
      }

      // Remove attachment from list
      onAttachmentsChange(
        attachments.filter((a) => a.id !== attachmentId)
      );
    } catch (error: any) {
      alert(error.message || "Failed to delete attachment");
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFileSelect(e.dataTransfer.files);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="block text-sm font-medium text-gray-700">
          <Paperclip className="inline h-4 w-4 mr-1" />
          Attachments
        </label>
        {!readOnly && journalEntryId && (
          <span className="text-xs text-gray-500">
            Max 10MB • PDF, Excel, Word, Images, CSV
          </span>
        )}
      </div>

      {/* Upload Area */}
      {!readOnly && isDraft && journalEntryId && (
        <div
          className={`border-2 border-dashed rounded-lg p-4 text-center ${
            dragActive
              ? "border-blue-500 bg-blue-50"
              : "border-gray-300 bg-gray-50"
          }`}
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            type="file"
            onChange={(e) => handleFileSelect(e.target.files)}
            className="hidden"
            accept=".pdf,.xlsx,.xls,.doc,.docx,.jpg,.jpeg,.png,.gif,.csv"
          />

          {uploading ? (
            <div className="py-2">
              <div className="inline-block animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
              <p className="mt-2 text-sm text-gray-600">Uploading...</p>
            </div>
          ) : (
            <>
              <Upload className="h-8 w-8 text-gray-400 mx-auto mb-2" />
              <p className="text-sm text-gray-600 mb-1">
                Drag and drop a file here, or{" "}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-blue-600 hover:text-blue-700 font-medium"
                >
                  browse
                </button>
              </p>
            </>
          )}
        </div>
      )}

      {!readOnly && !journalEntryId && (
        <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 bg-gray-50 text-center">
          <p className="text-sm text-gray-500">
            Save the journal entry first to add attachments
          </p>
        </div>
      )}

      {uploadError && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3">
          <p className="text-sm text-red-800">{uploadError}</p>
        </div>
      )}

      {/* Attachments List */}
      {attachments.length > 0 && (
        <div className="border border-gray-200 rounded-lg divide-y divide-gray-200">
          {attachments.map((attachment) => (
            <div
              key={attachment.id}
              className="p-3 hover:bg-gray-50 flex items-center justify-between"
            >
              <div className="flex items-center space-x-3 flex-1 min-w-0">
                <span className="text-2xl flex-shrink-0">
                  {getFileIcon(attachment.fileType)}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">
                    {attachment.fileName}
                  </p>
                  <div className="flex items-center space-x-2 text-xs text-gray-500">
                    <span>{formatFileSize(attachment.fileSize)}</span>
                    <span>•</span>
                    <span>
                      {formatDate(attachment.uploadedAt)}
                    </span>
                    {attachment.uploadedBy && (
                      <>
                        <span>•</span>
                        <span>{attachment.uploadedBy}</span>
                      </>
                    )}
                  </div>
                  {attachment.description && (
                    <p className="text-xs text-gray-600 mt-1">
                      {attachment.description}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center space-x-2 flex-shrink-0 ml-4">
                <button
                  onClick={() => handleDownload(attachment)}
                  className="p-1 text-gray-600 hover:text-blue-600 rounded"
                  title="Download"
                >
                  <Download className="h-4 w-4" />
                </button>

                {!readOnly && isDraft && (
                  <button
                    onClick={() => handleDelete(attachment.id)}
                    className="p-1 text-gray-600 hover:text-red-600 rounded"
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {attachments.length === 0 && readOnly && (
        <div className="text-center py-6 text-gray-500 text-sm">
          No attachments
        </div>
      )}
    </div>
  );
};
