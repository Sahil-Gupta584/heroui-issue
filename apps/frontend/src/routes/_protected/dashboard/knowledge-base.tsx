import { createFileRoute } from "@tanstack/react-router";
import { Button, Chip, CardBody, useDisclosure, Modal, ModalContent, ModalHeader, ModalBody, addToast, Accordion, AccordionItem } from "@heroui/react";
import { Plus, FileText } from "lucide-react";
import { Card } from "@/components/Card";
import { Database, Upload, Link2, Lock } from "lucide-react";
import AddKnowledgeModal from "@/components/AddKnowledgeModal";
import { useState, useEffect } from "react";
import { authClient } from "@/lib/auth-client";
import { trackEvent } from "@/lib/mixpanel";
import { formatJoinDate } from "@/lib/utils";
import { userHasPermission } from '@/orpc/helpers';
import { P } from '@/lib/permissions';

export const Route = createFileRoute("/_protected/dashboard/knowledge-base")({
  head: () => ({
    meta: [{ title: "Knowledge Base | Vera Intelligence" }],
  }),
  beforeLoad: ({ context }) => {
    const user = context.user as any;
    if (!userHasPermission(user, P.DOCUMENTS_VIEW)) {
      throw new Error("You don't have permission to view documents");
    }
  },
  component: KnowledgeBasePage,
});

interface KnowledgeItem {
  id: string;
  name: string;
  category: string;
  tenant: {
    id: number | undefined;
    name: string | undefined;
  };
  fileType: string;
  processingStatus: string;
  size: number;
  lastModified: Date;
  url: string;
}

const availableIntegrations = [
  {
    id: "1",
    name: "Google Drive",
    icon: <Database size={24} className="text-gray-400" />,
    comingSoon: true,
  },
  {
    id: "2",
    name: "Notion",
    icon: <Database size={24} className="text-gray-400" />,
    comingSoon: true,
  },
  {
    id: "3",
    name: "Upload Files",
    icon: <Upload size={24} className="text-gray-600" />,
    comingSoon: false,
  },
  {
    id: "4",
    name: "Paste Link",
    icon: <Link2 size={24} className="text-gray-600" />,
    comingSoon: false,
  },
];

