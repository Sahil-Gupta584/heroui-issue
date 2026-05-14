import { sendInvite } from "@/routes/invite/-actions";
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Input,
  Select,
  SelectItem,
} from "@heroui/react";
import { addToast } from "@heroui/react";
import { Mail } from "lucide-react";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { orpc } from "@/orpc/client";

interface InviteUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  tenantId: number;
}

interface InviteFormData {
  email: string;
  role: string;
}

export default function InviteUserModal({
  isOpen,
  onClose,
  onSuccess,
  tenantId,
}: InviteUserModalProps) {
  const [formData, setFormData] = useState<InviteFormData>({
    email: "",
    role: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: rolesData, isLoading: rolesLoading } = useQuery({
    ...orpc.roles.listRoles.queryOptions({
      input: { tenantId },
    }),
    enabled: isOpen && !!tenantId,
  });

  const roles = rolesData?.roles ?? [];

  useEffect(() => {
    if (!roles.length) return;

    setFormData((current) => {
      if (current.role && roles.some((role) => role.name === current.role)) {
        return current;
      }

      const defaultRole = [...roles].sort((a, b) => b.authority_rank - a.authority_rank)[0];
      return {
        ...current,
        role: defaultRole?.name ?? "",
      };
    });
  }, [roles]);

  useEffect(() => {
    if (!isOpen) {
      setFormData({ email: "", role: "" });
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      const response = await sendInvite({
        data: { email: formData.email, role: formData.role, tenantId },
      });

      if (response.error) {
        addToast({ description: response.error || "Failed to send invite", color: "danger" });
        return;
      }

      addToast({ description: `Invite sent to ${formData.email}`, color: "success" });
      onSuccess();
      setFormData({ email: "", role: roles[0]?.name ?? "" });
      onClose();
    } catch (error) {
      console.error("Error inviting user:", error);
      addToast({ description: "Failed to send invite", color: "danger" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <ModalContent>
        <form onSubmit={handleSubmit}>
          <ModalHeader className="flex flex-col gap-1">
            <h2 className="text-xl font-semibold">Invite Team Member</h2>
            <p className="text-sm text-gray-500">
              Send an invitation to a new team member
            </p>
          </ModalHeader>
          <ModalBody>
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-medium mb-2">
                  Email Address
                </label>
                <Input
                  value={formData.email}
                  onChange={(e) =>
                    setFormData({ ...formData, email: e.target.value })
                  }
                  placeholder="colleague@company.com"
                  required
                  type="email"
                  variant="bordered"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Role</label>
                <Select
                  labelPlacement="outside"
                  selectedKeys={formData.role ? [formData.role] : []}
                  onSelectionChange={(keys) => {
                    const selected = Array.from(keys)[0] as string;
                    if (selected) {
                      setFormData({ ...formData, role: selected });
                    }
                  }}
                  variant="bordered"
                  isLoading={rolesLoading}
                  isDisabled={rolesLoading || roles.length === 0}
                  placeholder={rolesLoading ? "Loading roles..." : "Select a role"}
                >
                  {roles.map((role) => (
                    <SelectItem key={role.name}>
                      {role.name}
                    </SelectItem>
                  ))}
                </Select>
              </div>
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              color="primary"
              type="submit"
              isLoading={isSubmitting}
              startContent={<Mail size={16} />}
              isDisabled={!formData.role || roles.length === 0}
            >
              Send Invite
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
