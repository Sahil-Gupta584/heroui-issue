import { createFileRoute } from "@tanstack/react-router";
import {
  Input,
  Select,
  SelectItem,
  Switch,
  Button,
  CardBody,
  Divider,
  Avatar,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  useDisclosure,
  Chip,
} from "@heroui/react";
import { Building2, Bell, Shield, Save, AlertCircle, LogOut, User, Camera, Clock, XCircle, Download } from "lucide-react";
import { Card } from "@/components/Card";
import { authClient } from "@/lib/auth-client";
import { useState, useEffect, useRef } from "react";
import { timezones } from "@/lib/constants";
import { updateTenant } from "@/routes/api/auth/-actions";
import { addToast } from "@heroui/react";
import { trackEvent } from "@/lib/mixpanel";
import { useMutation, useQuery } from "@tanstack/react-query";
import { orpc } from "@/orpc/client";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { userHasPermission } from "@/orpc/helpers";
import { P } from "@/lib/permissions";

export const Route = createFileRoute("/_protected/dashboard/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const { data: session, isPending, refetch } = authClient.useSession();
  const tenant = session?.user?.tenant;
  const isAgent = session?.user?.role === 'agent';
  const canManageSettings = userHasPermission(session?.user as any, P.ORGANISATION_MANAGE_SETTINGS);

  const [companyName, setCompanyName] = useState("");
  const [timezone, setTimezone] = useState("pst");
  const [industry, setIndustry] = useState("technology_software");
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [piiMasking, setPiiMasking] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [isSavingName, setIsSavingName] = useState(false);

  const initialOrgSettings = useRef({ companyName: "", timezone: "pst", industry: "technology_software" });
  const initialUserName = useRef("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);

  // ── Data Deletion modal state ──────────────────────────────────────────────
  const { isOpen: isDeletionModalOpen, onOpen: openDeletionModal, onClose: closeDeletionModal } = useDisclosure();

  const deletionConfirmSchema = z.object({
    confirmationName: z
      .string()
      .min(1, "Organisation name is required")
      .refine(
        (val) => val.trim().toLowerCase() === (tenant?.name ?? "").trim().toLowerCase(),
        "Name does not match. Please type the exact organisation name.",
      ),
  });

  type DeletionConfirmForm = z.infer<typeof deletionConfirmSchema>;

  const {
    register,
    handleSubmit,
    reset: resetDeletionForm,
    formState: { errors: deletionErrors },
  } = useForm<DeletionConfirmForm>({
    resolver: zodResolver(deletionConfirmSchema),
  });

  /** Fetch active deletion request for this tenant */
  const tenantId = session?.user?.tenant?.id;
  const { data: deletionStatusData, refetch: refetchDeletionStatus } = useQuery({
    ...orpc.deletion.getDeletionStatus.queryOptions({ input: { tenantId: tenantId! } }),
    enabled: !!tenantId && canManageSettings,
  });
  const activeDeletionRequest = deletionStatusData?.request ?? null;

  const requestDeletionMutation = useMutation(
    orpc.deletion.requestDeletion.mutationOptions({
      onSuccess: () => {
        addToast({
          description: `Data deletion scheduled. Your data will be permanently erased in 30 days.`,
          color: "warning",
        });
        trackEvent("data_deletion_requested", {
          tenant_id: tenantId,
          page: "settings",
        });
        closeDeletionModal();
        resetDeletionForm();
        refetchDeletionStatus();
      },
      onError: (error: Error) => {
        addToast({ description: error.message || "Failed to request deletion", color: "danger" });
      },
    }),
  );

  const onDeletionSubmit = (data: DeletionConfirmForm) => {
    if (!tenantId) return;
    requestDeletionMutation.mutate({ tenantId, confirmationName: data.confirmationName });
  };

  const cancelDeletionMutation = useMutation(
    orpc.deletion.cancelDeletion.mutationOptions({
      onSuccess: () => {
        addToast({ description: "Deletion request cancelled successfully.", color: "success" });
        trackEvent("data_deletion_cancelled", { tenant_id: tenantId, page: "settings" });
        refetchDeletionStatus();
      },
      onError: (error: Error) => {
        addToast({ description: error.message || "Failed to cancel deletion", color: "danger" });
      },
    }),
  );

  const handleCancelDeletion = () => {
    if (!tenantId || !activeDeletionRequest) return;
    if (!confirm("Are you sure you want to cancel the pending data deletion request?")) return;
    cancelDeletionMutation.mutate({
      tenantId,
      deletionRequestId: activeDeletionRequest.id,
    });
  };

  const graceDeadline = activeDeletionRequest?.createdAt
    ? new Date(activeDeletionRequest.createdAt)
    : null;

  if (graceDeadline) {
    graceDeadline.setDate(graceDeadline.getDate() + 30); // Add 7 days grace period
  }

  const graceExpired = graceDeadline ? new Date() >= graceDeadline : false;
  // ── End Data Deletion state ───────────────────────────────────────────────

  // ── Data Export (DSAR) state ──────────────────────────────────────────────
  const requestExportMutation = useMutation(
    orpc.dataExport.requestDataExport.mutationOptions({
      onSuccess: (data) => {
        addToast({
          description: data.message || "Export started. You'll receive an email with the download link.",
          color: "success",
        });
        trackEvent("data_export_requested", {
          tenant_id: tenantId,
          job_id: data.jobId,
          page: "settings",
        });
      },
      onError: (error: Error) => {
        if (error.message.includes("rate limit")) {
          addToast({
            description: "Export rate limit: one export per 24 hours. Please try again later.",
            color: "warning",
          });
        } else {
          addToast({
            description: error.message || "Failed to start export",
            color: "danger",
          });
        }
      },
    })
  );

  const handleRequestExport = () => {
    if (!tenantId) return;
    requestExportMutation.mutate({ tenantId });
  };
  // ── End Data Export state ─────────────────────────────────────────────────

  // ── Leave Team mutation ───────────────────────────────────────────────────
  const leaveTeamMutation = useMutation(
    orpc.users.leaveTeam.mutationOptions({
      onSuccess: async () => {
        await authClient.signOut();
        window.location.href = '/login';
      },
      onError: (error: Error) => {
        addToast({ description: error.message || "Failed to leave team", color: "danger" });
      },
    })
  );
  // ── End Leave Team state ──────────────────────────────────────────────────

  // Mutation for updating PII masking setting
  const updateSettingsMutation = useMutation(
    orpc.settings.updateTenantSettings.mutationOptions({
      onSuccess: () => {
        addToast({ description: "Privacy settings saved", color: "success" });
        trackEvent('settings_saved', { section: 'privacy', pii_masking: piiMasking, page: 'settings' });
      },
      onError: (error) => {
        console.error('Error saving privacy settings:', error);
        addToast({ description: "Failed to save settings", color: "danger" });
      }
    })
  )

  useEffect(() => {
    if (tenant) {
      const name = tenant.name || "";
      const tz = tenant.timezone || "pst";
      const ind = tenant.industry?.replace("_", " ") || "technology_software";
      setCompanyName(name);
      setTimezone(tz);
      setIndustry(ind);
      initialOrgSettings.current = { companyName: name, timezone: tz, industry: ind };
      setPiiMasking(tenant.pii_masking);
      const prefs = (tenant.prefs as any) || {};
      setEmailAlerts(prefs.email_alerts ?? false);
    }
    if (session?.user?.name) {
      setDisplayName(session.user.name);
      initialUserName.current = session.user.name;
    }
  }, [tenant, session]);

  const handleSaveName = async () => {
    setIsSavingName(true);
    try {
      await authClient.updateUser({ name: displayName });

      if (displayName !== initialUserName.current) {
        trackEvent('input_changed', { field: 'display_name', value: displayName, page: 'settings' });
        initialUserName.current = displayName;
      }

      addToast({ description: "Name updated", color: "success" });
      await refetch();
    } catch {
      addToast({ description: "Failed to update name", color: "danger" });
    } finally {
      setIsSavingName(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault()
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 1024 * 1024) {
      addToast({ description: "Image size must be less than 1MB", color: "danger" });
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("tenantId", String(session?.user.tenant?.id || "default"));

      const response = await fetch(`/api/users/${session?.user.id}/update-photo`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Upload failed");
      }

      const result = await response.json();

      if (result?.success && result.url) {
        addToast({ description: "Profile photo updated", color: "success" });
        await refetch();
      } else {
        throw new Error(result?.message || "Upload failed");
      }
    } catch (error) {
      console.error("Failed to upload photo:", error);
      addToast({ description: "Failed to upload profile photo", color: "danger" });
    } finally {
      setIsUploading(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await updateTenant({
        data: {
          name: companyName,
          timezone,
          industry: industry.replace(" ", "_"),
          tenantId: session?.user.tenant?.id as number,
        },
      });

      const current = {
        company_name: companyName,
        timezone: timezone,
        industry: industry.replace(" ", "_")
      };
      const initial = {
        company_name: initialOrgSettings.current.companyName,
        timezone: initialOrgSettings.current.timezone,
        industry: initialOrgSettings.current.industry.replace(" ", "_"),
      };

      if (current.company_name !== initial.company_name) {

        trackEvent('input_changed', { field: 'company_name', value: current.company_name, page: 'settings' });
      }
      if (current.timezone !== initial.timezone) {
        trackEvent('input_changed', { field: 'timezone', value: current.timezone, page: 'settings' });
      }
      if (current.industry !== initial.industry) {
        trackEvent('input_changed', { field: 'industry', value: current.industry, page: 'settings' });
      }

      initialOrgSettings.current = { companyName, timezone, industry };

      addToast({ description: "Settings saved", color: "success" });
      await refetch();
    } catch (error) {
      console.error("Failed to save settings:", error);
      addToast({ description: "Failed to save settings", color: "danger" });
    } finally {
      setIsSaving(false);
    }
  };

  if (isPending) {
    return (
      <main className="min-h-screen bg-linear-to-br from-gray-50 to-gray-100 p-6 sm:p-8">
        <div className="max-w-3xl mx-auto">
          <div className="animate-pulse space-y-4">
            <div className="h-8 bg-gray-200 rounded w-1/3"></div>
            <div className="h-64 bg-gray-200 rounded"></div>
          </div>
        </div>
      </main>
    );
  }
  return (
    <main className="bg-linear-to-br from-gray-50 to-gray-100 p-6 sm:p-8">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="mb-10">
          <h1 className="text-2xl font-semibold text-gray-900 mb-2">
            Settings
          </h1>
          <p className="text-gray-600">
            Configure your vera intelligence workspace
          </p>
        </div>

        {/* Profile Section */}
        <Card className="mb-8">
          <CardBody className="p-6">
            <div className="flex items-center gap-3 mb-6">
              <User size={24} className="text-gray-700" />
              <h2 className="text-lg font-semibold text-gray-900">Profile</h2>
            </div>

            <div className="flex items-center gap-6 mb-8">
              <div className="relative group">
                <Avatar
                  src={session?.user.image || undefined}
                  name={session?.user.name || "User"}
                  className="w-24 h-24 text-xl"
                  showFallback
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-full opacity-0 group-hover:opacity-100 transition-opacity disabled:cursor-not-allowed"
                >
                  <Camera className="text-white w-6 h-6" />
                </button>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handlePhotoUpload}
                  accept="image/*"
                  className="hidden"
                />
                {isUploading && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/20 rounded-full">
                    <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  </div>
                )}
              </div>
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-1">
                  Profile Photo
                </h3>
                <p className="text-xs text-gray-500 mb-3">
                  Click on the image to update. PNG, JPG or GIF. Max 1MB.
                </p>
                <Button
                  size="sm"
                  variant="bordered"
                  onPress={() => fileInputRef.current?.click()}
                  isLoading={isUploading}
                  className="font-medium"
                >
                  Change Photo
                </Button>
              </div>
            </div>

            <div className="flex items-end gap-4">
              <div className="flex-1">
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Display Name
                </label>
                <Input
                  placeholder="Enter your name"
                  value={displayName}
                  onValueChange={(v) => {
                    setDisplayName(v);
                  }}
                  variant="bordered"
                  size="lg"
                />
              </div>
              <Button
                size="lg"
                className="bg-black text-white hover:bg-gray-800 font-semibold"
                startContent={<Save size={16} />}
                isLoading={isSavingName}
                onPress={() => {
                  handleSaveName();
                  trackEvent('button_clicked', { button: 'save', page: 'settings' });
                }}
              >
                Save
              </Button>
            </div>

            <div className="mt-4">
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Email
              </label>
              <Input
                value={session?.user?.email ?? ""}
                variant="bordered"
                size="lg"
                isReadOnly
                isDisabled
              />
            </div>
          </CardBody>
        </Card>

        {/* Organization Section */}
        <Card className="mb-8">
          <CardBody className="p-6">
            <div className="flex items-center gap-3 mb-6">
              <Building2 size={24} className="text-gray-700" />
              <h2 className="text-lg font-semibold text-gray-900">
                Organization
              </h2>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSave();
              }}
              className="space-y-6"
            >
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Company Name
                </label>
                <Input
                  placeholder="Enter company name"
                  value={companyName}
                  onValueChange={(v) => {
                    setCompanyName(v);
                  }}
                  variant="bordered"
                  size="lg"
                  isDisabled={!canManageSettings}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Timezone
                  </label>
                  <Select
                    selectedKeys={new Set([timezone])}
                    onSelectionChange={(keys) => {
                      const val = Array.from(keys)[0] as string;
                      setTimezone(val);
                    }}
                    variant="bordered"
                    size="lg"
                    isDisabled={!canManageSettings}
                    name="timezone"
                  >
                    {timezones.map((option) => (
                      <SelectItem key={option.key}>{option.label}</SelectItem>
                    ))}
                  </Select>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Industry
                  </label>
                  <Select
                    selectedKeys={new Set([industry.toLowerCase().replace(/\s+/g, '_')])}
                    onSelectionChange={(keys) => {
                      const val = Array.from(keys)[0] as string;
                      setIndustry(val.replace(/_/g, ' '));
                    }}
                    variant="bordered"
                    size="lg"
                    isDisabled={!canManageSettings}
                  >
                    <SelectItem key="technology_software">
                      Technology / Software
                    </SelectItem>
                    <SelectItem key="e_commerce_retail">
                      E-commerce / Retail
                    </SelectItem>
                    <SelectItem key="finance">Finance</SelectItem>
                    <SelectItem key="healthcare">Healthcare</SelectItem>
                    <SelectItem key="education">Education</SelectItem>
                    <SelectItem key="real_estate">Real Estate</SelectItem>
                    <SelectItem key="telecommunication">
                      Telecommunication
                    </SelectItem>
                    <SelectItem key="manufacturing">Manufacturing</SelectItem>
                    <SelectItem key="professional_services">
                      Professional Services
                    </SelectItem>
                    <SelectItem key="others">Others</SelectItem>
                  </Select>
                </div>
              </div>
              <div className="flex justify-end">
                <Button
                  size="sm"
                  className="bg-black text-white hover:bg-gray-800 font-semibold"
                  startContent={<Save size={16} />}
                  isLoading={isSaving}
                  type="submit"
                  isDisabled={!canManageSettings}
                >
                  Save Organization
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>

        {/* Alerts & Notifications Section */}
        {canManageSettings && <Card className="mb-8">
          <CardBody className="p-6">
            <div className="flex items-center gap-3 mb-6">
              <Bell size={24} className="text-gray-700" />
              <h2 className=" font-semibold text-gray-900">
                Alerts & Notifications
              </h2>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!tenant) return;
                updateSettingsMutation.mutate({
                  tenantId: tenant.id,
                  email_alerts: emailAlerts
                }, {
                  onSuccess: () => {
                    addToast({ description: "Notification settings saved", color: "success" });
                    trackEvent('settings_saved', { section: 'notifications', email_alerts: emailAlerts, page: 'settings' });
                  }
                });
              }}
              className="space-y-6"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-sm text-gray-900 mb-1">
                    Email Alerts
                  </h3>
                  <p className="text-xs text-gray-600">
                    Receive email notifications for high-severity risks
                  </p>
                </div>
                <Switch
                  isSelected={emailAlerts}
                  onValueChange={(val) => {
                    setEmailAlerts(val);
                    trackEvent('toggle_changed', { toggle: 'email_alerts', value: val, page: 'settings' });
                  }}
                  size="sm"
                />
              </div>

              <Divider />

              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-sm text-gray-900 mb-1">
                    Slack Integration
                  </h3>
                  <p className="text-xs text-gray-600">
                    Send alerts to Slack channel
                  </p>
                </div>
                <Button size="sm" variant="bordered" className="font-medium" onPress={() => trackEvent('button_clicked', { button: 'connect_slack', page: 'settings' })}>
                  Connect Slack
                </Button>
              </div>
              <div className="flex justify-end">
                <Button
                  size="sm"
                  className="bg-black text-white hover:bg-gray-800 font-semibold"
                  startContent={<Save size={16} />}
                  type="submit"
                >
                  Save Notifications
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>}

        {/* Data & Privacy Section */}
        {canManageSettings && <Card className="mb-8">
          <CardBody className="p-6">
            <div className="flex items-center gap-3 mb-6">
              <Shield size={24} className="text-gray-700" />
              <h2 className=" font-semibold text-gray-900">Data & Privacy</h2>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                updateSettingsMutation.mutate({
                  tenantId: session?.user?.tenant?.id as number,
                  pii_masking: piiMasking
                });
              }}
              className="space-y-6"
            >
              <div>
                <h3 className="font-semibold text-sm text-gray-900 mb-1">
                  Data Retention Period
                </h3>
                <p className="text-xs text-gray-600 mb-3">
                  Conversation data older than this will be automatically
                  deleted
                </p>
                <Select
                  defaultSelectedKeys={["90"]}
                  selectedKeys={new Set(["90"])}
                  variant="bordered"
                >
                  <SelectItem key="30">30 days</SelectItem>
                  <SelectItem key="60">60 days</SelectItem>
                  <SelectItem key="90">90 days</SelectItem>
                  <SelectItem key="180">180 days</SelectItem>
                </Select>
              </div>

              <Divider />

              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-sm text-gray-900 mb-1">
                    PII Masking
                  </h3>
                  <p className="text-xs text-gray-600">
                    Automatically mask personally identifiable information
                  </p>
                </div>
                <Switch
                  isSelected={piiMasking}
                  onValueChange={(val) => {
                    setPiiMasking(val);
                    trackEvent('toggle_changed', { toggle: 'pii_masking', value: val, page: 'settings' });
                  }}
                  size="sm"
                />
              </div>

              <Divider />

              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-sm text-gray-900 mb-1">
                    Audit Logs
                  </h3>
                  <p className="text-xs text-gray-600">
                    Track all user actions and data access
                  </p>
                </div>
                <Button
                  size="sm"
                  className="font-medium text-primary"
                  variant="bordered"
                  onPress={() => trackEvent('button_clicked', { button: 'view_logs', page: 'settings' })}
                >
                  View Logs
                </Button>
              </div>

              <Divider />

              <div>
                <h3 className="font-semibold text-sm text-gray-900 mb-1">
                  Export My Data
                </h3>
                <p className="text-xs text-gray-600 mb-3">
                  Download a copy of all your organisation's data (DPDPA s.8(1)). Includes call recordings, transcripts, analysis, user profiles, metrics and audit logs. You will receive an email with a download link when the export is ready. One export per 24 hours.
                </p>

                <Button
                  size="sm"
                  variant="bordered"
                  className="font-semibold"
                  startContent={<Download size={16} />}
                  isLoading={requestExportMutation.isPending}
                  onPress={handleRequestExport}
                >
                  {requestExportMutation.isPending ? "Requesting export…" : "Export My Data"}
                </Button>
              </div>

              <Divider />

              <div id="data-deletion">
                <h3 className="font-semibold text-sm text-gray-900 mb-1">
                  Data Deletion
                </h3>
                <p className="text-xs text-gray-600 mb-3">
                  Permanently delete all organization data. This action cannot
                  be undone.
                </p>

                {/* Active deletion request status banner */}
                {activeDeletionRequest && activeDeletionRequest.status === "pending" && (
                  <div className="mb-3 p-3 rounded-lg bg-amber-50 border border-amber-200">
                    <div className="flex items-start gap-2">
                      <Clock size={16} className="text-amber-600 mt-0.5 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-amber-800 mb-0.5">
                          Data Deletion Scheduled
                        </p>
                        <p className="text-xs text-amber-700">
                          {graceExpired
                            ? "Grace period has elapsed. Deletion will be executed shortly."
                            : `Your organisation's data will be permanently deleted on ${graceDeadline?.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}. You may cancel before this date.`}
                        </p>
                      </div>
                      <Chip size="sm" color="warning" variant="flat">Pending</Chip>
                    </div>
                    {!graceExpired && (
                      <Button
                        size="sm"
                        variant="bordered"
                        color="warning"
                        className="mt-2 font-semibold"
                        startContent={<XCircle size={14} />}
                        isLoading={cancelDeletionMutation.isPending}
                        onPress={handleCancelDeletion}
                      >
                        Cancel Deletion Request
                      </Button>
                    )}
                  </div>
                )}

                {!activeDeletionRequest && (
                  <Button
                    size="sm"
                    color="danger"
                    variant="solid"
                    className="font-semibold"
                    startContent={<AlertCircle size={18} />}
                    onPress={openDeletionModal}
                  >
                    Request Data Deletion
                  </Button>
                )}
                {activeDeletionRequest?.status === 'failed' && (
                  <div className="space-y-2">
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2">
                      <AlertCircle size={16} className="text-red-600 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-sm font-semibold text-red-800">Deletion request failed</p>
                        <p className="text-xs text-red-700 mt-0.5">The previous deletion attempt encountered an error. You can retry by submitting a new request.</p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      color="danger"
                      variant="solid"
                      className="font-semibold"
                      startContent={<AlertCircle size={18} />}
                      onPress={openDeletionModal}
                    >
                      Retry Data Deletion
                    </Button>
                  </div>
                )}
              </div>

              {/* ── Data Deletion Confirmation Modal ── */}
              <Modal
                isOpen={isDeletionModalOpen}
                onClose={() => { closeDeletionModal(); resetDeletionForm(); }}
                size="md"
                isDismissable={!requestDeletionMutation.isPending}
              >
                <ModalContent>
                  {() => (
                    <form onSubmit={handleSubmit(onDeletionSubmit)}>
                      <ModalHeader className="flex items-center gap-2">
                        <AlertCircle size={20} className="text-red-500" />
                        <span>Request Data Deletion</span>
                      </ModalHeader>
                      <ModalBody>
                        <div className="space-y-4">
                          <div className="p-3 rounded-lg bg-red-50 border border-red-200">
                            <p className="text-sm font-semibold text-red-800 mb-1">
                              This will permanently delete:
                            </p>
                            <ul className="text-xs text-red-700 space-y-1 list-disc list-inside">
                              <li>All users, sessions and account data</li>
                              <li>All call recordings, transcripts and analysis</li>
                              <li>All rules, knowledge files and SOP documents</li>
                              <li>All metrics, audit logs and billing history</li>
                              <li>All Mixpanel analytics data (GDPR erasure)</li>
                            </ul>
                          </div>
                          <div className="p-3 rounded-lg bg-blue-50 border border-blue-200">
                            <p className="text-xs text-blue-800">
                              <span className="font-semibold">30-day grace period:</span> Deletion will be scheduled for 30 days from now. You can cancel the request any time before the deadline.
                            </p>
                          </div>
                          <div>
                            <p className="text-sm text-gray-700 mb-2">
                              To confirm, type your organisation name:{" "}
                              <span className="font-semibold text-gray-900">{tenant?.name}</span>
                            </p>
                            <Input
                              {...register("confirmationName")}
                              placeholder="Type organisation name to confirm"
                              variant="bordered"
                              size="sm"
                              isDisabled={requestDeletionMutation.isPending}
                              isInvalid={!!deletionErrors.confirmationName}
                              errorMessage={deletionErrors.confirmationName?.message}
                            />
                          </div>
                        </div>
                      </ModalBody>
                      <ModalFooter>
                        <Button
                          variant="bordered"
                          size="sm"
                          type="button"
                          onPress={() => { closeDeletionModal(); resetDeletionForm(); }}
                          isDisabled={requestDeletionMutation.isPending}
                        >
                          Cancel
                        </Button>
                        <Button
                          color="danger"
                          size="sm"
                          className="font-semibold"
                          type="submit"
                          isLoading={requestDeletionMutation.isPending}
                        >
                          Schedule Deletion
                        </Button>
                      </ModalFooter>
                    </form>
                  )}
                </ModalContent>
              </Modal>
              <div className="flex justify-end">
                <Button
                  size="sm"
                  className="bg-black text-white hover:bg-gray-800 font-semibold"
                  startContent={<Save size={16} />}
                  type="submit"
                  isLoading={updateSettingsMutation.isPending}
                >
                  Save Privacy Settings
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>}

        {/* Leave Team — agents only */}
        {isAgent && (
          <Card className="mb-8 border border-red-200">
            <CardBody className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <LogOut size={24} className="text-red-500" />
                <h2 className="font-semibold text-gray-900">Leave Team</h2>
              </div>
              <p className="text-sm text-gray-600 mb-4">
                You will lose access to this organisation's workspace immediately.
              </p>
              <Button
                size="sm"
                color="danger"
                variant="solid"
                className="font-semibold"
                isLoading={leaveTeamMutation.isPending}
                onPress={() => {
                  if (!confirm('Are you sure you want to leave this team?')) return;
                  leaveTeamMutation.mutate({ userId: session!.user.id });
                }}
              >
                Leave Team
              </Button>
            </CardBody>
          </Card>
        )}
      </div>
    </main>
  );
}
