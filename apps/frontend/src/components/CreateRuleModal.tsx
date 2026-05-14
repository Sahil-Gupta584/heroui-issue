import type { DynamoRule } from '@/lib/types';
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Input,
  Textarea,
  addToast,
} from '@heroui/react';
import { useState } from 'react';

interface CreateRuleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRuleCreated: (rule: DynamoRule) => void;
}

interface RuleFormData {
  name: string;
  key: string;
  description: string;
}

export default function CreateRuleModal({
  isOpen,
  onClose,
  onRuleCreated,
}: CreateRuleModalProps) {
  const [formData, setFormData] = useState<RuleFormData>({
    name: '',
    key: '',
    description: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleKeyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    // Convert to lowercase with underscores, no spaces
    const formatted = value
      .toLowerCase()
      .replace(/\s+/g, '_')
      .replace(/[^a-z0-9_]/g, '');
    setFormData({ ...formData, key: formatted });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name || !formData.key || !formData.description) {
      addToast({ description: "Please fill in all fields", color: "warning" });
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch('/api/rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      if (!response.ok) {
        throw new Error('Failed to create rule');
      }

      const newRule = await response.json();
      onRuleCreated(newRule.rule || newRule);
      addToast({ description: "Rule created", color: "success" });
      setFormData({ name: '', key: '', description: '' });
      onClose();
    } catch (error) {
      console.error('Error creating rule:', error);
      addToast({ description: "Failed to create rule", color: "danger" });
    } finally {
      setIsSubmitting(false);
    }
  };
  return (
    <Modal isOpen={isOpen} onClose={onClose} size="md">
      <ModalContent>
        <form onSubmit={handleSubmit}>
          <ModalHeader className="flex flex-col gap-1">
            <h2 className="text-xl font-semibold">Create Custom Rule</h2>
            <p className="text-sm text-gray-500">
              Define a custom rule for your organization
            </p>
          </ModalHeader>
          <ModalBody className="space-y-6">
            {/* Rule Name */}
            <div>
              <label className="block text-sm font-medium mb-2">Rule Name</label>
              <Input
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                placeholder="e.g., High-Value Refund Alert"
                required
                variant="bordered"
              />
            </div>

            {/* Key */}
            <div>
              <label className="block text-sm font-medium mb-2">Key</label>
              <Input
                value={formData.key}
                onChange={handleKeyChange}
                placeholder="e.g., high_value_refund"
                required
                variant="bordered"
                description="Identifier with underscores, no spaces (2-3 words)"
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium mb-2">
                Description
              </label>
              <Textarea
                value={formData.description}
                onChange={(e) =>
                  setFormData({ ...formData, description: e.target.value })
                }
                placeholder="e.g., Agents should not process refunds above $100 USD without manager approval"
                required
                variant="bordered"
                minRows={4}
              />
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              className="bg-black text-white hover:bg-gray-800"
              type="submit"
              isLoading={isSubmitting}
            >
              Create Rule
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
