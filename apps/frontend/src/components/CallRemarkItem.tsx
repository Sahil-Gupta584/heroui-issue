import { formatRemarkDate } from "@/lib/utils";

export interface CallComment {
  comment_id: number;
  call_id: number;
  tenant_id: number;
  author_id: number | null;
  author_name: string;
  content: string;
  edited: boolean;
  created_at: string | Date;
}

interface Props {
  comment: CallComment;
  onContextMenu: (e: React.MouseEvent, comment: CallComment) => void;
}

export default function CallRemarkItem({ comment, onContextMenu }: Props) {
  return (
    <div
      className="px-3 py-2.5 rounded-lg bg-white border border-[#e8ecf1] cursor-default select-text"
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu(e, comment);
      }}
    >
      <div className="flex items-center gap-1 mb-1">
        <span className="text-xs font-semibold text-gray-800">
          {comment.author_name}
        </span>
        <span className="text-[11px] text-gray-400">
          • {formatRemarkDate(comment.created_at)}
          {comment.edited && " (edited)"}
        </span>
      </div>
      <p className="text-xs text-gray-700 leading-relaxed whitespace-pre-wrap break-words">
        {comment.content}
      </p>
    </div>
  );
}
