import { createFileRoute } from "@tanstack/react-router";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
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
import type { RowElement } from "@react-types/table";
import { GripVertical, Loader2, Pencil, Plus, Save, Shield, Trash2 } from "lucide-react";
import { Card } from "@/components/Card";
import { Chip } from "@/components/Chip";
import RoleModal from "@/components/RoleModal";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addToast } from "@heroui/react";
import { trackEvent } from "@/lib/mixpanel";
import { useMutation, useQuery } from "@tanstack/react-query";
import { orpc } from "@/orpc/client";

export const Route = createFileRoute("/_protected/dashboard/roles")({
  head: () => ({
    meta: [{ title: "Roles | Vera Intelligence" }],
  }),
  component: RolesPage,
});

type RoleRecord = {
  id: number
  name: string
  description: string | null
  authority_rank: number
  permissionCount: number
  userCount: number
  isSystem: boolean
  perms_conversations: string
  perms_organisation: string
  perms_documents: string
  perms_rubrics: string
}

function reorderRoles(list: RoleRecord[], draggedRoleId: number, targetRoleId: number) {
  const pinnedRoles = list.filter((role) => role.authority_rank === 0);
  const next = list.filter((role) => role.authority_rank !== 0);
  const fromIndex = next.findIndex((role) => role.id === draggedRoleId);
  const toIndex = next.findIndex((role) => role.id === targetRoleId);

  if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) {
    return list;
  }

  const [dragged] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, dragged);
  return [...pinnedRoles, ...next];
}

function getVisibleRank(roles: RoleRecord[], roleId: number) {
  return roles
    .filter((role) => role.authority_rank !== 0)
    .findIndex((role) => role.id === roleId) + 1;
}

function RoleDragHandle({ roleId }: { roleId: number }) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const rowRef = useRef<HTMLElement | null>(null);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: roleId });

  useEffect(() => {
    const row = buttonRef.current?.closest("tr");
    rowRef.current = row instanceof HTMLElement ? row : null;
    setNodeRef(rowRef.current);
    return () => {
      setNodeRef(null);
    };
  }, [setNodeRef]);

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;

    row.style.transform = CSS.Transform.toString(transform) ?? "";
    row.style.transition = transition ?? "";
    row.style.opacity = isDragging ? "0.82" : "1";
    row.style.zIndex = isDragging ? "2" : "";
    row.style.position = isDragging ? "relative" : "";
    row.style.willChange = isDragging ? "transform" : "";
    row.style.pointerEvents = isDragging ? "none" : "";
    row.classList.toggle("bg-[#f0f7ff]", isDragging);

    return () => {
      row.style.transform = "";
      row.style.transition = "";
      row.style.opacity = "";
      row.style.zIndex = "";
      row.style.position = "";
      row.style.willChange = "";
      row.style.pointerEvents = "";
      row.classList.remove("bg-[#f0f7ff]");
    };
  }, [isDragging, transform, transition]);

  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label="Reorder role"
      className={[
        "inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-400 transition",
        "cursor-grab hover:bg-gray-100 hover:text-gray-600 active:cursor-grabbing",
        isDragging ? "bg-blue-50 text-blue-600" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={{ touchAction: "none" }}
      {...attributes}
      {...listeners}
    >
      <GripVertical size={14} />
    </button>
  );
}

