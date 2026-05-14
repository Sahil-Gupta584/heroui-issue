import { createFileRoute } from '@tanstack/react-router';
import { z } from "zod";
import { getSession } from "@/lib/auth-server";
import { logTenantAudit } from "@/lib/audit";
import type { DynamoRule } from "@/lib/types";
import { mixpanelServer } from "@/lib/mixpanel-server";
import {
  DynamoDBClient,
  PutItemCommand,
  QueryCommand,
  UpdateItemCommand,
  DeleteItemCommand,
  GetItemCommand,
} from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import { env } from '@/lib/env';
import { getRandomId } from '@/lib/utils';

// Initialize DynamoDB client
const dynamoClient = new DynamoDBClient({
  region: env.AWS_REGION || 'us-east-1',
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
  },
});


// Schemas
const createRuleSchema = z.object({
  name: z.string().min(1).max(255),
  key: z.string().min(1).max(255),
  description: z.string().min(1),
});

const updateRuleSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  key: z.string().min(1).max(255).optional(),
  description: z.string().min(1).optional(),
  active: z.boolean().optional(),
});

export const Route = createFileRoute('/api/rules/')({
  server: {
    handlers: {
      // GET - Retrieve all rules for a tenant
      GET: async ({ context, request }) => {
        try {


          const url = new URL(request.url);
          const tenantId = url.searchParams.get("tenantId") || context.user.tenant.id;

          const command = new QueryCommand({
            TableName: env.AWS_DYNAMODB_TABLE,
            KeyConditionExpression: 'tenant_id = :tenant_id',
            ExpressionAttributeValues: {
              ':tenant_id': { N: tenantId.toString() },
            },
            ScanIndexForward: false,
          });

          const response = await dynamoClient.send(command);
          const rules = response.Items?.map(item => unmarshall(item) as DynamoRule) || [];

          return new Response(JSON.stringify({ rules }), { status: 200 });
        } catch (error) {
          console.error("Error fetching rules:", error);
          return new Response(JSON.stringify({ error: "Failed to fetch rules" }), { status: 500 });
        }
      },

      // POST - Create a new rule
      POST: async ({ request }) => {
        try {
          const session = await getSession();
          if (!session?.user?.tenant?.id) {
            return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
          }
          if (session.user.role === 'agent') {
            return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 });
          }

          const tenantId = session.user.tenant.id;
          const userId = session.user.id;

          const body = await request.json();
          const { name, key, description } = createRuleSchema.parse(body);

          const newRule: DynamoRule = {
            rule_id: getRandomId(),
            tenant_id: tenantId,
            name,
            key,
            description,
            active: true,
            createdBy: userId,
            createdAt: new Date().toISOString(),
            triggeredCount: 0,
            lastTriggered: null,
          };

          const command = new PutItemCommand({
            TableName: env.AWS_DYNAMODB_TABLE,
            Item: marshall(newRule, { removeUndefinedValues: true }),
          });

          await dynamoClient.send(command);

          mixpanelServer.track('rule_created', userId, {
            rule_id: newRule.rule_id,
            rule_name: newRule.name,
            key: newRule.key,
          });

          logTenantAudit({
            tenantId,
            actorId: String(userId),
            actorName: session.user.name || session.user.email,
            actorRole: session.user.role as any,
            action: 'rule_created',
            targetType: 'rule',
            targetId: newRule.rule_id,
            details: { target_name: name, key, description },
          });

          return new Response(JSON.stringify({ rule: newRule }), { status: 201 });
        } catch (error) {
          console.error("Error creating rule:", error);

          if (error instanceof z.ZodError) {
            return new Response(
              JSON.stringify({ error: "Invalid request", details: error.format() }),
              { status: 400 }
            );
          }

          return new Response(JSON.stringify({ error: "Failed to create rule" }), { status: 500 });
        }
      },

      // PUT - Update an existing rule
      PUT: async ({ request }) => {
        try {
          const session = await getSession();
          if (!session?.user?.tenant?.id) {
            return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
          }
          if (session.user.role === 'agent') {
            return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 });
          }

          const tenantId = session.user.tenant.id;
          const userId = session.user.id;
          const url = new URL(request.url);
          const ruleId = url.searchParams.get('id');

          if (!ruleId) {
            return new Response(JSON.stringify({ error: "Rule ID required" }), { status: 400 });
          }

          // Verify rule exists
          const getCommand = new GetItemCommand({
            TableName: env.AWS_DYNAMODB_TABLE,
            Key: marshall({ tenant_id: tenantId, rule_id: ruleId }),
          });

          const getResponse = await dynamoClient.send(getCommand);
          if (!getResponse.Item) {
            return new Response(JSON.stringify({ error: "Rule not found" }), { status: 404 });
          }

          const body = await request.json();
          const updates = updateRuleSchema.parse(body);

          // Build UpdateExpression
          const updateExpressions: string[] = [];
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const expressionAttributeValues: any = {};

          Object.entries(updates).forEach(([key, value], index) => {
            const placeholder = `:val${index}`;
            updateExpressions.push(`${key} = ${placeholder}`);
            // Marshall the value into DynamoDB format
            expressionAttributeValues[placeholder] = marshall({ [key]: value })[key];
          });

          if (updateExpressions.length === 0) {
            return new Response(JSON.stringify({ error: "No fields to update" }), { status: 400 });
          }

          const updateCommand = new UpdateItemCommand({
            TableName: env.AWS_DYNAMODB_TABLE,
            Key: marshall({ tenant_id: tenantId, rule_id: ruleId }),
            UpdateExpression: `SET ${updateExpressions.join(', ')}`,
            ExpressionAttributeValues: expressionAttributeValues,
            ReturnValues: 'ALL_NEW',
          });

          const updateResponse = await dynamoClient.send(updateCommand);
          const updatedRule = unmarshall(updateResponse.Attributes!) as DynamoRule;

          if (updates.active !== undefined) {
            mixpanelServer.track('rule_toggled', userId, {
              rule_id: ruleId,
              rule_name: updatedRule.name,
              status: updatedRule.active,
            });
          }

          logTenantAudit({
            tenantId,
            actorId: String(userId),
            actorName: session.user.name || session.user.email,
            actorRole: session.user.role as any,
            action: updates.active !== undefined ? 'rule_toggled' : 'rule_updated',
            targetType: 'rule',
            targetId: ruleId,
            details: { target_name: updatedRule.name, after: updates },
          });

          return new Response(JSON.stringify({ rule: updatedRule }), { status: 200 });
        } catch (error) {
          console.error("Error updating rule:", error);

          if (error instanceof z.ZodError) {
            return new Response(
              JSON.stringify({ error: "Invalid request", details: error.format() }),
              { status: 400 }
            );
          }

          return new Response(JSON.stringify({ error: "Failed to update rule" }), { status: 500 });
        }
      },

      // DELETE - Delete a rule
      DELETE: async ({ request, context }) => {
        try {


          const url = new URL(request.url);
          const tenantId = url.searchParams.get("tenantId") || context.user.tenant.id;
          const { searchParams } = new URL(request.url);
          const id = searchParams.get('id');

          if (!id) {
            return new Response(JSON.stringify({ error: "Rule ID required" }), { status: 400 });
          }

          // Verify rule exists before deleting
          const getCommand = new GetItemCommand({
            TableName: env.AWS_DYNAMODB_TABLE,
            Key: marshall({ tenant_id: tenantId, rule_id: id }),
          });

          const getResponse = await dynamoClient.send(getCommand);
          if (!getResponse.Item) {
            return new Response(JSON.stringify({ error: "Rule not found" }), { status: 404 });
          }

          const deleteCommand = new DeleteItemCommand({
            TableName: env.AWS_DYNAMODB_TABLE,
            Key: marshall({ tenant_id: tenantId, rule_id: id }),
          });

          await dynamoClient.send(deleteCommand);

          const session = await getSession();
          if (session?.user) {
            const existingRule = unmarshall(getResponse.Item) as DynamoRule;
            logTenantAudit({
              tenantId: Number(tenantId),
              actorId: String(session.user.id),
              actorName: session.user.name || session.user.email,
              actorRole: session.user.role as any,
              action: 'rule_deleted',
              targetType: 'rule',
              targetId: id,
              details: { target_name: existingRule.name, key: existingRule.key },
            });
          }

          return new Response(JSON.stringify({ success: true }), { status: 200 });
        } catch (error) {
          console.error("Error deleting rule:", error);
          return new Response(JSON.stringify({ error: "Failed to delete rule" }), { status: 500 });
        }
      }
    }
  }
});