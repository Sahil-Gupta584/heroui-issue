import { createFileRoute } from "@tanstack/react-router";
import {
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
  Button,
  Tooltip,
} from "@heroui/react";
import { Users, Plus, Pencil, Trash2, Loader2 } from "lucide-react";
import { Card } from "@/components/Card";
import { Chip } from "@/components/Chip";
import TeamModal from "@/components/TeamModal";
import { useState } from "react";
import { addToast } from "@heroui/react";
import { trackEvent } from "@/lib/mixpanel";
import { useMutation, useQuery } from "@tanstack/react-query";
import { orpc } from "@/orpc/client";

export const Route = createFileRoute("/_protected/dashboard/teams")({
  head: () => ({
    meta: [{ title: "Teams | Vera Intelligence" }],
  }),
  component: TeamsPage,
});

function TeamsPage() {
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [teamModalMode, setTeamModalMode] = useState<"create" | "edit">("create");
  const [editingTeam, setEditingTeam] = useState<any>(null);
  const { user: currentUser } = Route.useRouteContext();
  const tenantId = currentUser?.tenant?.id;

  const { data: teams, isLoading, refetch } = useQuery({
    ...orpc.teams.list.queryOptions({
      input: { tenantId: tenantId! },
    }),
    enabled: !!tenantId,
  });

  const deleteTeamMutation = useMutation(
    orpc.teams.delete.mutationOptions({
      onSuccess: () => {
        addToast({ description: "Team deleted", color: "success" });
        refetch();
      },
      onError: (error: Error) => {
        addToast({ description: error.message || "Failed to delete team", color: "danger" });
      },
    })
  );

  const handleDeleteTeam = (teamId: number, teamName: string) => {
    if (!confirm(`Delete team "${teamName}"? Users will be unassigned from this team.`)) return;
    trackEvent('action_clicked', { action: 'delete_team', page: 'teams', team_id: teamId });
    deleteTeamMutation.mutate({ id: teamId, tenantId: tenantId! });
  };

  const handleEditTeam = (team: any) => {
    setEditingTeam(team);
    setTeamModalMode("edit");
    setTeamModalOpen(true);
    trackEvent('action_clicked', { action: 'edit_team', page: 'teams', team_id: team.id });
  };

  const handleCreateTeam = () => {
    setEditingTeam(null);
    setTeamModalMode("create");
    setTeamModalOpen(true);
    trackEvent('button_clicked', { button: 'create_team', page: 'teams' });
  };

  return (
    <main className="min-h-screen bg-[#F8F9FD] p-5 sm:p-7">
      <div className="max-w-[1400px] mx-auto">
        {/* Header */}
        <div className="mb-5 flex justify-between items-start">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
              <Users size={20} /> Teams
            </h1>
            <p className="text-[13px] text-gray-400 mt-0.5">Home / Teams</p>
          </div>
          <Button
            startContent={<Plus size={16} />}
            color="primary"
            size="sm"
            className="font-semibold text-[13px]"
            onPress={handleCreateTeam}
          >
            Create Team
          </Button>
        </div>

        <Card className="p-0">
          <div className="px-5 py-3 border-b border-[#e8ecf1]">
            <h3 className="text-[13px] font-semibold text-gray-900">
              All Teams ({teams?.length ?? 0})
            </h3>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
            </div>
          ) : !teams || teams.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-gray-500 text-sm">
                No teams created yet. Create your first team to organize users.
              </p>
            </div>
          ) : (
            <div className="p-0 overflow-x-auto">
              <Table
                aria-label="Teams table"
                classNames={{
                  wrapper: 'shadow-none rounded-xl p-0',
                  tr: 'border-b border-[#f1f5f9] hover:bg-[#f8fafc] transition-colors',
                  td: 'py-3 text-[13px]',
                  th: 'py-3',
                }}
              >
                <TableHeader>
                  {["Team", "Description", "Default Role", "Members", "Actions"].map(
                    (label, idx) => (
                      <TableColumn
                        key={idx}
                        className="bg-transparent text-[11px] text-gray-400 font-semibold uppercase tracking-wider py-3 px-4"
                      >
                        {label}
                      </TableColumn>
                    ),
                  )}
                </TableHeader>
                <TableBody>
                  {teams.map((team) => (
                    <TableRow key={team.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: `#${team.color}` }}
                          />
                          <span className="font-semibold text-[#1A202C] text-xs">
                            {team.name}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-gray-600 text-xs max-w-[200px] truncate">
                        {team.description || "—"}
                      </TableCell>
                      <TableCell>
                        {team.defaultRole ? (
                          <Chip
                            size="sm"
                            variant="flat"
                            color="default"
                            className="font-bold border-none"
                            classNames={{ base: "h-5", content: "text-[10px]" }}
                            radius="sm"
                          >
                            {team.defaultRole.name}
                          </Chip>
                        ) : (
                          <span className="text-gray-400 text-xs">None</span>
                        )}
                      </TableCell>
                      <TableCell className="text-gray-700 text-xs font-medium">
                        {team._count.users} {team._count.users === 1 ? "member" : "members"}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Tooltip content="Edit team">
                            <Button
                              isIconOnly
                              size="sm"
                              variant="light"
                              className="text-gray-400 hover:text-blue-500"
                              onPress={() => handleEditTeam(team)}
                            >
                              <Pencil size={14} />
                            </Button>
                          </Tooltip>
                          <Tooltip content="Delete team">
                            <Button
                              isIconOnly
                              size="sm"
                              variant="light"
                              className="text-gray-400 hover:text-red-500"
                              isLoading={deleteTeamMutation.isPending}
                              onPress={() => handleDeleteTeam(team.id, team.name)}
                            >
                              <Trash2 size={14} />
                            </Button>
                          </Tooltip>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>

        {/* Team Create/Edit Modal */}
        <TeamModal
          isOpen={teamModalOpen}
          onClose={() => setTeamModalOpen(false)}
          onSuccess={() => refetch()}
          mode={teamModalMode}
          team={editingTeam}
        />
      </div>
    </main>
  );
}
