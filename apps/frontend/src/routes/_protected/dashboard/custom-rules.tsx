import { createFileRoute, redirect } from '@tanstack/react-router';
import { Button, Chip, CardBody, addToast } from '@heroui/react';
import { Plus, Trash2, Play, Pause, Loader2 } from 'lucide-react';
import { Card } from '@/components/Card';
import CreateRuleModal from '@/components/CreateRuleModal';
import { useState, useEffect } from 'react';
import type { DynamoRule } from '@/lib/types';
import { getSession } from '@/lib/auth-server';
import { trackEvent } from '@/lib/mixpanel';

export const Route = createFileRoute('/_protected/dashboard/custom-rules')({
  head: () => ({
    meta: [{ title: "Custom Rules | Vera Intelligence" }],
  }),
  beforeLoad: async () => {
    const session = await getSession();
    if (session?.user?.role === 'agent') {
      throw redirect({ to: '/dashboard/conversations' });
    }
  },
  component: CustomRulesPage,
});

function CustomRulesPage() {
  const [rules, setRules] = useState<DynamoRule[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const { user } = Route.useRouteContext()
  const fetchRules = async () => {
    try {
      const response = await fetch('/api/rules');
      if (!response.ok) {
        throw new Error('Failed to fetch rules');
      }
      const data = await response.json();
      setRules(data.rules);
    } catch (error) {
      console.error('Error fetching rules:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRules();
  }, []);

  const handleRuleCreated = (newRule: DynamoRule) => {
    setRules((prev) => [...prev, newRule]);
  };

  const handleToggleStatus = async (rule: DynamoRule) => {
    try {
      const response = await fetch(`/api/rules?id=${rule.rule_id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          active: !rule.active,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to update rule');
      }

      setRules((prev) =>
        prev.map((r) => (r.rule_id === rule.rule_id ? { ...r, active: !r.active } : r))
      );
      addToast({ description: `Rule ${rule.active ? 'paused' : 'enabled'}`, color: "success" });
    } catch (error) {
      console.error('Error toggling rule status:', error);
      addToast({ description: "Failed to update rule", color: "danger" });
    }
  };

  const handleDeleteRule = async (id: string) => {
    if (!confirm('Are you sure you want to delete this rule?')) return;
    trackEvent('action_clicked', { action: 'delete', page: 'custom-rules', user_id: user.id });
    try {
      const response = await fetch(`/api/rules?id=${id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to delete rule');
      }

      setRules((prev) => prev.filter((rule) => rule.rule_id !== id));
      addToast({ description: "Rule deleted", color: "success" });
    } catch (error) {
      console.error('Error deleting rule:', error);
      addToast({ description: "Failed to delete rule", color: "danger" });
    }
  };

  if (isLoading) {
    return (
      <main className="min-h-screen bg-[#F8F9FD] p-5 sm:p-7">
        <div className="max-w-[1400px] mx-auto flex items-center justify-center h-[60vh]">
          <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F8F9FD] p-5 sm:p-7">
      <div className="max-w-[1400px] mx-auto">
        {/* Header */}
        <div className="mb-5 flex justify-between items-start">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
              📜 Custom Rules
            </h1>
            <p className="text-[13px] text-gray-400 mt-0.5">
              Home / Custom Rules
            </p>
          </div>
          <Button
            color="primary"
            size="sm"
            className="font-semibold text-[13px]"
            startContent={<Plus size={16} />}
            onPress={() => {
              setIsModalOpen(true);
              trackEvent('button_clicked', { button: 'create_rule', page: 'custom_rules' });
            }}
          >
            Create Rule
          </Button>
        </div>

        {/* Rules Section */}
        <Card className="p-0 shadow-none border border-[#e8ecf1] overflow-hidden mb-6">
          <div className="px-5 py-3 border-b border-[#e8ecf1]">
            <h3 className="text-[13px] font-semibold text-gray-900">Active & Paused Rules</h3>
          </div>

          <div className="p-5">
            {rules.length === 0 ? (
              <div className="text-center py-10 text-gray-500 text-[13px]">
                No rules created yet. Click "Create Rule" to get started.
              </div>
            ) : (
              <div className="space-y-4">
                {rules.map((rule) => (
                  <Card key={rule.rule_id}>
                    <CardBody className="p-5">
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex items-center gap-3">
                          <h3 className="font-semibold text-gray-900">{rule.name}</h3>
                          <Chip
                            size="sm"
                            color={rule.active ? 'success' : 'default'}
                            variant="flat"
                            className="font-bold text-[10px] uppercase"
                            radius="sm"
                          >
                            {rule.active ? 'active' : 'paused'}
                          </Chip>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            isIconOnly
                            variant="light"
                            size="sm"
                            className="text-gray-400 hover:text-blue-600 h-8 w-8"
                            onPress={() => {
                              handleToggleStatus(rule);
                              trackEvent('toggle_changed', { toggle: 'rule_active', rule_id: rule.rule_id, page: 'custom_rules' });
                            }}
                          >
                            {rule.active ? (
                              <Pause size={16} />
                            ) : (
                              <Play size={16} />
                            )}
                          </Button>
                          <Button
                            isIconOnly
                            variant="light"
                            size="sm"
                            className="text-gray-400 hover:text-red-500 h-8 w-8"
                            onPress={() => {
                              handleDeleteRule(rule.rule_id);
                              trackEvent('action_clicked', { action: 'delete', rule_id: rule.rule_id, page: 'custom_rules' });
                            }}
                          >
                            <Trash2 size={16} />
                          </Button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex gap-3 items-center">
                          <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider w-20">KEY</span>
                          <code className="text-[12px] text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-100">{rule.key}</code>
                        </div>

                        <div className="flex gap-3 items-start">
                          <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider w-20 mt-0.5">DESCRIPTION</span>
                          <p className="text-[13px] text-gray-600 flex-1">{rule.description}</p>
                        </div>
                      </div>

                      {rule.lastTriggered && (
                        <div className="flex items-center gap-2 text-[11px] text-gray-400 mt-4 pt-3 border-t border-gray-50">
                          <span>Last triggered: {rule.lastTriggered}</span>
                        </div>
                      )}
                    </CardBody>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </Card>

        <Card className="p-0 shadow-none border border-[#e8ecf1] overflow-hidden">
          <div className="px-5 py-3 border-b border-[#e8ecf1]">
            <h3 className="text-[13px] font-semibold text-gray-900">Rule Examples</h3>
          </div>
          <div className="p-5 space-y-3">
            {[
              { title: "Financial Risk Detection", desc: "IF refund promised > $100 THEN flag High Severity" },
              { title: "Policy Override Alert", desc: "IF contains \"exception\" + no approval tag THEN flag High Severity + Notify" },
              { title: "Response Time Monitoring", desc: "IF first response > 4 hours THEN flag Medium Severity" }
            ].map((example, i) => (
              <div key={i} className="bg-blue-50/50 p-4 rounded-lg border border-blue-100/50">
                <h4 className="text-[13px] font-semibold text-blue-900">{example.title}</h4>
                <code className="text-[11px] text-blue-600 bg-white/60 px-1.5 py-0.5 rounded border border-blue-100 mt-2 block w-fit font-mono">
                  {example.desc}
                </code>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <CreateRuleModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onRuleCreated={handleRuleCreated}
      />
    </main>
  );
}
