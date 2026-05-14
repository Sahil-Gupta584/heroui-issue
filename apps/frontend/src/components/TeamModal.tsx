import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Input,
  Textarea,
  Select,
  SelectItem,
  addToast,
} from "@heroui/react"
import { useEffect } from "react"
import { useMutation, useQuery } from "@tanstack/react-query"
import { orpc } from "@/orpc/client"
import { useForm } from "react-hook-form"
import { z } from "zod"
import { zodResolver } from "@hookform/resolvers/zod"
import { authClient } from "@/lib/auth-client"

const teamSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  description: z.string().max(500).optional(),
  color: z.string().regex(/^[0-9A-Fa-f]{6}$/, "Must be a valid hex color (6 characters)"),
  defaultRoleId: z.string().optional(),
})

type TeamFormData = z.infer<typeof teamSchema>

interface TeamModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  mode: "create" | "edit"
  team?: {
    id: number
    name: string
    description: string | null
    color: string
    defaultRoleId: number | null
  }
}

export default function TeamModal({ isOpen, onClose, onSuccess, mode, team }: TeamModalProps) {
  const { data: session } = authClient.useSession()
  const tenantId = session?.user?.tenant?.id

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
    watch,
    setValue,
  } = useForm<TeamFormData>({
    resolver: zodResolver(teamSchema),
    defaultValues: {
      name: "",
      description: "",
      color: "000000",
      defaultRoleId: "",
    },
  })

  const colorValue = watch("color")

  const { data: rolesData } = useQuery({
    ...orpc.roles.listRoles.queryOptions({
      input: { tenantId: tenantId! },
    }),
    enabled: !!tenantId && isOpen,
  })

  const roles = rolesData?.roles ?? []

  useEffect(() => {
    if (mode === "edit" && team) {
      reset({
        name: team.name,
        description: team.description || "",
        color: team.color,
        defaultRoleId: team.defaultRoleId?.toString() || "",
      })
    } else {
      reset({
        name: "",
        description: "",
        color: "000000",
        defaultRoleId: "",
      })
    }
  }, [mode, team, isOpen, reset])

  const createMutation = useMutation(
    orpc.teams.create.mutationOptions({
      onSuccess: (data) => {
        addToast({ description: `Team "${data.name}" created`, color: "success" })
        onSuccess()
        onClose()
      },
      onError: (error: Error) => {
        addToast({ description: error.message || "Failed to create team", color: "danger" })
      },
    })
  )

  const updateMutation = useMutation(
    orpc.teams.update.mutationOptions({
      onSuccess: () => {
        addToast({ description: "Team updated", color: "success" })
        onSuccess()
        onClose()
      },
      onError: (error: Error) => {
        addToast({ description: error.message || "Failed to update team", color: "danger" })
      },
    })
  )

  const onSubmit = (data: TeamFormData) => {
    if (!tenantId) return

    const payload = {
      tenantId,
      name: data.name,
      description: data.description || undefined,
      color: data.color,
      defaultRoleId: data.defaultRoleId ? parseInt(data.defaultRoleId) : undefined,
    }

    if (mode === "create") {
      createMutation.mutate(payload)
    } else if (team) {
      updateMutation.mutate({
        id: team.id,
        ...payload,
      })
    }
  }

  const isLoading = createMutation.isPending || updateMutation.isPending

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      placement="center"
      scrollBehavior="inside"
    >
      <ModalContent>
        <form onSubmit={handleSubmit(onSubmit)}>
          <ModalHeader className="text-base font-semibold">
            {mode === "create" ? "Create Team" : "Edit Team"}
          </ModalHeader>
          <ModalBody className="gap-4">
            <Input
              label="Team Name"
              placeholder="Enter team name"
              isRequired
              {...register("name")}
              isInvalid={!!errors.name}
              errorMessage={errors.name?.message}
              size="sm"
            />

            <Textarea
              label="Description"
              placeholder="Optional team description"
              {...register("description")}
              isInvalid={!!errors.description}
              errorMessage={errors.description?.message}
              size="sm"
              minRows={2}
            />

            <div className="flex gap-3 items-start">
              <div className="flex-1">
                <Input
                  label="Color (Hex)"
                  placeholder="000000"
                  maxLength={6}
                  {...register("color")}
                  isInvalid={!!errors.color}
                  errorMessage={errors.color?.message}
                  size="sm"
                  startContent={<span className="text-gray-400">#</span>}
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-xs text-gray-600 font-medium">Pick Color</label>
                <input
                  type="color"
                  value={`#${colorValue}`}
                  onChange={(e) => {
                    const hex = e.target.value.substring(1)
                    setValue("color", hex)
                  }}
                  className="w-10 h-10 rounded-md border border-gray-200 cursor-pointer"
                />
              </div>
            </div>

            <Select
              label="Default Role"
              placeholder="Select a role (optional)"
              selectedKeys={watch("defaultRoleId") ? new Set([watch("defaultRoleId")!]) : new Set()}
              onSelectionChange={(keys) => {
                const value = Array.from(keys as Set<string>)[0]
                setValue("defaultRoleId", value || "")
              }}
              size="sm"
              description="Auto-assigned to new users joining this team"
            >
              {roles.map((role) => (
                <SelectItem key={role.id.toString()}>
                  {role.name}
                </SelectItem>
              ))}
            </Select>
          </ModalBody>
          <ModalFooter>
            <Button variant="flat" onPress={onClose} size="sm">
              Cancel
            </Button>
            <Button
              color="primary"
              type="submit"
              isLoading={isLoading}
              size="sm"
            >
              {mode === "create" ? "Create" : "Update"}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  )
}
