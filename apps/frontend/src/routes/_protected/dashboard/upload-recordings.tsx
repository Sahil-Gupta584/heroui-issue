import { Card } from "@/components/Card";
import { CardBody, Select, SelectItem, Button, addToast } from "@heroui/react";

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, useCallback, useEffect } from "react";
import { AlertCircle, AlertTriangle, Loader2, X, Check } from "lucide-react";
import { FileHeadphone } from "@/icons/FileHeadphone";
import { FileUploadArea } from "@/components/fileUploadArea";
import { authClient } from "@/lib/auth-client";
import {
  getAudioDuration,
  validateAudioDuration,
  validateFileSize,
  formatFileSize,
  formatDuration,
  MAX_AUDIO_DURATION_SECONDS,
  MAX_FILE_SIZE_BYTES,
} from "@/lib/audio-utils";
import { useQuery } from "@tanstack/react-query";
import { orpc } from "@/orpc/client";
import { userHasPermission } from '@/orpc/helpers';
import { P } from '@/lib/permissions';

interface Agent {
  id: string;
  name: string | null;
  email: string;
}

interface UploadedFile {
  id: string;
  file: File;
  filename: string;
  size: number;
  duration: number;
  status: "pending" | "uploading" | "completed" | "error";
  progress: number;
  error?: string;
  s3Key?: string;
  callId?: string;
  agentId?: string;
  type: string;
}

export const Route = createFileRoute("/_protected/dashboard/upload-recordings")(
  {
    component: Page,
    beforeLoad: ({ context }) => {
      const user = context.user as any;
      const canUploadOwn = userHasPermission(user, P.CONVERSATIONS_UPLOAD_OWN_CALLS);
      const canUploadAll = userHasPermission(user, P.CONVERSATIONS_UPLOAD_ALL_CALLS);

      if (!canUploadOwn && !canUploadAll) {
        throw new Error("You don't have permission to upload recordings");
      }
    },
  },
);

