import { createFileRoute } from "@tanstack/react-router";
import {
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
  Button,
  Avatar,
  Select,
  SelectItem,
} from "@heroui/react";
import { UserPlus, Loader2, UserX, UserCheck } from "lucide-react";
import { Card } from "@/components/Card";
import { Chip } from "@/components/Chip";
import InviteUserModal from "@/components/InviteUserModal";
import { useMemo, useState } from "react";
import { addToast } from "@heroui/react";
import { trackEvent } from "@/lib/mixpanel";
import { formatJoinDate } from "@/lib/utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import { orpc } from "@/orpc/client";
import { userHasPermission } from "@/orpc/helpers";
import { P } from "@/lib/permissions";

export const Route = createFileRoute("/_protected/dashboard/users")({
  head: () => ({
    meta: [{ title: "Users | Vera Intelligence" }],
  }),
  component: UsersPage,
});

function UsersPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedRoleFilter, setSelectedRoleFilter] = useState<number[]>([]);
  const { user: currentUser } = Route.useRouteContext();
  const tenantId = currentUser?.tenant?.id;
  const canManageUsers = userHasPermission(currentUser as any, P.ORGANISATION_MANAGE_USERS);
  const canAssignRoles = userHasPermission(currentUser as any, P.ROLES_ASSIGN);
  const canManageTeams = userHasPermission(currentUser as any, P.TEAMS_MANAGE);
  const canFilterByRole = canManageUsers || canAssignRoles;

  // Fetch users
  const { data, isLoading, refetch } = useQuery({
    ...orpc.users.getUsers.queryOptions({
      input: {
        tenantId: tenantId!,
        roleIds: selectedRoleFilter.length > 0 ? selectedRoleFilter : undefined,
      },
    }),
    enabled: !!tenantId,
  });

  const users = data?.users ?? [];

  // Fetch roles for filter + assignment dropdown
  const { data: rolesData } = useQuery({
    ...orpc.roles.listRoles.queryOptions({
      input: { tenantId: tenantId! },
    }),
    enabled: !!tenantId && (canManageUsers || canAssignRoles || canManageTeams),
  });

  const roles = rolesData?.roles ?? [];

  // Toggle user status mutation
  const toggleStatusMutation = useMutation(
    orpc.users.toggleUserStatus.mutationOptions({
      onSuccess: (data) => {
        addToast({
          description: data.active ? "User enabled" : "User disabled",
          color: "success"
        });
        refetch();
      },
      onError: (error: Error) => {
        addToast({ description: error.message || "Failed to update user status", color: "danger" });
      },
    })
  );

  // Assign role mutation
  const assignRoleMutation = useMutation(
    orpc.roles.assignRole.mutationOptions({
      onSuccess: () => {
        addToast({ description: "Role updated", color: "success" });
        refetch();
      },
      onError: (error: Error) => {
        addToast({ description: error.message || "Failed to assign role", color: "danger" });
      },
    })
  );

  // Assign team mutation
  const assignTeamMutation = useMutation(
    orpc.teams.assignUser.mutationOptions({
      onSuccess: () => {
        addToast({ description: "Team updated", color: "success" });
        refetch();
      },
      onError: (error: Error) => {
        addToast({ description: error.message || "Failed to assign team", color: "danger" });
      },
    })
  );

  // Remove team mutation
  const removeTeamMutation = useMutation(
    orpc.teams.removeUser.mutationOptions({
      onSuccess: () => {
        addToast({ description: "User removed from team", color: "success" });
        refetch();
      },
      onError: (error: Error) => {
        addToast({ description: error.message || "Failed to remove from team", color: "danger" });
      },
    })
  );

  const handleToggleStatus = (userId: number, currentStatus: boolean) => {
    const action = currentStatus ? 'disable' : 'enable';
    trackEvent('action_clicked', { action: `${action}_user`, page: 'users', user_id: userId });

    const confirmMsg = currentStatus
      ? "Disable this user? They will be logged out and unable to sign in."
      : "Enable this user? They will be able to sign in again.";

    if (!confirm(confirmMsg)) return;
    toggleStatusMutation.mutate({ userId });
  };

  const handleRoleAssign = (userId: number, roleId: number) => {
    assignRoleMutation.mutate({ userId, roleId });
    trackEvent('dropdown_changed', { dropdown: 'role_assign', role_id: roleId, user_id: userId });
  };

  const handleTeamAssign = (userId: number, teamId: number | null) => {
    if (teamId === null) {
      removeTeamMutation.mutate({ userId, tenantId: tenantId! });
      trackEvent('dropdown_changed', { dropdown: 'team_assign', team_id: null, user_id: userId });
    } else {
      assignTeamMutation.mutate({ teamId, userId, tenantId: tenantId! });
      trackEvent('dropdown_changed', { dropdown: 'team_assign', team_id: teamId, user_id: userId });
    }
  };

  const handleRoleFilterChange = (keys: Set<string> | "all") => {
    if (keys === "all") {
      setSelectedRoleFilter(roles.map((r) => r.id));
    } else {
      setSelectedRoleFilter(Array.from(keys).map(Number));
    }
  };

  const { data: teamsData } = useQuery({
    ...orpc.teams.list.queryOptions({
      input: { tenantId: tenantId! },
    }),
    enabled: !!tenantId && canManageTeams,
  });

  const teams = useMemo(() => [{ id: 'none', name: 'No team', color: 'cccccc' }, ...Array.from(teamsData || [])], [teamsData?.length]);

  return (
    <main className="min-h-screen bg-[#F8F9FD] p-5 sm:p-7">
      <div className="max-w-[1400px] mx-auto">
        {/* Header */}
        <div className="mb-5 flex justify-between items-start">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
              👤 Users
            </h1>
            <p className="text-[13px] text-gray-400 mt-0.5">Home / Users</p>
          </div>
          {canManageUsers && (
            <Button
              startContent={<UserPlus size={16} />}
              color="primary"
              size="sm"
              className="font-semibold text-[13px]"
              onPress={() => {
                setIsModalOpen(true);
                trackEvent('button_clicked', { button: 'invite_user', page: 'users' });
              }}
            >
              Invite User
            </Button>
          )}
        </div>

        <Card className="p-0">
          {/* Table header with filters */}
          <div className="px-5 py-3 border-b border-[#e8ecf1] flex items-center justify-between">
            <h3 className="text-[13px] font-semibold text-gray-900">
              All Users ({users.length})
            </h3>
            {canFilterByRole && roles.length > 0 && (
              <Select
                size="sm"
                aria-label="Filter by role"
                placeholder="Filter by role"
                selectionMode="multiple"
                selectedKeys={new Set(selectedRoleFilter.map(String))}
                onSelectionChange={(keys) => handleRoleFilterChange(keys as Set<string>)}
                classNames={{ trigger: "min-h-7 h-7 w-44 bg-white border border-gray-200/60 shadow-none text-xs rounded-[4px]" }}
              >
                {roles.map((role) => (
                  <SelectItem key={String(role.id)}>{role.name}</SelectItem>
                ))}
              </Select>
            )}
          </div>

          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
            </div>
          ) : users.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-gray-500">
                No users found. Invite your first team member!
              </p>
            </div>
          ) : (
            <div className="p-0 overflow-x-auto">
              <Table
                aria-label="Users table"
                classNames={{
                  wrapper: 'shadow-none rounded-xl p-0 min-w-[800px]',
                  tr: 'border-b border-[#f1f5f9] hover:bg-[#f8fafc] transition-colors',
                  td: 'py-3 text-[13px]',
                  th: 'py-3',
                }}
              >
                <TableHeader>
                  {["Name", "Email", "Team", "Role", "Status", "Join Date", "Actions"].map(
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
                  {users.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar
                            src={user.image || user.name || user.email}
                            size="sm"
                            color="primary"
                            classNames={{ base: "bg-blue-50 text-blue-600 font-bold w-7 h-7 text-xs", img: "whitespace-nowrap" }}
                            showFallback
                          />
                          <span className="font-semibold text-[#1A202C] text-xs">
                            {user.name || "Unknown"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-gray-700 text-xs font-medium">
                        {user.email}
                      </TableCell>
                      <TableCell>
                        {canManageTeams ? (
                          <Select
                            size="sm"
                            aria-label="Team"
                            selectedKeys={user.teamId ? [String(user.teamId)] : ["none"]}
                            placeholder="Assign team"
                            variant="bordered"
                            classNames={{ trigger: "min-h-7 h-7 w-32 border border-gray-200/60 shadow-none text-xs rounded-[4px]" }}
                            items={teams}
                            onSelectionChange={(keys) => {
                              const selected = Array.from(keys)[0] as string;
                              if (selected === "none") {
                                if (user.teamId !== null) {
                                  handleTeamAssign(user.id, null);
                                }
                              } else {
                                const newTeamId = Number(selected);
                                if (newTeamId !== user.teamId) {
                                  handleTeamAssign(user.id, newTeamId);
                                }
                              }
                            }}
                            renderValue={(item) => {
                              const team = item?.[0]?.data
                              return (<div className="flex items-center gap-2">
                                <div
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: `#${team?.color}` }}
                                />
                                <span className={team?.id === 'none' ? 'text-gray-400' : ''}>
                                </span>
                                {team?.name}
                              </div>)
                            }
                            }
                          >
                            {(team) => (
                              <SelectItem key={String(team.id)}>
                                <div className="flex items-center gap-2">
                                  <div
                                    className="w-2 h-2 rounded-full"
                                    style={{ backgroundColor: `#${team.color}` }}
                                  />
                                  <span className={team.id === 'none' ? 'text-gray-400' : ''}>
                                  </span>
                                  {team.name}
                                </div>
                              </SelectItem>
                            )}
                          </Select>
                        ) : user.teamName ? (
                          <div className="flex items-center gap-2">
                            <div
                              className="w-2 h-2 rounded-full"
                              style={{ backgroundColor: `#${user.teamColor}` }}
                            />
                            <span className="text-xs text-gray-700">{user.teamName}</span>
                          </div>
                        ) : (
                          <span className="text-gray-400 text-xs">No team</span>
                        )}
                      </TableCell>
                      <TableCell>
                        {canAssignRoles && roles.length > 0 ? (
                          <Select
                            size="sm"
                            aria-label="Role"
                            selectedKeys={user.roleId ? [String(user.roleId)] : []}
                            placeholder="Assign role"
                            classNames={{ trigger: "min-h-7 h-7 w-32 bg-white border border-gray-200/60 shadow-none text-xs rounded-[4px]" }}
                            onSelectionChange={(keys) => {
                              const selected = Array.from(keys)[0] as string;
                              if (selected && Number(selected) !== user.roleId) {
                                handleRoleAssign(user.id, Number(selected));
                              }
                            }}
                          >
                            {roles.map((role) => (
                              <SelectItem key={String(role.id)}>{role.name}</SelectItem>
                            ))}
                          </Select>
                        ) : (
                          <Chip
                            size="sm"
                            variant="flat"
                            className="font-bold border-none"
                            color="primary"
                            classNames={{ base: "h-5", content: "text-[10px]" }}
                            radius="sm"
                          >
                            {user.roleName || 'No role'}
                          </Chip>
                        )}
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="sm"
                          variant="flat"
                          className="font-bold border-none"
                          color={user.active ? 'success' : 'default'}
                          classNames={{ base: "h-5", content: "text-[10px]" }}
                          radius="sm"
                        >
                          {user.active ? 'Active' : 'Disabled'}
                        </Chip>
                      </TableCell>
                      <TableCell>
                        <span className="text-gray-600 text-xs font-medium">
                          {formatJoinDate(new Date(user.createdAt))}
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        {canManageUsers && currentUser?.id !== user.id && (
                          <Button
                            isIconOnly
                            size="sm"
                            variant="light"
                            className={user.active
                              ? "text-gray-400 hover:text-red-500 hover:bg-red-50"
                              : "text-gray-400 hover:text-green-500 hover:bg-green-50"
                            }
                            isLoading={toggleStatusMutation.isPending}
                            onPress={() => handleToggleStatus(user.id, user.active)}
                          >
                            {user.active ? <UserX size={16} /> : <UserCheck size={16} />}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>

        {/* Invite User Modal */}
        <InviteUserModal
          isOpen={isModalOpen}
          tenantId={currentUser?.tenant?.id as number}
          onClose={() => setIsModalOpen(false)}
          onSuccess={() => refetch()}
        />
      </div>
    </main>
  );
}
