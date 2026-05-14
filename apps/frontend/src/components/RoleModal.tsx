import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Input,
  Checkbox,
  addToast,
} from "@heroui/react"
import { useState, useEffect } from "react"
import { useMutation, useQuery } from "@tanstack/react-query"
import { orpc } from "@/orpc/client"
import { ROLE_NAME_REGEX, ALL_PERM_COLUMNS } from "@/lib/permissions"

interface RoleModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  mode: "create" | "edit"
  role?: {
    id: number
    name: string
    description: string | null
    perms_conversations: string
    perms_organisation: string
    perms_documents: string
    perms_rubrics: string
    isSystem: boolean
  }
}

type GroupedBits = Record<string, bigint>

const GROUP_LABELS: Record<string, string> = {
  conversations: 'Conversations',
  documents: 'Documents',
  organisation: 'Organisation',
  rubrics: 'Rubrics',
}

export default function RoleModal({ isOpen, onClose, onSuccess, mode, role }: RoleModalProps) {
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [bits, setBits] = useState<GroupedBits>({})

  const { data: permData } = useQuery({
    ...orpc.roles.listPermissions.queryOptions({ input: undefined as any }),
    enabled: isOpen,
  })

  const groups = permData?.groups ?? []

  useEffect(() => {
    if (mode === "edit" && role) {
      setName(role.name)
      setDescription(role.description || "")
      setBits({
        perms_conversations: BigInt(role.perms_conversations),
        perms_organisation: BigInt(role.perms_organisation),
        perms_documents: BigInt(role.perms_documents),
        perms_rubrics: BigInt(role.perms_rubrics),
      })
    } else {
      setName("")
      setDescription("")
      setBits({})
    }
  }, [mode, role, isOpen])

  const createMutation = useMutation(
    orpc.roles.createRole.mutationOptions({
      onSuccess: (data) => {
        addToast({ description: `Role "${data.name}" created`, color: "success" })
        onSuccess()
        onClose()
      },
      onError: (error: Error) => {
        addToast({ description: error.message || "Failed to create role", color: "danger" })
      },
    })
  )

  const updateMutation = useMutation(
    orpc.roles.updateRole.mutationOptions({
      onSuccess: () => {
        addToast({ description: "Role updated", color: "success" })
        onSuccess()
        onClose()
      },
      onError: (error: Error) => {
        addToast({ description: error.message || "Failed to update role", color: "danger" })
      },
    })
  )

  const getColumnBits = (columnName: string): bigint => bits[columnName] ?? 0n

  const toggleBit = (columnName: string, bitIndex: number) => {
    const mask = 1n << BigInt(bitIndex)
    setBits((prev) => {
      const current = prev[columnName] ?? 0n
      const updated = (current & mask) === mask ? current & ~mask : current | mask
      return { ...prev, [columnName]: updated }
    })
  }

  const toggleGroup = (group: typeof groups[number]) => {
    const columnName = group.permissions[0]?.column_name
    if (!columnName) return

    const groupMask = group.permissions.reduce((acc, p) => acc | (1n << BigInt(p.bit_index)), 0n)
    const current = bits[columnName] ?? 0n
    const allSelected = (current & groupMask) === groupMask

    setBits((prev) => ({
      ...prev,
      [columnName]: allSelected ? current & ~groupMask : current | groupMask,
    }))
  }

  const isGroupSelected = (group: typeof groups[number]): boolean => {
    const columnName = group.permissions[0]?.column_name
    if (!columnName) return false
    const groupMask = group.permissions.reduce((acc, p) => acc | (1n << BigInt(p.bit_index)), 0n)
    const current = bits[columnName] ?? 0n
    return (current & groupMask) === groupMask
  }

  const isGroupIndeterminate = (group: typeof groups[number]): boolean => {
    const columnName = group.permissions[0]?.column_name
    if (!columnName) return false
    const groupMask = group.permissions.reduce((acc, p) => acc | (1n << BigInt(p.bit_index)), 0n)
    const current = bits[columnName] ?? 0n
    const intersection = current & groupMask
    return intersection > 0n && intersection !== groupMask
  }

  const hasAnyBitsSet = ALL_PERM_COLUMNS.some((col) => (bits[col] ?? 0n) > 0n)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    if (!ROLE_NAME_REGEX.test(name)) {
      addToast({ description: "Role name must start with a letter or number", color: "warning" })
      return
    }

    if (!hasAnyBitsSet) {
      addToast({ description: "Select at least one permission", color: "warning" })
      return
    }

    if (mode === "create") {
      createMutation.mutate({
        name,
        description: description || undefined,
        perms_conversations: (bits.perms_conversations ?? 0n).toString(),
        perms_organisation: (bits.perms_organisation ?? 0n).toString(),
        perms_documents: (bits.perms_documents ?? 0n).toString(),
        perms_rubrics: (bits.perms_rubrics ?? 0n).toString(),
      })
    } else if (role) {
      updateMutation.mutate({
        roleId: role.id,
        name: role.isSystem ? undefined : name,
        description: description || undefined,
        perms_conversations: (bits.perms_conversations ?? 0n).toString(),
        perms_organisation: (bits.perms_organisation ?? 0n).toString(),
        perms_documents: (bits.perms_documents ?? 0n).toString(),
        perms_rubrics: (bits.perms_rubrics ?? 0n).toString(),
      })
    }
  }

  const isSubmitting = createMutation.isPending || updateMutation.isPending

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="4xl" scrollBehavior="inside">
      <ModalContent>
        <form onSubmit={handleSubmit}>
          <ModalHeader className="flex flex-col gap-1">
            <h2 className="text-xl font-semibold">
              {mode === "create" ? "Create Role" : `Edit Role: ${role?.name}`}
            </h2>
            <p className="text-sm text-gray-500">
              {mode === "create"
                ? "Define a new role with custom permissions"
                : "Modify permissions for this role"}
            </p>
          </ModalHeader>
          <ModalBody className="overflow-y-auto max-h-[60vh]">
            <div className="space-y-6">
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2">Role Name</label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Sales Manager"
                    required
                    variant="bordered"
                    isDisabled={mode === "edit" && role?.isSystem}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">Description</label>
                  <Input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Brief description of this role's purpose"
                    variant="bordered"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-3">Permissions</label>
                <div className="space-y-4">
                  {groups.map((group) => (
                    <div key={group.group_name} className="border border-gray-200 rounded-lg p-3">
                      <Checkbox
                        isSelected={isGroupSelected(group)}
                        isIndeterminate={isGroupIndeterminate(group)}
                        onValueChange={() => toggleGroup(group)}
                        classNames={{ label: "text-sm font-semibold text-gray-900", }}
                        color="default"
                      >
                        {GROUP_LABELS[group.group_name] || group.group_name}
                      </Checkbox>
                      <div className="ml-7 mt-2 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                        {group.permissions.map((perm) => {
                          const mask = 1n << BigInt(perm.bit_index)
                          const colBits = getColumnBits(perm.column_name)
                          return (
                            <div key={`${perm.column_name}-${perm.bit_index}`}>
                              <Checkbox
                                size="sm"
                                isSelected={(colBits & mask) === mask}
                                onValueChange={() => toggleBit(perm.column_name, perm.bit_index)}
                                classNames={{ label: "text-xs text-gray-700"}}
                                color="default"
                              >
                                {perm.permission_title}
                              </Checkbox>
                              <p className="ml-7 text-[10px] text-gray-400 leading-tight">
                                {perm.permission_description}
                              </p>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button color="primary" type="submit" isLoading={isSubmitting}>
              {mode === "create" ? "Create Role" : "Save Changes"}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}
