import { useEffect, useRef, useState } from "react";
import { useToast } from "./Toast";
import { MotionStudio, type useMotionSettings } from "./MotionStudio";
import type {
  DiagnosticsReport,
  GenerationDiagnostic,
  RunningModel,
} from "../../src/diagnostics/types";

const seconds = (ms: number | null) =>
  ms === null
    ? "—"
    : (ms / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " s";
const count = (n: number | null) =>
  n === null ? "—" : n.toLocaleString("fr-FR");
const gb = (bytes: number | null) =>
  bytes === null
    ? "—"
    : (bytes / 2 ** 30).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) +
      " Gio";
const kinds = {
  chat: "Dialogue",
  phone: "SMS",
  opening: "Ouverture",
  initiative: "Initiative",
  memory: "Souvenirs",
  summary: "Synthèse",
};
const statuses = {
  completed: "Terminée",
  incomplete: "Incomplète",
  failed: "Échouée",
};
const historyPageSize = 10;

function allocation(model: RunningModel | null) {
  const gpu = model?.gpuPercent;
  if (gpu === undefined || gpu === null) return "Non mesurée";
  if (gpu === 0) return "100 % CPU";
  if (gpu === 100) return "100 % GPU (estimé)";
  return `${100 - gpu} % CPU / ${gpu} % GPU (estimé)`;
}

async function fetchReport(signal?: AbortSignal): Promise<DiagnosticsReport> {
  const response = await fetch("/api/diagnostics", {
    cache: "no-store",
    signal,
  });
  if (!response.ok) throw new Error("Impossible de charger les diagnostics.");
  return response.json();
}

