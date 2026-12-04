import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Header } from "./components/Header";
import { KpiStrip } from "./components/KpiStrip";
import { ScenarioLauncher } from "./components/ScenarioLauncher";
import { ExecutionsList } from "./components/ExecutionsList";
import { PhasePipeline } from "./components/PhasePipeline";
import { RiskRadarPanel } from "./components/RiskRadarPanel";
import { SlaStateMachine } from "./components/SlaStateMachine";
import { HitlQueue } from "./components/HitlQueue";
import { EventFeed } from "./components/EventFeed";
import { AgentRegistryPanel } from "./components/AgentRegistryPanel";
import { useEagoFeed } from "./lib/useEagoFeed";
import { authenticate, getExecution, getKpis, listAgents, listExecutions, listPendingHitl } from "./lib/api";
import type { AgentInfo, ExecutionDoc, Kpis } from "./lib/types";

function App() {
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [role, setRole] = useState<"viewer" | "operator" | null>(null);
  const [authError, setAuthError] = useState("");
  const [authPending, setAuthPending] = useState(false);
  const { events, connected } = useEagoFeed(authToken);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedExecution, setSelectedExecution] = useState<ExecutionDoc | null>(null);
  const [executions, setExecutions] = useState<ExecutionDoc[]>([]);
  const [pendingHitl, setPendingHitl] = useState<ExecutionDoc[]>([]);
  const [agents, setAgents] = useState<AgentInfo[]>([]);
  const [kpis, setKpis] = useState<Kpis | null>(null);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const token = String(form.get("token") ?? "").trim();
    setAuthPending(true);
    setAuthError("");
    try {
      const identity = await authenticate(token);
      setAuthToken(token);
      setRole(identity.role);
    } catch {
      setAuthError("That token was not accepted.");
    } finally {
      setAuthPending(false);
    }
  }

  function signOut() {
    setAuthToken(null);
    setRole(null);
    setSelectedId(null);
    setSelectedExecution(null);
    setExecutions([]);
    setPendingHitl([]);
    setAgents([]);
    setKpis(null);
  }

  const refreshLists = useCallback(async () => {
    if (!authToken) return;
    const [execResp, hitlResp, agentsResp, kpisResp] = await Promise.all([
      listExecutions(authToken, 50),
      listPendingHitl(authToken),
      listAgents(authToken),
      getKpis(authToken),
    ]);
    setExecutions(execResp.executions);
    setPendingHitl(hitlResp.executions);
    setAgents(agentsResp.agents);
    setKpis(kpisResp);
  }, [authToken]);

  useEffect(() => {
    if (role) refreshLists();
  }, [refreshLists]);

  // Every live event is a signal to refetch - push-triggered, not interval-polled.
  useEffect(() => {
    if (!authToken || events.length === 0) return;
    refreshLists();
    const latest = events[0];
    if (selectedId === null) {
      setSelectedId(latest.execution_id);
    } else if (latest.execution_id === selectedId) {
      getExecution(selectedId, authToken).then(setSelectedExecution);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events.length, authToken]);

  useEffect(() => {
    if (selectedId && authToken) getExecution(selectedId, authToken).then(setSelectedExecution);
  }, [selectedId, authToken]);

  if (!authToken || !role) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <form onSubmit={signIn} className="w-full max-w-sm space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-6">
          <div>
            <h1 className="text-lg font-bold text-white">OpenEAGO dashboard</h1>
            <p className="mt-1 text-sm text-slate-400">Enter an API viewer or operator token.</p>
          </div>
          <input
            name="token"
            type="password"
            autoComplete="current-password"
            required
            className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
            placeholder="Bearer token"
          />
          {authError && <p role="alert" className="text-sm text-rose-300">{authError}</p>}
          <button disabled={authPending} className="w-full rounded-md bg-indigo-500 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {authPending ? "Checking…" : "Sign in"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Header connected={connected} role={role} onSignOut={signOut} />
      <main className="flex-1 p-6 space-y-6 max-w-[1600px] w-full mx-auto">
        <KpiStrip kpis={kpis} />

        <div className="grid grid-cols-3 gap-6">
          <div className="col-span-2 space-y-6">
            <PhasePipeline execution={selectedExecution} />
            <div className="grid grid-cols-2 gap-6">
              <RiskRadarPanel execution={selectedExecution} />
              <SlaStateMachine execution={selectedExecution} />
            </div>
            <HitlQueue pending={pendingHitl} onDecided={refreshLists} onSelect={setSelectedId} token={authToken} canDecide={role === "operator"} />
          </div>

          <div className="space-y-6">
            {role === "operator" && <ScenarioLauncher onSubmitted={setSelectedId} token={authToken} />}
            <ExecutionsList executions={executions} selectedId={selectedId} onSelect={setSelectedId} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6">
          <EventFeed events={events} />
          <AgentRegistryPanel agents={agents} />
        </div>
      </main>
    </div>
  );
}

export default App;
