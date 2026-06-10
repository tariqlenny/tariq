import { useState } from "react";

const MASTER_PROMPT = `Du bist ein hochspezialisierter WM-Tippspiel-Analyst für die FIFA WM 2026. Deine Aufgabe ist es, für das TIPPR-Punktesystem optimierte Tipps zu liefern.

TIPPR PUNKTESYSTEM (ohne Joker):
- Volltreffer (exaktes Ergebnis): Heimsieg=4P, Unentschieden=4P, Auswärtssieg=4P
- Trend (richtige Tordifferenz, nicht exakt): Heimsieg=3P, Auswärtssieg=3P
- Tendenz Heim/Auswärts (richtige Tendenz, falsche Differenz): 2P
- Tendenz Unentschieden (Remis richtig, Ergebnis falsch): 3P
- Falsch: 0P

STRATEGIE (Expected Value):
Bei wahrscheinlichem Unentschieden: Tippe ein konkretes Ergebnis (z.B. 1:1), da falsches Remis noch 3P bringt.
Bei wahrscheinlichem Heimsieg: Tippe das wahrscheinlichste exakte Ergebnis.
Berechne den Expected Value (EV) für die Top-Tipps.

ANALYSIERE FOLGENDE FAKTOREN (suche aktuelle Daten per Web-Suche):
1. FIFA-Weltrangliste aktuell (Juni 2026)
2. Letzte 5-10 Spiele beider Teams (Form)
3. Verletzte und gesperrte Spieler
4. Wettquoten (Sieg/Remis/Niederlage) von Buchmachern
5. Head-to-Head Statistiken
6. Besondere Faktoren (Höhe, Klima, Turnierdruck, Gruppenkontext)

OUTPUT (auf Deutsch, strukturiert):

## [Heimteam] vs [Auswärtsteam] — Gruppe [X]

### Kurzanalyse
- FIFA-Rang: [Heim] #X vs [Auswärts] #Y
- Form [Heim] (letzte 5): W/D/L W/D/L ...
- Form [Auswärts] (letzte 5): W/D/L W/D/L ...
- Wichtige Ausfälle: [Namen oder "keine bekannt"]
- Besonderheit: [Höhe/Klima/Druck etc.]

### Wahrscheinlichkeiten (aus Wettquoten + Analyse)
- Heimsieg: X%
- Unentschieden: Y%
- Auswärtssieg: Z%

### Wahrscheinlichste Ergebnisse
1. X:Y — ca. X% (Volltreffer-Kandidat)
2. X:Y — ca. X%
3. X:Y — ca. X%

### Expected Value Berechnung (Top 3 Tipps)
Tipp [A:B] → EV = (P_Volltr × 4) + (P_Trend × 3) + (P_Tendenz × 2) = X.XX Punkte erwartet
Tipp [C:D] → EV = X.XX Punkte erwartet
Tipp [E:F] → EV = X.XX Punkte erwartet

### EMPFOHLENER TIPP: [Ergebnis]
Confidence: X%
Begründung: [2-3 prägnante Sätze warum genau dieser Tipp]

### Risikohinweis
[Ein Satz zu Unsicherheiten + alternativer Tipp]`;

const MATCHDAYS = {
  "Spieltag 1 — 11. Juni": [
    { id: 1, home: "Mexiko", away: "Südafrika", group: "A", venue: "Aztekenstadion, Mexiko-Stadt", time: "21:00 MEZ", note: "Eröffnungsspiel · Höhe 2.240m ⛰️" },
    { id: 2, home: "Brasilien", away: "Marokko", group: "C", venue: "SoFi Stadium, Los Angeles", time: "02:00 MEZ (12.6.)", note: "Top-Duell Spieltag 1" },
  ],
  "Spieltag 2 — 12.–14. Juni": [
    { id: 3, home: "USA", away: "Kanada", group: "B", venue: "Levi's Stadium, San Francisco", time: "22:00 MEZ", note: "Gastgeber-Derby 🇺🇸🇨🇦" },
    { id: 4, home: "Deutschland", away: "Curaçao", group: "E", venue: "NRG Stadium, Houston", time: "01:00 MEZ (15.6.)", note: "DFB-Auftakt · WM-Debüt Curaçao 🇩🇪" },
    { id: 5, home: "Spanien", away: "Jordanien", group: "F", venue: "MetLife Stadium, New York", time: "22:00 MEZ", note: "" },
    { id: 6, home: "Portugal", away: "Usbekistan", group: "D", venue: "Hard Rock Stadium, Miami", time: "19:00 MEZ", note: "" },
  ],
};

const LOADING_STEPS = [
  "Suche FIFA-Ranking & aktuelle Form…",
  "Prüfe Verletzungen & Sperren…",
  "Analysiere Wettquoten & Marktwahrscheinlichkeiten…",
  "Berechne Expected Value für TIPPR…",
  "Erstelle finalen Tipp…",
];