function Page() {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [isIngesting, setIsIngesting] = useState(false);
  const { data: session } = authClient.useSession();
  const user = session?.user as any;
  const canUploadAll = userHasPermission(user, P.CONVERSATIONS_UPLOAD_ALL_CALLS);
  const canOnlyUploadOwn = !canUploadAll && userHasPermission(user, P.CONVERSATIONS_UPLOAD_OWN_CALLS);
  const currentUserId = session?.user?.id?.toString();
  const currentUserName = session?.user?.name || session?.user?.email || 'You';
  const tenantId = session?.user?.tenant?.id;
  const navigate = useNavigate();

  const { data: deletionData } = useQuery({
    ...orpc.deletion.getDeletionStatus.queryOptions({ input: { tenantId: tenantId! } }),
    enabled: !!tenantId && canUploadAll,
    staleTime: 5 * 60 * 1000,
  });
  const isPendingDeletion = deletionData?.request?.status === 'pending';

  useEffect(() => {
    if (canOnlyUploadOwn) return;
    const fetchAgents = async () => {
      try {
        const response = await fetch("/api/agents?limit=100");
        if (response.ok) {
          const data = await response.json();
          if (data.agents) setAgents(data.agents);
        }
      } catch (error) {
        console.error("Error fetching agents:", error);
      }
    };
    fetchAgents();
  }, []);

  const allFilesHaveAgents =
    files.length > 0 &&
    files.every(
      (f) => f.agentId && f.status !== "completed" && f.status !== "error",
    );
  const completedCount = files.filter((f) => f.status === "completed").length;
  const pendingCount = files.filter((f) => f.status === "pending").length;
  const pendingWithoutAgent = files.filter((f) => f.status === "pending" && !f.agentId).length;

  const handleBulkAgentChange = (agentId: string) => {
    setFiles((prev) =>
      prev.map((f) => f.status === "pending" ? { ...f, agentId } : f)
    );
  };

  const uploadFile = async (fileData: UploadedFile): Promise<void> => {
    const { file, id: fileId, agentId } = fileData;
    if (!agentId) {
      addToast({ color: "warning", description: "Please select agent!" });
      return
    }
    setFiles((prev) =>
      prev.map((f) =>
        f.id === fileId ? { ...f, status: "uploading", progress: 0 } : f,
      ),
    );

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("agentId", agentId);

      const uploadResponse = await fetch("/api/upload/call-recording", {
        method: "POST",
        body: formData,
      });

      if (!uploadResponse.ok) {
        const errorData = await uploadResponse.json();
        throw new Error(errorData.error || "Failed to upload file");
      }

      const { s3Key, callId } = await uploadResponse.json();

      setFiles((prev) =>
        prev.map((f) =>
          f.id === fileId
            ? {
              ...f,
              status: "completed",
              s3Key,
              callId,
              progress: 100,
            }
            : f,
        ),
      );
    } catch (error) {
      console.error("Upload error:", error);
      setFiles((prev) =>
        prev.map((f) =>
          f.id === fileId
            ? {
              ...f,
              status: "error",
              error: error instanceof Error ? error.message : "Upload failed",
            }
            : f,
        ),
      );
    }
  };

  const handleIngestRecordings = async () => {
    if (!allFilesHaveAgents || isIngesting) return;

    setIsIngesting(true);
    const pendingFiles = files.filter((f) => f.status === "pending");

    for (const fileData of pendingFiles) {
      await uploadFile(fileData);
    }

    setIsIngesting(false);
    setFiles((current) => {
      const errors = current.filter((f) => f.status === "error").length;
      const succeeded = current.filter((f) => f.status === "completed").length;
      if (errors === 0) {
        addToast({ description: `${succeeded} recording${succeeded !== 1 ? "s" : ""} uploaded`, color: "success" });
      } else {
        addToast({ description: `${errors} upload${errors !== 1 ? "s" : ""} failed`, color: "danger" });
      }
      return current;
    });
  };

  const handleFileSelect = useCallback(
    async (selectedFiles: FileList | null) => {
      if (!selectedFiles) return;

      const audioFiles = Array.from(selectedFiles).filter(
        (file) =>
          file.type.startsWith("audio/")||file.type === "video/mp4" ,
      );

      if (audioFiles.length === 0) {
        addToast({ description: "Please select audio or video files (MP3, WAV, M4A, FLAC)", color: "warning" });
        return;
      }

      if (files.length + audioFiles.length > 10) {
        addToast({ description: "Maximum 10 files can be uploaded at once", color: "warning" });
        return;
      }

      const newFiles: UploadedFile[] = [];
      for (const file of audioFiles) {
        // Validate file size
        const sizeValidation = validateFileSize(file.size, MAX_FILE_SIZE_BYTES);
        if (!sizeValidation.valid) {
          addToast({ description: `"${file.name}": ${sizeValidation.error}`, color: "warning" });
          continue;
        }

        // Get and validate duration
        const duration = await getAudioDuration(file);
        const durationValidation = validateAudioDuration(duration, MAX_AUDIO_DURATION_SECONDS);
        if (!durationValidation.valid) {
          addToast({ description: `"${file.name}": ${durationValidation.error}`, color: "warning" });
          continue;
        }

        newFiles.push({
          id: Math.random().toString(36).substr(2, 9),
          file,
          filename: file.name,
          size: file.size,
          duration,
          status: "pending" as const,
          progress: 0,
          agentId: canOnlyUploadOwn && currentUserId ? currentUserId : undefined,
          type: file.type,
        });
      }

      setFiles((prev) => [...prev, ...newFiles]);
    },
    [files.length, canOnlyUploadOwn, currentUserId],
  );

  const handleAgentChange = (fileId: string, agentId: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === fileId ? { ...f, agentId } : f)),
    );
  };

  const removeFile = (fileId: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== fileId));
  };

  return (
    <main className="min-h-screen bg-gray-50/50 p-6 sm:p-8">
      <div className="max-w-5xl mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold text-gray-900 mb-1">
            Upload Recordings
          </h1>
          <p className="text-gray-600 text-sm">
            Upload call recordings or videos (MP4) and map them to agents
          </p>
        </div>

        {isPendingDeletion && (
          <div className="mb-6 flex items-start gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200">
            <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-amber-800">Uploads disabled</p>
              <p className="text-xs text-amber-700 mt-0.5">
                This account is scheduled for deletion. No calls can be uploaded or analyzed.{" "}
                <button
                  className="underline font-medium"
                  onClick={() => navigate({ to: "/dashboard/settings" })}
                >
                  Cancel deletion
                </button>{" "}
                to re-enable uploads.
              </p>
            </div>
          </div>
        )}

        <Card className="mb-6 shadow-sm border border-gray-100">
          <CardBody className="p-8">
            <FileUploadArea
              accept="audio/*,.mp3,.wav,.m4a,.flac,.mp4"
              onFileSelect={isPendingDeletion ? () => {} : handleFileSelect}
              maxSize={MAX_FILE_SIZE_BYTES}
              disabled={isPendingDeletion}
            />
          </CardBody>
        </Card>

        {files.length === 0 ? (
          <Card className="shadow-sm border border-gray-100">
            <CardBody className="py-20 flex flex-col items-center justify-center bg-white rounded-xl text-center">
              <FileHeadphone
                className="w-12 h-12 text-gray-300 mb-4"
                strokeWidth={1.5}
              />
              <h3 className="text-sm font-medium text-gray-900 mb-1">
                No recordings uploaded yet
              </h3>
              <p className="text-xs text-gray-500">
                Drag and drop files above or click to browse
              </p>
            </CardBody>
          </Card>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between ml-1">
              <h2 className="text-sm font-semibold text-gray-900">
                Selected Files ({files.length})
              </h2>
              {pendingWithoutAgent > 0 && (
                <span className="text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded">
                  {pendingWithoutAgent} pending agent selection
                </span>
              )}
            </div>
            {canUploadAll && pendingCount > 1 && agents.length > 0 && (
              <div className="flex items-center gap-3 px-1">
                <span className="text-xs text-gray-500 shrink-0">Apply to all:</span>
                <Select
                  size="sm"
                  placeholder="Select agent for all files"
                  className="flex-1 max-w-xs"
                  aria-label="Apply agent to all files"
                  onChange={(e) => handleBulkAgentChange(e.target.value)}
                  classNames={{
                    trigger: "bg-transparent shadow-none border border-black/10 hover:bg-black/5",
                  }}
                >
                  {agents.map((agent) => (
                    <SelectItem key={agent.id}>
                      {agent.name || agent.email}
                    </SelectItem>
                  ))}
                </Select>
              </div>
            )}
            <Card className="shadow-sm border border-gray-100">
              <CardBody className="p-4 flex flex-col gap-3">
                {files.map((file) => (
                  <div
                    key={file.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg bg-[#f9fafb] border border-default-200"
                  >
                    <div className="flex items-center gap-4">
                      {file.status === "pending" && !file.agentId ? (
                        <div className="w-5 h-5 rounded-full border-2 border-gray-300 shrink-0" />
                      ) : file.status === "pending" && file.agentId ? (
                        <Check className="w-5 h-5 text-emerald-500 shrink-0" />
                      ) : file.status === "uploading" ? (
                        <Loader2 className="w-5 h-5 text-gray-400 animate-spin shrink-0" />
                      ) : file.status === "error" ? (
                        <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />
                      ) : (
                        <Check className="w-5 h-5 text-green-500 shrink-0" />
                      )}
                      <div className="flex flex-col min-w-0">
                        <span className="text-sm font-medium text-gray-800 truncate">
                          {file.filename}
                        </span>
                        <span className="text-xs text-gray-500">
                          {formatFileSize(file.size)}{" "}
                          {file.duration > 0 && `• ${formatDuration(file.duration)}`}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      {file.status === "uploading" ? (
                        <div className="w-32 bg-gray-200 rounded-full h-2 mb-1 overflow-hidden">
                          <div
                            className="bg-indigo-500 h-2 rounded-full transition-all"
                            style={{ width: `${file.progress}%` }}
                          ></div>
                        </div>
                      ) : file.status === "completed" ? (
                        <span className="text-xs text-green-600 font-medium">
                          Uploaded
                        </span>
                      ) : file.status === "error" ? (
                        <span className="text-xs text-red-500">
                          {file.error}
                        </span>
                      ) : (
                        <>
                          {canOnlyUploadOwn ? (
                            <span className="text-sm text-gray-600 w-40 truncate border border-black/10 rounded-lg px-3 py-1.5 bg-gray-50">
                              {currentUserName}
                            </span>
                          ) : (
                            <Select
                              size="sm"
                              placeholder="Select agent"
                              className="w-40"
                              aria-label="Select agent"
                              selectedKeys={file.agentId ? [file.agentId] : []}
                              onChange={(e) =>
                                handleAgentChange(file.id, e.target.value)
                              }
                              classNames={{
                                trigger:
                                  "bg-transparent shadow-none border border-black/10 hover:bg-black/5",
                              }}
                            >
                              {agents.map((agent) => (
                                <SelectItem key={agent.id}>
                                  {agent.name || agent.email}
                                </SelectItem>
                              ))}
                            </Select>
                          )}
                          <button
                            className="p-1.5 text-black hover:text-red-500 transition-colors"
                            onClick={() => removeFile(file.id)}
                            aria-label="Remove file"
                          >
                            <X className="w-4 h-4" strokeWidth={2.5} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}

                <div className="flex justify-end pt-3 border-t border-gray-100">
                  <Button
                    className={`font-medium px-8 py-2 rounded-lg `}
                    onPress={handleIngestRecordings}
                    isDisabled={isPendingDeletion || !allFilesHaveAgents || isIngesting}
                    isLoading={isIngesting}
                    color={
                      !isPendingDeletion && allFilesHaveAgents && !isIngesting ? "primary" : "default"
                    }
                  >
                    {completedCount > 0 && completedCount === files.length ? (
                      <>
                        <Check className="w-4 h-4 mr-2" />
                        All Uploaded
                      </>
                    ) : (
                      `Ingest ${pendingCount > 0 ? pendingCount : files.length} Recording${files.length !== 1 ? "s" : ""}`
                    )}
                  </Button>
                </div>
              </CardBody>
            </Card>
          </div>
        )}
      </div>
    </main>
  );
}
