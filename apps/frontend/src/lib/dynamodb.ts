import { DynamoDBClient, GetItemCommand } from "@aws-sdk/client-dynamodb";
import { unmarshall } from "@aws-sdk/util-dynamodb";
import { env } from "./env";

const client = new DynamoDBClient({
  region: env.AWS_REGION,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY!,
  },
});

export interface CallAnalysis {
  red_flags: { any_red_flag_triggered: boolean; [key: string]: boolean };
  sentiment_analysis: {
    sentiment_summary: string;
    frustration_detected: boolean;
    overall_sentiment_trend: string;
    phases: {
      opening: { sentiment: string; sentiment_score: number };
      middle: { sentiment: string; sentiment_score: number };
      closing: { sentiment: string; sentiment_score: number };
    };
  };
  sop_compliance: { sop_overall_passed: boolean; [key: string]: boolean };
  quality_score_report: {
    quality_score: number;
    quality_grade: string;
    quality_score_breakdown: Record<string, number>;
  };
  customer_questions: {
    all_questions_answered: boolean;
    total_questions_asked: number;
    questions: Array<{
      question_number: number;
      summary: string;
      answered: boolean;
      accurate: boolean | string;
      asked_by: string;
      agent_response_summary: string | null;
      inaccuracy_summary?: string | null;
    }>;
  };
  issue_resolution?: {
    primary_issue: string;
    issue_resolved: boolean | string;
    resolution_summary: string;
    unresolved_items: string[];
  };
}

export async function getCallAnalysis(tenantId: number, callId: number): Promise<{ tenant_id: number; call_id: number; analysis: CallAnalysis } | null> {
  const command = new GetItemCommand({
    TableName: env.AWS_DYNAMODB_CALLS_TABLE,
    Key: {
      tenant_id: { N: String(tenantId) },
      call_id: { N: String(callId) }
    },
  });
  const response = await client.send(command);
  if (!response.Item) return null;
  return unmarshall(response.Item) as { tenant_id: number; call_id: number; analysis: CallAnalysis };
}
