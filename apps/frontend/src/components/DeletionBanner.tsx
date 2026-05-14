import { useQuery } from "@tanstack/react-query";
import { orpc } from "@/orpc/client";
import { authClient } from "@/lib/auth-client";
import { AlertTriangle } from "lucide-react";
import { Link } from "@heroui/react";

export function DeletionBanner() {
  const { data: session } = authClient.useSession();
  const tenantId = session?.user?.tenant?.id;
  const isAgent = session?.user?.role === "agent";

  const { data } = useQuery({
    ...orpc.deletion.getDeletionStatus.queryOptions({
      input: { tenantId: tenantId! },
    }),
    enabled: !!tenantId && !isAgent,
    // Refresh every 5 minutes — no need to poll aggressively
    staleTime: 5 * 60 * 1000,
  });

  const request = data?.request;

  if (!request || request.status !== "pending") return null;

  const deadline = new Date(request.createdAt);
  deadline.setDate(deadline.getDate() + 30);
  const daysLeft = Math.max(
    0,
    Math.ceil((deadline.getTime() - Date.now()) / (1000 * 60 * 60 * 24)),
  );

  return (
    <div className="w-full bg-amber-50 border-b border-amber-200 px-4 py-2.5 flex items-center justify-between gap-4">
      <div className="flex items-center gap-2 min-w-0">
        <AlertTriangle size={16} className="text-amber-600 shrink-0" />
        <p className="text-sm text-amber-800  font-semibold">
          <span className="font-semibold">
            Account scheduled for deletion in {daysLeft} day{daysLeft !== 1 ? "s" : ""}.
            No calls are being captured or analyzed.
          </span>
          <span>
            &nbsp;
             This can be cancelled from
          </span>
            &nbsp;
          <Link href="/dashboard/settings#data-deletion" underline="always" className="text-amber-900">
            here
          </Link>
        </p>
      </div>
    </div>
  );
}