function KnowledgeBasePage() {
  const { isOpen, onOpen, onClose } = useDisclosure();
  const { data: session } = authClient.useSession();
  const user = session?.user as any;
  const canManageDocuments = userHasPermission(user, P.DOCUMENTS_MANAGE);

  const handleDelete = async (key: string) => {
    if (!confirm('Delete this document? This cannot be undone.')) return;
    try {
      const res = await fetch(`/api/${session?.user?.tenant?.id}/knowledge-files?key=${encodeURIComponent(key)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      setKnowledgeItems((prev) => prev.filter((item) => item.id !== key));
      addToast({ description: "Document deleted", color: "success" });
    } catch {
      addToast({ description: "Failed to delete document", color: "danger" });
    }
  };

  const handleCategoryChange = async (key: string, currentCategory: string) => {
    const newCategory = currentCategory === 'kb' ? 'sop' : 'kb';
    try {
      const res = await fetch(`/api/${session?.user?.tenant?.id}/knowledge-files`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, category: newCategory }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setKnowledgeItems((prev) =>
        prev.map((item) =>
          item.id === key ? { ...item, id: data.newKey, categories: [newCategory] } : item
        )
      );
      addToast({ description: `Moved to ${newCategory.toUpperCase()}`, color: "success" });
    } catch {
      addToast({ description: "Failed to move document", color: "danger" });
    }
  };
  const [knowledgeItems, setKnowledgeItems] = useState<KnowledgeItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [viewingItem, setViewingItem] = useState<KnowledgeItem | null>(null);
  useEffect(() => {
    const fetchKnowledgeFiles = async () => {
      try {
        const response = await fetch(`/api/${session?.user?.tenant?.id}/knowledge-files`);
        if (response.ok) {
          const data = await response.json();
          setKnowledgeItems(data.files || []);
        }
      } catch (error) {
        console.error("Error fetching knowledge files:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchKnowledgeFiles();
  }, []);

  const handleKnowledgeAdded = () => {
    const fetchKnowledgeFiles = async () => {
      try {
        const response = await fetch(`/api/${session?.user?.tenant?.id}/knowledge-files`);
        if (response.ok) {
          const data = await response.json();
          setKnowledgeItems(data.files || []);
        }
      } catch (error) {
        console.error("Error fetching knowledge files:", error);
      }
    };
    fetchKnowledgeFiles();
  };

  return (
    <main className="min-h-screen bg-linear-to-br from-gray-50 to-gray-100 p-6 sm:p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8 flex justify-between items-start">
          <div>
            <h1 className="text-3xl font-semibold  mb-2">Knowledge Base</h1>
            <p className="text-gray-600">
              Manage your knowledge sources and indexed content
            </p>
          </div>
          {canManageDocuments && (
            <Button
              className="bg-black text-white hover:bg-gray-800 font-semibold"
              startContent={<Plus size={20} />}
              size="sm"
              onPress={() => {
                onOpen();
                trackEvent('button_clicked', { button: 'add_knowledge', page: 'knowledge_base' });
              }}
            >
              Add Knowledge
            </Button>
          )}
        </div>

        {/* Add Knowledge Modal */}
        <AddKnowledgeModal
          isOpen={isOpen}
          onClose={onClose}
          onSuccess={handleKnowledgeAdded}
        />

        {/* Document Viewer Modal */}
        <Modal
          isOpen={!!viewingItem}
          onClose={() => setViewingItem(null)}
          size="5xl"
          scrollBehavior="inside"
        >
          <ModalContent>
            <ModalHeader className="flex flex-col gap-1">
              <span>{viewingItem?.name}</span>
              <span className="text-xs font-normal text-gray-500">{viewingItem?.category?.toUpperCase()}</span>
            </ModalHeader>
            <ModalBody className="p-0">
              <iframe
                src={viewingItem?.url}
                className="w-full"
                style={{ height: '75vh', border: 'none' }}
                title={viewingItem?.name}
              />
            </ModalBody>
          </ModalContent>
        </Modal>

        {/* Indexed Knowledge — accordion by category */}
        <Card className="p-6 mb-8">
          {isLoading ? (
            <div className="text-center py-8">
              <p className="text-gray-500">Loading knowledge files...</p>
            </div>
          ) : knowledgeItems.length === 0 ? (
            <div className="text-center py-12">
              <FileText size={48} className="text-gray-300 mx-auto mb-4" />
              <p className="text-gray-600 mb-2">No knowledge files uploaded yet</p>
              <p className="text-sm text-gray-500">Upload files to get started</p>
            </div>
          ) : (
            <Accordion selectionMode="multiple" defaultExpandedKeys={
              [...new Set(knowledgeItems.map((i) => i.category ?? 'uncategorized'))]
            }>
              {[...new Set(knowledgeItems.map((i) => i.category ?? 'uncategorized'))].map((category) => {
                const items = knowledgeItems.filter((i) => (i.category ?? 'uncategorized') === category);
                return (
                  <AccordionItem
                    key={category}
                    title={
                      <span className="font-semibold text-gray-900">
                        {category.toUpperCase()}
                        <Chip size="sm" variant="flat" radius="sm" className="ml-2 text-xs">{items.length}</Chip>
                      </span>
                    }
                  >
                    <div className="space-y-3 pb-2">
                      {items.map((item) => (
                        <Card key={item.id} className="p-4 hover:bg-content1">
                          <CardBody className="p-0">
                            <div className="flex items-start justify-between gap-4">
                              <div className="flex items-start gap-3 flex-1">
                                <FileText size={15} className="text-secondary mt-0.5 shrink-0" />
                                <div className="flex-1">
                                  <h3 className="font-semibold text-gray-900 mb-1">{item.name}</h3>
                                  <p className="text-xs text-gray-500">Last updated: {formatJoinDate(item.lastModified)}</p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {item.url && (
                                  <Button size="sm" variant="bordered" className="font-medium text-primary" onPress={() => {
                                    setViewingItem(item);
                                    trackEvent('view_clicked', { page: 'knowledge_base', item_id: item.id });
                                  }}>
                                    View
                                  </Button>
                                )}
                                {canManageDocuments && (
                                  <Button size="sm" variant="bordered" className="font-medium text-gray-600" onPress={() => {
                                    handleCategoryChange(item.id, item.category);
                                    trackEvent('action_clicked', { action: 'move_to_sop', item_id: item.id, page: 'knowledge_base' });
                                  }}>
                                    Move to {item.category === 'kb' ? 'SOP' : 'KB'}
                                  </Button>
                                )}
                                {canManageDocuments && (
                                  <Button size="sm" variant="light" className="font-medium text-red-500" onPress={() => {
                                    handleDelete(item.id);
                                    trackEvent('action_clicked', { action: 'delete', item_id: item.id, page: 'knowledge_base' });
                                  }}>
                                    Delete
                                  </Button>
                                )}
                              </div>
                            </div>
                          </CardBody>
                        </Card>
                      ))}
                    </div>
                  </AccordionItem>
                );
              })}
            </Accordion>
          )}
        </Card>

        {/* Available Integrations */}
        <Card className="p-6">
          <h2 className="text-lg font-semibold mb-6">Available Integrations</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {availableIntegrations.map((integration) => (
              <div
                key={integration.id}
                onClick={() => {
                  if (!integration.comingSoon) {
                    onOpen();
                    trackEvent('integration_clicked', { integration: integration.name.toLowerCase().replace(' ', '_'), page: 'knowledge_base' });
                  }
                }}
                className={`relative p-4 h-24 flex flex-col items-center justify-center text-center gap-2 border rounded-lg transition-all ${integration.comingSoon
                  ? "border-dashed border-gray-300 bg-gray-50 cursor-not-allowed"
                  : "border-gray-200 hover:border-indigo-300 hover:bg-indigo-50 cursor-pointer"
                  }`}
              >
                <div
                  className={
                    integration.comingSoon ? "text-gray-400" : "text-gray-600"
                  }
                >
                  {integration.icon}
                </div>
                <h3
                  className={`font-semibold text-sm ${integration.comingSoon ? "text-gray-500" : "text-gray-900"
                    }`}
                >
                  {integration.name}
                </h3>
                {integration.comingSoon && (
                  <div className="absolute top-2 right-2">
                    <Chip size="sm" color="warning">
                      Coming Soon
                    </Chip>
                  </div>
                )}
                {integration.comingSoon && (
                  <Lock size={14} className="absolute bottom-2 text-gray-400" />
                )}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </main>
  );
}
