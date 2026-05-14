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
} from "@heroui/react";
import { Link2 } from "lucide-react";
import { FileUploadArea } from "@/components/fileUploadArea";
import { useState } from "react";
import { trackEvent } from "@/lib/mixpanel";

interface AddKnowledgeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

type TCategory = "sop" | "kb";
interface KnowledgeFormData {
  uploadedFile: File | null;
  pasteLink: string;
  customKnowledge: string;
  category: TCategory;
}

export default function AddKnowledgeModal({
  isOpen,
  onClose,
  onSuccess,
}: AddKnowledgeModalProps) {
  const [formData, setFormData] = useState<KnowledgeFormData>({
    uploadedFile: null,
    pasteLink: "",
    customKnowledge: "",
    category: "kb",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleFileSelect = (files: FileList) => {
    if (files && files[0]) {
      setFormData({
        ...formData,
        uploadedFile: files[0],
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    trackEvent('upload_clicked', { upload_type: 'files', page: 'knowledge_base' });
    try {
      if (
        !formData.uploadedFile &&
        !formData.pasteLink &&
        !formData.customKnowledge
      ) {
        addToast({ description: "Please provide at least one knowledge source", color: "warning" });
        return;
      }

      if (formData.uploadedFile) {
        const formDataToSend = new FormData();
        formDataToSend.append("file", formData.uploadedFile);
        formDataToSend.append("category", formData.category);

        const uploadResponse = await fetch("/api/upload/sop", {
          method: "POST",
          body: formDataToSend,
        });

        if (!uploadResponse.ok) {
          const errorData = await uploadResponse.json().catch(() => null);
          throw new Error(errorData?.error || "Failed to upload file");
        }
      }

      addToast({ description: "Knowledge added successfully", color: "success" });
      onSuccess();
      setFormData({ uploadedFile: null, pasteLink: "", customKnowledge: "", category: "kb" });
      onClose();
    } catch (error) {
      console.error("Error adding knowledge:", error);
      addToast({
        description:
          error instanceof Error
            ? error.message
            : "Failed to add knowledge. Please try again.",
        color: 'danger',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="lg">
      <ModalContent>
        <form onSubmit={handleSubmit}>
          <ModalHeader className="flex flex-col gap-1">
            <h2 className="text-xl font-semibold">Add Knowledge</h2>
            <p className="text-sm text-gray-500">
              Add knowledge sources to your knowledge base
            </p>
          </ModalHeader>
          <ModalBody>
            <div>
              <label className="block text-sm font-medium mb-2">
                Upload File
              </label>
              <FileUploadArea
                accept=".pdf,.doc,.docx,.txt"
                multiple={false}
                maxFiles={1}
                maxSize={10 * 1024 * 1024}
                onFileSelect={handleFileSelect}
              />
              {formData.uploadedFile && (
                <p className="text-sm text-gray-600 mt-2">
                  Selected: {formData.uploadedFile.name}
                </p>
              )}
            </div>

            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-200"></div>
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-2 bg-white text-gray-500">OR</span>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">
                Paste Link
              </label>
              <Input
                value={formData.pasteLink}
                onChange={(e) =>
                  setFormData({ ...formData, pasteLink: e.target.value })
                }
                placeholder="https://..."
                variant="bordered"
                startContent={<Link2 size={18} className="text-gray-400" />}
                onPaste={() => {
                  trackEvent('upload_clicked', { upload_type: 'paste_link', page: 'knowledge_base' });
                }}
              />
            </div>

            <div>
              <label className="block text-sm font-medium mb-2">
                Custom Knowledge
              </label>
              <Textarea
                value={formData.customKnowledge}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    customKnowledge: e.target.value,
                  })
                }
                placeholder="Enter custom knowledge or procedures..."
                variant="bordered"
                minRows={4}
              />
            </div>
            <Select
              label="Select Category"
              labelPlacement="outside-top"
              variant="bordered"
              onChange={(s) =>
                setFormData((prev) => ({
                  ...prev,
                  category: s.target.value as TCategory,
                }))
              }
              selectedKeys={[formData.category]}
            >
              <SelectItem key="kb">Knowledge Base</SelectItem>
              <SelectItem key="sop">SOP</SelectItem>
            </Select>
          </ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              color="primary"
              type="submit"
              isLoading={isSubmitting}
              className="bg-black text-white hover:bg-gray-800"
            >
              Add Knowledge
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
