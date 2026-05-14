export interface DynamoRule {
  id?: number;
  rule_id: string;
  tenant_id: number;
  tenant_name?: string;
  name: string;
  key: string;
  description?: string;
  active: boolean;
  createdBy?: number;
  createdAt: string;
  triggeredCount?: number;
  lastTriggered?: string | null;
}
