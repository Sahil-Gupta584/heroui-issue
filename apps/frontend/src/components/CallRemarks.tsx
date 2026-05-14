import { useState, useEffect, useRef } from "react";
import { Button, Textarea, addToast } from "@heroui/react";
import { Loader2, Send } from "lucide-react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { authClient } from "@/lib/auth-client";
import { orpc, client } from "@/orpc/client";
import CallRemarkItem, { type CallComment } from "./CallRemarkItem";
import EditRemarkModal from "./EditRemarkModal";
import { userHasPermission } from "@/orpc/helpers";
import { P } from "@/lib/permissions";

interface Props {
  callId: number;
}

export default function CallRemarks({ callId }: Props) {
  const { data: session } = authClient.useSession();
  const [page, setPage] = useState(1);
  const [allComments, setAllComments] = useState<CallComment[]>([]);
  const [newContent, setNewContent] = useState("");

  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    comment: CallComment;
  } | null>(null);
  const [editingComment, setEditingComment] = useState<CallComment | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);

  const { data, isLoading: initialLoading } = useQuery({
    ...orpc.comments.list.queryOptions({
      input: { callId, page: 1, limit: 25 },
    }),
  });

  useEffect(() => {
    if (data?.comments) {
      setAllComments(data.comments as CallComment[]);
    }
  }, [data]);

  const [loadingMore, setLoadingMore] = useState(false);

  const loadMore = async () => {
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const result = await client.comments.list({ callId, page: nextPage, limit: 25 });
      setAllComments((prev) => [...prev, ...(result.comments as CallComment[])]);
      setPage(nextPage);
    } finally {
      setLoadingMore(false);
    }
  };

  const createMutation = useMutation(
    orpc.comments.create.mutationOptions({
      onSuccess: ({ comment }) => {
        setAllComments((prev) => [comment as CallComment, ...prev]);
        setNewContent("");
      },
      onError: (error: Error) => {
        addToast({ description: error.message || "Failed to post remark", color: "danger" });
      },
    })
  );

  const updateMutation = useMutation(
    orpc.comments.update.mutationOptions({
      onSuccess: ({ comment }) => {
        setAllComments((prev) =>
          prev.map((c) => (c.comment_id === comment.comment_id ? (comment as CallComment) : c))
        );
      },
      onError: (error: Error) => {
        addToast({ description: error.message || "Failed to edit remark", color: "danger" });
      },
    })
  );

  const deleteMutation = useMutation(
    orpc.comments.delete.mutationOptions({
      onError: (error: Error) => {
        addToast({ description: error.message || "Failed to delete remark", color: "danger" });
      },
    })
  );

  const handleSubmit = () => {
    if (!newContent.trim()) return;
    createMutation.mutate({ callId, content: newContent.trim() });
  };

  const handleEdit = async (content: string) => {
    if (!editingComment) return;
    await updateMutation.mutateAsync({ commentId: editingComment.comment_id, content });
  };

  const handleDelete = (comment: CallComment) => {
    setAllComments((prev) => prev.filter((c) => c.comment_id !== comment.comment_id));
    deleteMutation.mutate({ commentId: comment.comment_id });
  };

  const handleContextMenu = (e: React.MouseEvent, comment: CallComment) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    setContextMenu({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      comment,
    });
  };

  const closeContextMenu = () => setContextMenu(null);

  useEffect(() => {
    if (!contextMenu) return;
    const handleClick = () => closeContextMenu();
    const handleContextMenu = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        closeContextMenu();
      }
    };
    requestAnimationFrame(() => {
      document.addEventListener("click", handleClick);
      document.addEventListener("contextmenu", handleContextMenu);
    });
    return () => {
      document.removeEventListener("click", handleClick);
      document.removeEventListener("contextmenu", handleContextMenu);
    };
  }, [contextMenu]);

  useEffect(() => {
    if (!contextMenu) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeContextMenu();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [contextMenu]);

  const canEdit = (comment: CallComment) =>
    comment.author_id === session?.user?.id;

  const canDelete = (comment: CallComment) => {
    if (comment.author_id === session?.user?.id) return true;
    const u = session?.user as any;
    return userHasPermission(u, P.CONVERSATIONS_VIEW_ALL_CALLS);
  };

  const user = session?.user as any;
  const canViewRemarks = userHasPermission(user, P.CONVERSATIONS_VIEW_REMARKS);
  const canAddRemarks = userHasPermission(user, P.CONVERSATIONS_ADD_REMARKS);

  const totalPages = data?.totalPages ?? 1;

  if (!canViewRemarks) {
    return null;
  }

  return (
    <div className="mt-4">
      <div className="flex items-center gap-2 mb-3">
        <h4 className="text-sm font-semibold text-gray-700">Remarks</h4>
      </div>

      {canAddRemarks && (
        <div className="flex gap-2 mb-3">
          <Textarea
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            placeholder="Add a remark..."
            minRows={2}
            maxRows={6}
            variant="bordered"
            classNames={{ inputWrapper: "bg-white" }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                handleSubmit();
              }
            }}
          />
          <Button
            isIconOnly
            size="sm"
            color="secondary"
            onPress={handleSubmit}
            isLoading={createMutation.isPending}
            isDisabled={!newContent.trim()}
            className="self-end"
          >
            <Send size={14} />
          </Button>
        </div>
      )}

      <div className="relative" ref={containerRef}>
        {initialLoading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
          </div>
        ) : allComments.length === 0 ? (
          <p className="text-xs text-gray-400 text-center py-4">
            No remarks yet.
          </p>
        ) : (
          <div className="space-y-2 max-h-[400px] overflow-y-auto">
            {allComments.map((comment) => (
              <CallRemarkItem
                key={comment.comment_id}
                comment={comment}
                onContextMenu={handleContextMenu}
              />
            ))}

            {page < totalPages && (
              <div className="flex justify-center pt-2">
                <Button
                  size="sm"
                  variant="light"
                  onPress={loadMore}
                  isLoading={loadingMore}
                >
                  Load older remarks
                </Button>
              </div>
            )}
          </div>
        )}

        {contextMenu && (
          <div
            className="absolute z-50 bg-white border border-[#e8ecf1] rounded-lg shadow-lg py-1 min-w-[120px]"
            style={{ left: contextMenu.x, top: contextMenu.y }}
          >
            {canEdit(contextMenu.comment) && (
              <button
                className="w-full px-3 py-1.5 text-left text-xs text-gray-700 hover:bg-gray-50"
                onClick={() => {
                  setEditingComment(contextMenu.comment);
                  closeContextMenu();
                }}
              >
                Edit
              </button>
            )}
            {canDelete(contextMenu.comment) && (
              <button
                className="w-full px-3 py-1.5 text-left text-xs text-red-600 hover:bg-red-50"
                onClick={() => {
                  handleDelete(contextMenu.comment);
                  closeContextMenu();
                }}
              >
                Delete
              </button>
            )}
          </div>
        )}
      </div>

      <EditRemarkModal
        isOpen={!!editingComment}
        initialContent={editingComment?.content || ""}
        onClose={() => setEditingComment(null)}
        onSave={handleEdit}
      />
    </div>
  );
}