function RolesPage() {
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [roleModalMode, setRoleModalMode] = useState<"create" | "edit">("create");
  const [editingRole, setEditingRole] = useState<RoleRecord | null>(null);
  const [orderedRoles, setOrderedRoles] = useState<RoleRecord[]>([]);
  const [isRankChangingEnabled, setIsRankChangingEnabled] = useState(false);
  const lastFetchedOrderRef = useRef<string>("");
  const { user: currentUser } = Route.useRouteContext();
  const tenantId = currentUser?.tenant?.id;

  const { data, isLoading, refetch } = useQuery({
    ...orpc.roles.listRoles.queryOptions({
      input: { tenantId: tenantId! },
    }),
    enabled: !!tenantId,
  });

  const roles = useMemo(
    () =>
      ((data?.roles ?? []) as RoleRecord[]).filter(
        (role) => role.authority_rank !== null && role.authority_rank !== undefined,
      ),
    [data?.roles],
  );

  const fetchedRolesSignature = useMemo(
    () => roles.map((role) => `${role.id}:${role.authority_rank}`).join("|"),
    [roles],
  );

  useEffect(() => {
    if (lastFetchedOrderRef.current !== fetchedRolesSignature) {
      lastFetchedOrderRef.current = fetchedRolesSignature;
      setOrderedRoles(roles);
    }
  }, [fetchedRolesSignature, roles]);

  const deleteRoleMutation = useMutation(
    orpc.roles.deleteRole.mutationOptions({
      onSuccess: () => {
        addToast({ description: "Role deleted", color: "success" });
        refetch();
      },
      onError: (error: Error) => {
        addToast({ description: error.message || "Failed to delete role", color: "danger" });
      },
    })
  );

  const reorderRolesMutation = useMutation(
    orpc.roles.reorderRoles.mutationOptions({
      onSuccess: () => {
        addToast({ description: "Role order updated", color: "success" });
        refetch();
      },
      onError: (error: Error) => {
        addToast({ description: error.message || "Failed to save role order", color: "danger" });
        refetch();
      },
    })
  );

  const isReorderDirty =
    roles.length === orderedRoles.length &&
    roles.some((role, index) => role.id !== orderedRoles[index]?.id);

  useEffect(() => {
    if (!isReorderDirty) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [isReorderDirty]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const handleDeleteRole = useCallback((roleId: number, roleName: string) => {
    if (!confirm(`Delete role "${roleName}"? This cannot be undone.`)) return;
    trackEvent("action_clicked", { action: "delete_role", page: "roles", role_id: roleId });
    deleteRoleMutation.mutate({ roleId });
  }, [deleteRoleMutation]);

  const handleEditRole = useCallback((role: RoleRecord) => {
    setEditingRole(role);
    setRoleModalMode("edit");
    setRoleModalOpen(true);
    trackEvent("action_clicked", { action: "edit_role", page: "roles", role_id: role.id });
  }, []);

  const handleCreateRole = useCallback(() => {
    setEditingRole(null);
    setRoleModalMode("create");
    setRoleModalOpen(true);
    trackEvent("button_clicked", { button: "create_role", page: "roles" });
  }, []);

  const handleSaveOrder = useCallback(() => {
    reorderRolesMutation.mutate({
      roleIds: orderedRoles.filter((role) => role.authority_rank !== 0).map((role) => role.id),
    });
  }, [reorderRolesMutation, orderedRoles]);

  const handleDragEnd = useCallback(({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setOrderedRoles((current) => {
      const ids = current.filter((r) => r.authority_rank !== 0).map((r) => r.id);
      if (!ids.includes(Number(active.id)) || !ids.includes(Number(over.id))) return current;
      return reorderRoles(current, Number(active.id), Number(over.id));
    });
  }, []);

  const sortableRoleIds = useMemo(
    () => orderedRoles.filter((role) => role.authority_rank !== 0).map((role) => role.id),
    [orderedRoles],
  );
  const adminRole = useMemo(
    () => orderedRoles.find((role) => role.authority_rank === 0) ?? null,
    [orderedRoles],
  );
  const reorderableRoles = useMemo(
    () => orderedRoles.filter((role) => role.authority_rank !== 0),
    [orderedRoles],
  );

  const tableRows = useMemo((): RowElement<unknown>[] => {
    const rows: RowElement<unknown>[] = [];

    if (adminRole) {
      rows.push(
        <TableRow key={adminRole.id}>
          <TableCell>
            <span className="inline-flex h-7 w-7 items-center justify-center text-gray-300">
              <Shield size={14} />
            </span>
          </TableCell>
          <TableCell className="text-gray-500 text-xs font-semibold">0</TableCell>
          <TableCell>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#1A202C] text-xs">{adminRole.name}</span>
              {adminRole.isSystem && (
                <Chip size="sm" variant="flat" color="default" className="font-bold border-none" classNames={{ base: "h-4", content: "text-[9px]" }} radius="sm">
                  System
                </Chip>
              )}
            </div>
          </TableCell>
          <TableCell className="text-gray-600 text-xs max-w-[240px] truncate">
            {adminRole.description || "-"}
          </TableCell>
          <TableCell>
            <Chip size="sm" variant="flat" color="primary" className="font-bold border-none" classNames={{ base: "h-5", content: "text-[10px]" }} radius="sm">
              {adminRole.permissionCount} permissions
            </Chip>
          </TableCell>
          <TableCell className="text-gray-700 text-xs font-medium">
            {adminRole.userCount} {adminRole.userCount === 1 ? "user" : "users"}
          </TableCell>
          <TableCell>
            <div className="flex items-center gap-1" />
          </TableCell>
        </TableRow> as RowElement<unknown>,
      );
    }

    for (const role of reorderableRoles) {
      rows.push(
        <TableRow key={role.id}>
          <TableCell>
            {isRankChangingEnabled ? (
              <RoleDragHandle roleId={role.id} />
            ) : (
              <span className="inline-flex h-7 w-7" />
            )}
          </TableCell>
          <TableCell className="text-gray-500 text-xs font-semibold">
            {getVisibleRank(orderedRoles, role.id)}
          </TableCell>
          <TableCell>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#1A202C] text-xs">{role.name}</span>
              {role.isSystem && (
                <Chip size="sm" variant="flat" color="default" className="font-bold border-none" classNames={{ base: "h-4", content: "text-[9px]" }} radius="sm">
                  System
                </Chip>
              )}
            </div>
          </TableCell>
          <TableCell className="text-gray-600 text-xs max-w-[240px] truncate">
            {role.description || "-"}
          </TableCell>
          <TableCell>
            <Chip size="sm" variant="flat" color="primary" className="font-bold border-none" classNames={{ base: "h-5", content: "text-[10px]" }} radius="sm">
              {role.permissionCount} permissions
            </Chip>
          </TableCell>
          <TableCell className="text-gray-700 text-xs font-medium">
            {role.userCount} {role.userCount === 1 ? "user" : "users"}
          </TableCell>
          <TableCell>
            <div className="flex items-center gap-1">
              <Tooltip content="Edit permissions">
                <Button isIconOnly size="sm" variant="light" className="text-gray-400 hover:text-blue-500" onPress={() => handleEditRole(role)}>
                  <Pencil size={14} />
                </Button>
              </Tooltip>
              <Tooltip content="Delete role">
                <Button isIconOnly size="sm" variant="light" className="text-gray-400 hover:text-red-500" isLoading={deleteRoleMutation.isPending} onPress={() => handleDeleteRole(role.id, role.name)}>
                  <Trash2 size={14} />
                </Button>
              </Tooltip>
            </div>
          </TableCell>
        </TableRow> as RowElement<unknown>,
      );
    }

    return rows;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminRole, reorderableRoles, isRankChangingEnabled, orderedRoles, deleteRoleMutation.isPending, handleEditRole, handleDeleteRole]);

  return (
    <main className="min-h-screen bg-[#F8F9FD] p-5 sm:p-7">
      <div className="max-w-[1400px] mx-auto">
        <div className="mb-5 flex justify-between items-start gap-4">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
              <Shield size={20} /> Roles & Permissions
            </h1>
            <p className="text-[13px] text-gray-400 mt-0.5">Home / Roles</p>
          </div>
          <div className="flex items-center gap-2">
            {isReorderDirty && (
              <Button
                startContent={<Save size={16} />}
                color="default"
                size="sm"
                className="font-semibold text-[13px]"
                isLoading={reorderRolesMutation.isPending}
                onPress={handleSaveOrder}
              >
                Save Order
              </Button>
            )}
            <Button
              startContent={<GripVertical size={16} />}
              color={isRankChangingEnabled ? "primary" : "default"}
              variant={isRankChangingEnabled ? "solid" : "flat"}
              size="sm"
              className="font-semibold text-[13px]"
              onPress={() => setIsRankChangingEnabled((current) => !current)}
            >
              {isRankChangingEnabled ? "Disable Rank Change" : "Enable Rank Change"}
            </Button>
            <Button
              startContent={<Plus size={16} />}
              color="primary"
              size="sm"
              className="font-semibold text-[13px]"
              onPress={handleCreateRole}
            >
              Create Role
            </Button>
          </div>
        </div>

        <Card className="p-0">
          <div className="px-5 py-3 border-b border-[#e8ecf1] flex items-center justify-between gap-4">
            <h3 className="text-[13px] font-semibold text-gray-900">
              All Roles ({orderedRoles.length})
            </h3>
            <p className="text-[11px] text-gray-400">
              {isRankChangingEnabled
                ? "Drag non-admin roles to set authority order. Lower rank means more authority."
                : "Enable rank changing to reorder non-admin roles."}
            </p>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
            </div>
          ) : orderedRoles.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-gray-500 text-sm">
                No roles configured. Create your first role to get started.
              </p>
            </div>
          ) : (
            <div className="p-0 overflow-x-auto">
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={sortableRoleIds}
                  strategy={verticalListSortingStrategy}
                >
                  <Table
                    aria-label="Roles table"
                    classNames={{
                      wrapper: "shadow-none rounded-xl p-0",
                      tr: "border-b border-[#f1f5f9] hover:bg-[#f8fafc] transition-colors",
                      td: "py-3 text-[13px]",
                      th: "py-3",
                    }}
                  >
                    <TableHeader>
                      {["", "Rank", "Role", "Description", "Permissions", "Users", "Actions"].map(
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
                    <TableBody>{tableRows}</TableBody>
                  </Table>
                </SortableContext>
              </DndContext>
            </div>
          )}
        </Card>

        <RoleModal
          isOpen={roleModalOpen}
          onClose={() => setRoleModalOpen(false)}
          onSuccess={() => refetch()}
          mode={roleModalMode}
          role={editingRole ?? undefined}
        />
      </div>
    </main>
  );
}
