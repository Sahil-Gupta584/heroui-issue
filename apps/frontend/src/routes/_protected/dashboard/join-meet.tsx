import { createFileRoute } from "@tanstack/react-router";
import {
  addToast,
  Button,
  Divider,
  Input,
  Select,
  SelectItem,
} from "@heroui/react";
import { Video, ExternalLink, Clock } from "lucide-react";
import { useState, useEffect } from "react";
import { Card } from "@/components/Card";
import { authClient } from "@/lib/auth-client";
import { joinMeet } from "./join-meet/-actions";

export const Route = createFileRoute("/_protected/dashboard/join-meet")({
  component: JoinMeetPage,
});

function JoinMeetPage() {
  const { data: session } = authClient.useSession();
  const [meetingLink, setMeetingLink] = useState("");
  const [selectedAgentId, setSelectedAgentId] = useState<null|number>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [agents, setAgents] = useState<Array<{ id: string; name: string }>>([]);

  const currentUser = session?.user;
  const isAdminOrSupervisor =
    currentUser?.role === "admin" || currentUser?.role === "supervisor";

  // Fetch agents if user is admin/supervisor
  useEffect(() => {
    (async () => {
      if (isAdminOrSupervisor) {
        const res = await fetch("/api/agents?limit=100");
        const result = await res.json();
        if (result.agents) {
          setAgents(result.agents);
        }
      }
    })();
  }, [isAdminOrSupervisor]);

  const handleJoinMeet = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      if (!meetingLink.trim()) {
        throw new Error("Please enter a meeting link");
      }

      const agentId =
        isAdminOrSupervisor && selectedAgentId
          ? selectedAgentId
          : currentUser?.id;

      if (!agentId) {
        throw new Error("Agent ID not found");
      }

      if (!currentUser?.tenant?.id) {
        throw new Error("Tenant ID not found");
      }

      // Call the server function
      const result = await joinMeet({
        data: {
          meeting_url: meetingLink,
          tenant_id: currentUser.tenant.id,
          agent_id: agentId,
        },
      });

      if (!result.success) {
        throw new Error(result.message);
      }

      addToast({
        description: "Bot joined the meeting successfully!",
        color: "success",
      });
      setMeetingLink("");
      setSelectedAgentId(null);
    } catch (error) {
      console.error("Error joining meeting:", error);
      addToast({
        description: "Failed to join meeting. Please try again.",
        color: "danger",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const steps = [
    {
      number: 1,
      title: "Paste your Google Meet link above",
      description: "Get the link from your Google Meet invitation",
    },
    {
      number: 2,
      title: "Our bot joins the meeting as a participant",
      description: "The bot will appear in your meeting",
    },
    {
      number: 3,
      title: "Real-time analysis and transcription begins",
      description: "Our AI analyzes the conversation for risks and insights",
    },
    {
      number: 4,
      title: "Review insights and risks after the meeting in your dashboard",
      description: "Access detailed analysis and recommendations",
    },
  ];

  const platforms = [
    {
      name: "Google Meet",
      href: "https://meet.google.com",
      status: "available",
    },
    {
      name: "Zoom",
      href: "https://zoom.us",
      status: "coming-soon",
    },
    {
      name: "Microsoft Teams",
      href: "https://teams.microsoft.com",
      status: "coming-soon",
    },
  ];

  return (
    <main className="min-h-screen bg-linear-to-br from-gray-50 to-gray-100 p-6 sm:p-8">
      <div className="mx-auto">
        {/* Header */}
        <div className="mb-4">
          <h1 className="text-3xl font-semibold text-gray-900 mb-2">
            Join Meet
          </h1>
          <p className="text-gray-600">
            Have our bot join your meeting to analyze conversations in real-time
          </p>
        </div>

        {/* Meeting Bot Card */}
        <Card className="p-8 mb-4">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-lg flex items-center justify-center">
                <Video size={24} className="text-secondary" />
              </div>
              <h2 className="text-2xl font-semibold text-gray-900">
                Meeting Bot
              </h2>
            </div>
          </div>

          <form onSubmit={handleJoinMeet} className="space-y-6">
            {/* Meeting Link Input */}
            <div>
              <label className="block text-sm font-medium mb-2">
                Meeting Link
              </label>
              <Input
                placeholder="Paste your Google Meet link here..."
                value={meetingLink}
                onValueChange={setMeetingLink}
                name="meet-link"
                variant="bordered"
                size="lg"
                required
              />
              <p className="text-sm text-gray-600 mt-2">
                Our bot will join the meeting and analyze the conversation for
                risks and insights
              </p>
            </div>

            {isAdminOrSupervisor && agents.length > 0 && (
              <div>
                <label className="block text-sm font-medium mb-2">
                  Select Agent (Optional)
                </label>
                <Select
                  placeholder="Select an agent to add the bot for"
                  variant="bordered"
                  selectedKeys={selectedAgentId ? [selectedAgentId] : []}
                  onSelectionChange={(keys) => {
                    const selected = Array.from(keys)[0];
                    setSelectedAgentId(Number(selected));
                  }}
                >
                  {agents.map((agent) => (
                    <SelectItem key={agent.id}>{agent.name}</SelectItem>
                  ))}
                </Select>
                <p className="text-xs text-gray-500 mt-2">
                  Leave blank to add the bot for yourself
                </p>
              </div>
            )}

            {/* Submit Button */}
            <div className="flex justify-end">
              <Button
                startContent={<Video size={20} />}
                color="secondary"
                size="lg"
                type="submit"
                isLoading={isSubmitting}
                disabled={!meetingLink?.trim()}
                className="font-semibold"
              >
                Join Meet
              </Button>
            </div>
          </form>

          <Divider className="my-8" />
          <div>
            <h3 className="text-sm font-semibold text-gray-900 mb-4">
              Supported Platforms
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {platforms.map((platform) => (
                <div key={platform.name}>
                  {platform.status === "available" ? (
                    <Button
                      href={platform.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      startContent={
                        <ExternalLink
                          size={16}
                          className="text-gray-400 group-hover:text-blue-500"
                        />
                      }
                      variant="ghost"
                      className="w-full justify-start"
                    >
                      <span className="text-sm font-medium text-gray-700">
                        {platform.name}
                      </span>
                    </Button>
                  ) : (
                    <Button
                      isDisabled
                      startContent={
                        <Clock size={16} className="text-gray-400" />
                      }
                      variant="flat"
                      className="w-full justify-start text-gray-500"
                    >
                      <span className="text-sm font-medium">
                        {platform.name} - Coming Soon
                      </span>
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
          <Divider className="my-8" />

          {/* How It Works Section */}
          <div>
            <h3 className="text-lg font-semibold text-gray-900 mb-8">
              How It Works
            </h3>

            <div className="space-y-6">
              {steps.map((step) => (
                <div key={step.number} className="flex gap-6">
                  <div className="shrink-0">
                    <div className="flex items-center justify-center w-10 h-10 rounded-full bg-blue-100">
                      <span className="text-sm font-semibold text-secondary">
                        {step.number}
                      </span>
                    </div>
                  </div>
                  <div className="flex-1 pt-1">
                    <h4 className="text-sm font-semibold text-gray-900 mb-1">
                      {step.title}
                    </h4>
                    <p className="text-sm text-gray-600">{step.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>
    </main>
  );
}
