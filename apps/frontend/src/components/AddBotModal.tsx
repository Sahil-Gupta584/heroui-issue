import { Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button, Input, Select, SelectItem, addToast } from '@heroui/react'
import { Video, AlertTriangle } from 'lucide-react'
import { useState } from 'react'
import { authClient } from '@/lib/auth-client'
import { joinMeet } from '@/routes/_protected/dashboard/join-meet/-actions'
import { useQuery } from "@tanstack/react-query"
import { trackEvent } from '@/lib/mixpanel'
import { orpc } from '@/orpc/client'

interface AddBotModalProps {
  isOpen: boolean
  onClose: () => void
}

type Platform = 'google_meet' | 'teams' | 'zoom' | null

function detectPlatform(url: string): Platform {
  // Match full URL or just the meeting code (abc-defg-hij)
  const googleMeetPattern = /(?:meet\.google\.com\/)?([a-z]{3}-[a-z]{4}-[a-z]{3})/i
  if (url.includes('meet.google.com') || googleMeetPattern.test(url.trim())) return 'google_meet'
  if (url.includes('teams.microsoft.com') || url.includes('teams.live.com')) return 'teams'
  if (url.includes('zoom.us')) return 'zoom'
  return null
}

const pills = [
  { key: 'google_meet', label: 'Google Meet', comingSoon: false },
  { key: 'teams', label: 'Microsoft Teams', comingSoon: true },
  { key: 'zoom', label: 'Zoom', comingSoon: true },
]

export default function AddBotModal({ isOpen, onClose }: AddBotModalProps) {
  const { data: session } = authClient.useSession()
  const [meetingLink, setMeetingLink] = useState('')
  const [selectedAgentId, setSelectedAgentId] = useState(session?.user?.role === 'agent' ? (session.user.id) : '')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const currentUser = session?.user
  const isAgent = currentUser?.role === 'agent'
  const tenantId = currentUser?.tenant?.id
  const detectedPlatform = detectPlatform(meetingLink)

  const { data: deletionData } = useQuery({
    ...orpc.deletion.getDeletionStatus.queryOptions({ input: { tenantId: tenantId! } }),
    enabled: !!tenantId && !isAgent,
    staleTime: 5 * 60 * 1000,
  })
  const isPendingDeletion = deletionData?.request?.status === 'pending'

  const { data: agents = [], isLoading: agentsLoading } = useQuery({
    queryKey: ['agents', tenantId],
    queryFn: async () => {
      const response = await fetch(`/api/agents?limit=100&tenantId=${tenantId}`);
      const data = await response.json();
      return data?.agents || [];
    },
    enabled: isOpen && !!tenantId && !isAgent,
  })

  const handleClose = () => {
    setMeetingLink('')
    setSelectedAgentId('')
    onClose()
  }

  const handleSubmit = async () => {
    if (!meetingLink.trim()) return
    trackEvent('upload_clicked', { upload_type: 'paste_link', page: 'add_bot' });
    setIsSubmitting(true)
    try {
      let agentId: number
      if (isAgent) {
        agentId = currentUser?.id as number
      } else if (selectedAgentId) {
        agentId = Number(selectedAgentId)
      } else {
        throw new Error('Please select an agent')
      }
      if (!agentId) throw new Error('Agent ID not found')

      const response = await joinMeet({
        data: {
          meeting_url: meetingLink,
          tenant_id: currentUser?.tenant?.id as number,
          agent_id: agentId,
        },
      })

      if (!response.success) {
        addToast({ color: 'danger', description: response.message })
        return
      }

      addToast({ description: 'Bot will join the meeting shortly', color: 'success' })
      handleClose()
    } catch {
      addToast({ color: 'danger', description: 'Failed to join meet' })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} size="md" placement="center">
      <ModalContent>
        <ModalHeader className="flex items-center gap-2">
          <Video size={18} className="text-secondary" />
          Add Bot to Meeting
        </ModalHeader>
        <ModalBody className="pb-2">
          {isPendingDeletion && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200">
              <AlertTriangle size={15} className="text-amber-600 shrink-0 mt-0.5" />
              <p className="text-xs text-amber-800">
                Bot joining is disabled — this account is scheduled for deletion.
              </p>
            </div>
          )}
          <Input
            placeholder="Paste your meeting link..."
            value={meetingLink}
            onValueChange={setMeetingLink}
            variant="bordered"
            size="lg"
            autoFocus
          />

          {/* Platform pills */}
          <div className="flex gap-2 mt-1 flex-wrap">
            {pills.map((pill) => {
              const isActive = detectedPlatform === pill.key
              return (
                <span
                  key={pill.key}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border transition-colors ${pill.comingSoon
                    ? 'border-gray-200 text-gray-400 bg-gray-50'
                    : isActive
                      ? 'border-secondary bg-secondary/10 text-secondary'
                      : 'border-gray-200 text-gray-600 bg-white'
                    }`}
                >
                  {pill.label}
                  {pill.comingSoon && (
                    <span className="text-[10px] text-gray-400">· Soon</span>
                  )}
                </span>
              )
            })}
          </div>

          {/* Agent selection */}
          {isAgent ? '' : agentsLoading ? (
            <div className="mt-2 p-3 border border-gray-200 bg-gray-50 rounded-lg">
              <p className="text-sm text-gray-500">Loading agents...</p>
            </div>
          ) : agents.length === 0 ? (
            <div className="mt-2 p-3 border border-warning/50 bg-warning/10 rounded-lg">
              <p className="text-sm text-warning">
                No agents available.
              </p>
            </div>
          ) : (
            <Select
              label={"Select agent"}
              variant="bordered"
              size="sm"
              selectedKeys={selectedAgentId ? [selectedAgentId] : []}
              onSelectionChange={(keys) => {
                const selected = Array.from(keys)[0] as string
                setSelectedAgentId(selected)
              }}
              className="mt-2"
            >
              {agents.map((agent: { id: string; name: string }) => (
                <SelectItem key={agent.id}>{agent.name}</SelectItem>
              ))}
            </Select>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={handleClose}>Cancel</Button>
          <Button
            color="secondary"
            isLoading={isSubmitting}
            isDisabled={isPendingDeletion || detectedPlatform !== 'google_meet' || (!isAgent && !agentsLoading && agents.length > 0 && !selectedAgentId)}
            onPress={handleSubmit}
            startContent={<Video size={16} />}
          >
            Add Bot
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