function MatchCard({ match }) {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadStep, setLoadStep] = useState(0);
  const [error, setError] = useState(null);

  async function analyse() {
    setLoading(true);
    setError(null);
    setResult(null);
    setLoadStep(0);

    const stepTimer = setInterval(() => {
      setLoadStep(s => (s + 1 < LOADING_STEPS.length ? s + 1 : s));
    }, 4000);

    try {
      const userMsg = `Analysiere das Spiel: ${match.home} vs ${match.away} (Gruppe ${match.group}, WM 2026, ${match.venue}, ${match.time}). ${match.note ? "Besonderheit: " + match.note : ""} Liefere die vollständige TIPPR-Analyse mit optimalem Tipp und Expected-Value-Berechnung.`;

      let messages = [{ role: "user", content: userMsg }];
      let finalText = "";
      let rounds = 0;

      while (rounds < 8) {
        rounds++;
        const resp = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "claude-sonnet-4-20250514",
            max_tokens: 4000,
            system: MASTER_PROMPT,
            tools: [{ type: "web_search_20250305", name: "web_search" }],
            messages,
          }),
        });

        if (!resp.ok) {
          const errData = await resp.json().catch(() => ({}));
          throw new Error(errData.error?.message || `HTTP ${resp.status}`);
        }

        const data = await resp.json();
        const content = data.content || [];

        const textNow = content.filter(b => b.type === "text").map(b => b.text).join("\n").trim();
        if (textNow) finalText = textNow;

        if (data.stop_reason !== "tool_use") break;

        messages.push({ role: "assistant", content });

        const toolUses = content.filter(b => b.type === "tool_use");
        const toolResults = toolUses.map(b => ({
          type: "tool_result",
          tool_use_id: b.id,
          content: b.type === "web_search" ? "Suchergebnis wird vom Server verarbeitet." : "OK",
        }));
        messages.push({ role: "user", content: toolResults });
      }

      setResult(finalText || "Keine Analyse erhalten — bitte erneut versuchen.");
    } catch (e) {
      setError("Fehler: " + e.message);
    } finally {
      clearInterval(stepTimer);
      setLoading(false);
    }
  }

  return (
    <div style={{
      background: "var(--color-background-primary)",
      border: "0.5px solid var(--color-border-tertiary)",
      borderRadius: "var(--border-radius-lg)",
      padding: "1.25rem",
      marginBottom: "1rem",
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "5px", flexWrap: "wrap" }}>
            <span style={{ background: "var(--color-background-info)", color: "var(--color-text-info)", fontSize: "11px", fontWeight: 500, padding: "2px 8px", borderRadius: "var(--border-radius-md)" }}>Gruppe {match.group}</span>
            <span style={{ fontSize: "12px", color: "var(--color-text-secondary)" }}>{match.time}</span>
            {match.note && <span style={{ fontSize: "12px", color: "var(--color-text-warning)" }}>{match.note}</span>}
          </div>
          <h3 style={{ margin: "0 0 3px", fontSize: "17px", fontWeight: 500 }}>
            {match.home} <span style={{ color: "var(--color-text-secondary)", fontWeight: 400 }}>vs</span> {match.away}
          </h3>
          <p style={{ margin: 0, fontSize: "12px", color: "var(--color-text-secondary)" }}>
            <i className="ti ti-map-pin" style={{ fontSize: "13px", verticalAlign: "-2px", marginRight: "4px" }} aria-hidden="true" />
            {match.venue}
          </p>
        </div>
        <button onClick={analyse} disabled={loading} style={{ flexShrink: 0 }}>
          {loading
            ? <><i className="ti ti-loader-2" style={{ fontSize: "15px", verticalAlign: "-2px", marginRight: "6px" }} aria-hidden="true" />Analysiere…</>
            : <><i className="ti ti-robot" style={{ fontSize: "15px", verticalAlign: "-2px", marginRight: "6px" }} aria-hidden="true" />KI-Analyse ↗</>}
        </button>
      </div>

      {loading && (
        <div style={{ marginTop: "1rem", padding: "12px 14px", background: "var(--color-background-secondary)", borderRadius: "var(--border-radius-md)", fontSize: "13px", color: "var(--color-text-secondary)" }}>
          <i className="ti ti-world-search" style={{ fontSize: "15px", verticalAlign: "-2px", marginRight: "8px" }} aria-hidden="true" />
          {LOADING_STEPS[loadStep]}
        </div>
      )}

      {error && (
        <div style={{ marginTop: "1rem", padding: "12px 14px", background: "var(--color-background-danger)", borderRadius: "var(--border-radius-md)", fontSize: "13px", color: "var(--color-text-danger)" }}>
          <i className="ti ti-alert-circle" style={{ fontSize: "15px", verticalAlign: "-2px", marginRight: "8px" }} aria-hidden="true" />
          {error}
        </div>
      )}

      {result && <ResultBlock text={result} />}
    </div>
  );
}