function Latest({ item }: { item: GenerationDiagnostic }) {
  const phases = [
    { label: "chargement du modèle", ms: item.loadMs },
    { label: "lecture du contexte", ms: item.promptMs },
    { label: "génération du texte", ms: item.generationMs },
    { label: "préparation du contexte", ms: item.preparationMs ?? null },
  ].filter((phase) => phase.ms !== null);
  const dominant = phases.reduce<(typeof phases)[number] | null>(
    (best, phase) => (!best || (phase.ms ?? 0) > (best.ms ?? 0) ? phase : best),
    null,
  );
  const parts = [
    ["Premier texte", seconds(item.firstTextMs)],
    ["Lecture du contexte", seconds(item.promptMs)],
    ["Génération du texte", seconds(item.generationMs)],
    ["Chargement du modèle", seconds(item.loadMs)],
    ["Durée totale", seconds(item.wallTimeMs)],
    ["Préparation du contexte", seconds(item.preparationMs ?? null)],
    ["Recherche mémoire", seconds(item.retrieval?.totalMs ?? null)],
    ["Recherche sémantique", seconds(item.retrieval?.semanticMs ?? null)],
    [
      "Vitesse de génération",
      item.tokensPerSecond === null
        ? "—"
        : count(item.tokensPerSecond) + " tok/s",
    ],
    ["Tokens de contexte", count(item.promptTokens)],
    ["Tokens réutilisés (cache)", count(item.cachedPromptTokens ?? null)],
    ["Tokens générés", count(item.generatedTokens)],
  ];
  return (
    <section className="diagnostic-card">
      <h2>Dernière opération</h2>
      <p>
        {kinds[item.kind]} · {item.model} · {statuses[item.status]} ·{" "}
        {new Date(item.at).toLocaleString("fr-FR")}
      </p>
      {item.wallTimeMs >= 10_000 && dominant && (dominant.ms ?? 0) >= 1000 && (
        <p className="notice" role="status">
          Phase mesurée la plus longue : <strong>{dominant.label}</strong> (
          {seconds(dominant.ms)}).
          {dominant.label === "chargement du modèle" &&
            " Réessaie avec le même modèle déjà chargé."}
          {dominant.label === "lecture du contexte" &&
            " Compare le nombre de tokens évalués avec les autres modèles."}
          {dominant.label === "génération du texte" &&
            " Compare les tokens par seconde et la répartition CPU/GPU."}
        </p>
      )}
      <div className="diagnostic-metrics">
        {parts.map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <p className="muted">
        {item.retrieval && (
          <>
            Recherche : {item.retrieval.mode} · {item.retrieval.selected}{" "}
            souvenir(s) sélectionné(s).{" "}
          </>
        )}
        {item.contextBudget && (
          <>
            Budget estimé : {count(item.contextBudget.estimatedPromptTokens)}{" "}
            tokens · {item.contextBudget.omittedExamples} exemple(s) et{" "}
            {item.contextBudget.omittedMemories} souvenir(s) optionnels écartés.{" "}
            {item.contextBudget.permanentPromptTokens != null &&
              item.contextBudget.evolvingPromptTokens != null && (
                <>
                  Prompt système estimé :{" "}
                  {count(item.contextBudget.permanentPromptTokens)} tokens
                  stables · {count(item.contextBudget.evolvingPromptTokens)}{" "}
                  tokens évolutifs (hors messages).{" "}
                </>
              )}
            {item.contextBudget.contextLength && (
              <>
                Fenêtre minimale demandée :{" "}
                {count(item.contextBudget.contextLength)} tokens.{" "}
              </>
            )}
            {!!item.contextBudget.omittedRecentMessages && (
              <>
                {item.contextBudget.omittedRecentMessages} ancien(s) message(s)
                non transmis (conservés en base).{" "}
              </>
            )}
            {(item.contextBudget.compactProfile ||
              item.contextBudget.compactContinuity) && (
              <>
                Mode contexte allégé : extraits des fiches et/ou du suivi trop
                longs, originaux conservés.{" "}
              </>
            )}
          </>
        )}
        Répartition du modèle après l’opération :{" "}
        {allocation(item.runningModel)}. Un « — » signifie que le moteur n’a pas
        fourni la mesure.
      </p>
    </section>
  );
}

export function Diagnostics({
  onBack,
  motionSettings,
}: {
  onBack: () => void;
  motionSettings: ReturnType<typeof useMotionSettings>;
}) {
  const [report, setReport] = useState<DiagnosticsReport | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState("");
  const notify = useToast();
  const [refresh, setRefresh] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);
  const historyCount = report?.history.length ?? 0;
  const pageCount = Math.max(1, Math.ceil(historyCount / historyPageSize));
  const currentPage = Math.min(historyPage, pageCount);
  const pageStart = (currentPage - 1) * historyPageSize;

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    let pending = false;
    async function load() {
      if (pending) return;
      pending = true;
      try {
        const next = await fetchReport(controller.signal);
        if (!controller.signal.aborted) {
          setReport(next);
          setHistoryPage((page) =>
            Math.min(
              page,
              Math.max(1, Math.ceil(next.history.length / historyPageSize)),
            ),
          );
          setError("");
        }
      } catch {
        if (!controller.signal.aborted)
          setError(
            "Diagnostics indisponibles. Vérifie que l’API est démarrée.",
          );
      } finally {
        pending = false;
      }
    }
    void load();
    const timer = setInterval(() => {
      void load();
    }, 5000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [refresh]);

  async function exportReport() {
    setExporting(true);
    setExportNotice("");
    try {
      const current = await fetchReport(controllerRef.current?.signal);
      setReport(current);
      const { mode, effective, reduced, overrideReduced } = motionSettings;
      const blob = new Blob(
        [
          JSON.stringify(
            {
              ...current,
              motion: {
                mode,
                effective,
                systemReducedMotion: reduced,
                overrideReduced,
              },
            },
            null,
            2,
          ),
        ],
        {
          type: "application/json",
        },
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `simchat-diagnostics-${current.collectedAt.replace(/[:.]/g, "-")}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify(
        "Rapport téléchargé. Tu peux le joindre à notre échange avec Codex.",
      );
    } catch {
      setExportNotice(
        "Échec de l’export. Réessaie lorsque l’API est disponible.",
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="diagnostics">
      <div className="diagnostic-toolbar">
        <button className="secondary" onClick={onBack}>
          ← Revenir
        </button>
        <button
          className="secondary"
          onClick={() => setRefresh((n) => n + 1)}
          disabled={exporting}
        >
          Actualiser
        </button>
        <button onClick={() => void exportReport()} disabled={exporting}>
          {exporting ? "Export…" : "Exporter le rapport JSON"}
        </button>
      </div>
      <MotionStudio
        mode={motionSettings.mode}
        effective={motionSettings.effective}
        reduced={motionSettings.reduced}
        overrideReduced={motionSettings.overrideReduced}
        onChange={motionSettings.setMode}
        onOverrideChange={motionSettings.setOverrideReduced}
      />
      <p className="muted">
        Historique local des 200 dernières générations. Aucun message, souvenir,
        nom de personnage ni fiche n’est inclus dans le rapport. Rien n’est
        envoyé automatiquement.
      </p>
      {exportNotice && (
        <p className="error" role="alert">
          {exportNotice}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!report && !error && <p>Chargement des diagnostics…</p>}
      {report && (
        <>
          <section className="diagnostic-card">
            <h2>Ton ordinateur et les moteurs IA</h2>
            <p>
              {report.ollama.connected
                ? "Ollama connecté"
                : "État des modèles chargés indisponible"}
              {report.ollama.version ? ` · v${report.ollama.version}` : ""}
            </p>
            {report.local?.enabled && (
              <p>
                API locale (LM Studio / llama.cpp) :{" "}
                {report.local.connected
                  ? `connectée · ${report.local.models.length} modèle(s)`
                  : "non connectée"}
                . Les détails CPU/GPU de ce moteur ne sont pas disponibles ici.
              </p>
            )}
            <p>
              {report.system.cpu ?? "Processeur inconnu"} ·{" "}
              {report.system.logicalCores} cœurs logiques ·{" "}
              {gb(report.system.ramBytes)} de RAM (
              {gb(report.system.availableRamBytes)} libres)
            </p>
            <p>
              Modèle par défaut : {report.settings.model} · contexte configuré :{" "}
              {count(report.settings.contextLength)} tokens
              {report.settings.maxContextLength && (
                <>
                  {" "}
                  (jusqu’à {count(report.settings.maxContextLength)} si
                  nécessaire)
                </>
              )}{" "}
              · réponse de chat : {count(report.settings.maxResponseTokens)}{" "}
              tokens max.
            </p>
            {report.settings.singleModel !== undefined && (
              <p className="muted">
                Gestion de la RAM (Ollama) :{" "}
                {report.settings.singleModel
                  ? "un seul modèle à la fois"
                  : "plusieurs modèles autorisés"}
                .
              </p>
            )}
            {report.ollama.runningModels.length ? (
              report.ollama.runningModels.map((model) => (
                <div className="diagnostic-model" key={model.name}>
                  <strong>{model.name}</strong>
                  <span>
                    {allocation(model)} · taille : {gb(model.sizeBytes)} · VRAM
                    : {gb(model.vramBytes)} · contexte chargé :{" "}
                    {count(model.contextLength)}
                  </span>
                </div>
              ))
            ) : (
              <p className="muted">
                {report.ollama.connected
                  ? "Aucun modèle chargé actuellement."
                  : "Répartition CPU/GPU inconnue."}
              </p>
            )}
            <small>
              La répartition CPU/GPU est estimée à partir de la mémoire allouée
              au modèle, pas de l’utilisation instantanée du processeur.
            </small>
          </section>
          {!report.historyAvailable && (
            <p className="error">Historique local indisponible.</p>
          )}
          {report.history[0] ? (
            <Latest item={report.history[0]} />
          ) : (
            <section className="diagnostic-card">
              <h2>Pas encore de mesure</h2>
              <p>
                Envoie un message, lance une ouverture ou propose des souvenirs.
                Les mesures apparaîtront ici à la fin de l’opération.
              </p>
            </section>
          )}
          {report.history.length > 0 && (
            <section className="diagnostic-card">
              <h2>Historique ({historyCount})</h2>
              <div className="diagnostic-table-wrap">
                <table className="diagnostic-table">
                  <thead>
                    <tr>
                      {[
                        "Date",
                        "Opération",
                        "Modèle",
                        "État",
                        "Premier texte",
                        "Total",
                        "Contexte",
                        "Génération",
                        "Tokens contexte",
                        "tok/s",
                      ].map((label) => (
                        <th key={label}>{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {report.history
                      .slice(pageStart, pageStart + historyPageSize)
                      .map((item, index) => (
                        <tr key={`${item.at}-${index}`}>
                          <td>{new Date(item.at).toLocaleString("fr-FR")}</td>
                          <td>{kinds[item.kind]}</td>
                          <td>{item.model}</td>
                          <td>{statuses[item.status]}</td>
                          <td>{seconds(item.firstTextMs)}</td>
                          <td>{seconds(item.wallTimeMs)}</td>
                          <td>{seconds(item.promptMs)}</td>
                          <td>{seconds(item.generationMs)}</td>
                          <td>{count(item.promptTokens)}</td>
                          <td>{count(item.tokensPerSecond)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
              <nav
                className="diagnostic-pagination"
                aria-label="Pagination de l’historique"
              >
                <span className="muted" aria-live="polite">
                  {pageStart + 1}–
                  {Math.min(pageStart + historyPageSize, historyCount)} sur{" "}
                  {historyCount}
                </span>
                <div>
                  <button
                    className="secondary"
                    disabled={currentPage === 1}
                    onClick={() => setHistoryPage(currentPage - 1)}
                  >
                    ← Précédent
                  </button>
                  <span className="muted">
                    Page {currentPage} / {pageCount}
                  </span>
                  <button
                    className="secondary"
                    disabled={currentPage === pageCount}
                    onClick={() => setHistoryPage(currentPage + 1)}
                  >
                    Suivant →
                  </button>
                </div>
              </nav>
            </section>
          )}
          <p className="muted">
            Actualisation automatique toutes les 5 secondes · dernière lecture :{" "}
            {new Date(report.collectedAt).toLocaleTimeString("fr-FR")}.
          </p>
        </>
      )}
    </section>
  );
}
