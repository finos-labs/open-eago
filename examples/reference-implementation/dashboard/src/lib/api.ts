import type { AgentInfo, ExecutionDoc, Kpis } from "./types";

const BASE = "/api/v1";

function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

async function json<T>(resp: Response): Promise<T> {
  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`${resp.status} ${resp.statusText}: ${body}`);
  }
  return resp.json() as Promise<T>;
}

export async function authenticate(token: string): Promise<{ role: "viewer" | "operator" }> {
  return json(await fetch(`${BASE}/auth/me`, { headers: authHeaders(token) }));
}

export async function submitScenario(scenario: string, token: string): Promise<{ execution_id: string }> {
  const resp = await fetch(`${BASE}/executions`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ scenario }),
  });
  return json(resp);
}

export async function listExecutions(token: string, limit = 50): Promise<{ executions: ExecutionDoc[] }> {
  return json(await fetch(`${BASE}/executions?limit=${limit}`, { headers: authHeaders(token) }));
}

export async function getExecution(executionId: string, token: string): Promise<ExecutionDoc> {
  return json(await fetch(`${BASE}/executions/${executionId}`, { headers: authHeaders(token) }));
}

export async function listPendingHitl(token: string): Promise<{ executions: ExecutionDoc[] }> {
  return json(await fetch(`${BASE}/executions/pending-hitl`, { headers: authHeaders(token) }));
}

export async function submitHitlDecision(
  executionId: string,
  decision: "approved" | "rejected" | "modified",
  reviewerId: string,
  token: string,
): Promise<unknown> {
  const resp = await fetch(`${BASE}/executions/${executionId}/hitl-decision`, {
    method: "POST",
    headers: { ...authHeaders(token), "Content-Type": "application/json" },
    body: JSON.stringify({ decision, reviewer_id: reviewerId }),
  });
  return json(resp);
}

export async function listAgents(token: string): Promise<{ agents: AgentInfo[] }> {
  return json(await fetch(`${BASE}/agents`, { headers: authHeaders(token) }));
}

export async function getKpis(token: string): Promise<Kpis> {
  return json(await fetch(`${BASE}/kpis`, { headers: authHeaders(token) }));
}