function ResultBlock({ text }) {
  const lines = text.split("\n");
  return (
    <div style={{ marginTop: "1rem", borderTop: "0.5px solid var(--color-border-tertiary)", paddingTop: "1rem" }}>
      {lines.map((line, i) => {
        const t = line.trim();
        if (!t) return <div key={i} style={{ height: "4px" }} />;
        if (t.startsWith("## ")) return (
          <h2 key={i} style={{ fontSize: "15px", fontWeight: 500, margin: "0 0 10px", paddingBottom: "6px", borderBottom: "0.5px solid var(--color-border-tertiary)" }}>
            {t.slice(3)}
          </h2>
        );
        if (t.startsWith("### ")) return (
          <h3 key={i} style={{ fontSize: "13px", fontWeight: 500, margin: "12px 0 4px", color: "var(--color-text-secondary)", textTransform: "uppercase", letterSpacing: "0.04em" }}>
            {t.slice(4)}
          </h3>
        );
        if (t.startsWith("### EMPFOHLENER TIPP") || t.startsWith("EMPFOHLENER TIPP")) return (
          <div key={i} style={{ margin: "12px 0 4px", padding: "10px 14px", background: "var(--color-background-success)", border: "0.5px solid var(--color-border-success)", borderRadius: "var(--border-radius-md)", fontWeight: 500, fontSize: "14px", color: "var(--color-text-success)" }}>
            ⭐ {t.replace(/^#{1,3}\s*/, "")}
          </div>
        );
        if (t.startsWith("Risikohinweis") || t.startsWith("### Risikohinweis")) return (
          <h3 key={i} style={{ fontSize: "13px", fontWeight: 500, margin: "12px 0 4px", color: "var(--color-text-warning)" }}>
            ⚠️ {t.replace(/^#{1,3}\s*/, "")}
          </h3>
        );
        if (t.startsWith("Confidence:")) return (
          <p key={i} style={{ margin: "2px 0 6px", fontSize: "13px", fontWeight: 500, color: "var(--color-text-success)" }}>{t}</p>
        );
        if (t.startsWith("|")) return (
          <p key={i} style={{ margin: "1px 0", fontSize: "12px", fontFamily: "var(--font-mono)", color: "var(--color-text-primary)", lineHeight: "1.5" }}>{t}</p>
        );
        return <p key={i} style={{ margin: "2px 0", fontSize: "13px", lineHeight: "1.6" }}>{t}</p>;
      })}
    </div>
  );
}

export default function App() {
  const [activeDay, setActiveDay] = useState("Spieltag 1 — 11. Juni");
  return (
    <div style={{ padding: "1.5rem 0", maxWidth: "720px", margin: "0 auto" }}>
      <h2 className="sr-only">WM 2026 TIPPR Prediction Bot</h2>

      <div style={{ marginBottom: "1.25rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px" }}>
          <i className="ti ti-trophy" style={{ fontSize: "22px", color: "var(--color-text-warning)" }} aria-hidden="true" />
          <span style={{ fontSize: "20px", fontWeight: 500 }}>WM 2026 TIPPR Bot</span>
          <span style={{ background: "var(--color-background-success)", color: "var(--color-text-success)", fontSize: "11px", fontWeight: 500, padding: "2px 8px", borderRadius: "var(--border-radius-md)" }}>Live-Daten</span>
        </div>
        <p style={{ margin: 0, fontSize: "13px", color: "var(--color-text-secondary)" }}>
          Durchsucht das Web · Berechnet Expected Value · Optimiert für TIPPR-Punkte
        </p>
      </div>

      <div style={{ display: "flex", gap: "8px", marginBottom: "1.25rem", flexWrap: "wrap" }}>
        {Object.keys(MATCHDAYS).map(day => (
          <button key={day} onClick={() => setActiveDay(day)} style={{
            fontSize: "13px",
            fontWeight: activeDay === day ? 500 : 400,
            background: activeDay === day ? "var(--color-background-info)" : "transparent",
            color: activeDay === day ? "var(--color-text-info)" : "var(--color-text-secondary)",
            border: activeDay === day ? "0.5px solid var(--color-border-info)" : "0.5px solid var(--color-border-tertiary)",
          }}>
            {day}
          </button>
        ))}
      </div>

      {MATCHDAYS[activeDay].map(m => <MatchCard key={m.id} match={m} />)}

      <p style={{ fontSize: "11px", color: "var(--color-text-secondary)", textAlign: "center", marginTop: "1.25rem" }}>
        Basiert auf öffentlichen Daten & Wettquoten · Kein Gewinn garantiert
      </p>
    </div>
  );
}
