"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Paper from "@mui/material/Paper";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { plainText, tidyAnswer } from "@/lib/client/answer-text";
import { canRetry, chatErrorMessage, CONNECTION_LOST_MESSAGE } from "@/lib/client/chat-errors";
import {
  applyEvent,
  botTurn,
  endTurn,
  failTurn,
  finishedMessage,
  JOB_QUESTIONS,
  planLabel,
  planRequest,
  stopTurn,
  type BotTurn,
  type Start,
  type Turn,
} from "@/lib/client/chat-state";
import { answerFit, answerLabel, FIT_QUESTIONS, startFit, type FitProgress } from "@/lib/client/fit-questions";
import { readEvents } from "@/lib/client/sse";
import type { ChatRequest } from "@/lib/service/chat-request";
import type { Option } from "@/lib/service/events";
import { BotAnswer } from "./BotAnswer";
import { FitQuestion } from "./FitQuestion";

// The chat (F1, F2, E1, D1). The opening screen shows the three journeys; after that, each turn
// is an <article> with a heading for screen readers. The chat is kept in this tab's memory
// only (D-5). The browser calls only our own /api/chat route: no keys, no database, no AI here.

const MESSAGE_MAX = 500; // the server's limits (lib/data/validate.ts)
const JOB_MAX = 200;

const JOURNEYS: { start: Start; label: string; hint: string }[] = [
  { start: "fit", label: "Find careers that fit me", hint: "Answer 5 quick questions and get a shortlist." },
  { start: "explore", label: "Explore a career", hint: "What the work involves, what it takes, pay and outlook." },
  { start: "experience", label: "Use my experience", hint: "Careers that reuse the skills from your last job." },
];

export function Chat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [fit, setFit] = useState<FitProgress | null>(null);
  const [jobFor, setJobFor] = useState<"explore" | "experience" | null>(null);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [live, setLive] = useState("");
  const [toast, setToast] = useState<{ message: string; undo?: { turns: Turn[]; fit: FitProgress | null; jobFor: "explore" | "experience" | null } } | null>(null);

  const nextId = useRef(1);
  const abort = useRef<AbortController | null>(null);
  const focusId = useRef<number | null>(null);
  const scrollId = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // After a tap removes the buttons, move focus to the new turn so keyboard and screen reader
  // users don't lose their place (WCAG 2.4.3). Focusing also scrolls it into view.
  useEffect(() => {
    if (focusId.current != null) {
      document.getElementById(`turn-${focusId.current}`)?.focus();
      focusId.current = null;
    } else if (scrollId.current != null) {
      // A typed message: focus stays in the message box, so bring the new turn into view instead.
      document.getElementById(`turn-${scrollId.current}`)?.scrollIntoView({ block: "start" });
      scrollId.current = null;
    }
  }, [turns]);

  // Stop any answer still streaming if the page goes away.
  useEffect(() => () => abort.current?.abort(), []);

  // A new chat makes "Undo" after Start over stale, so its message goes away (F4).
  const add = (...more: Turn[]) => {
    setToast((now) => (now?.undo ? null : now));
    setTurns((now) => [...now, ...more]);
  };
  const id = () => nextId.current++;

  async function send(request: ChatRequest, userText: string | null, focus: boolean) {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    const user = userText ? [{ id: id(), role: "user" as const, text: userText }] : [];
    let turn = botTurn(id(), request);
    const commit = (next: BotTurn) => {
      turn = next;
      setTurns((now) => now.map((t) => (t.id === next.id ? next : t)));
    };
    if (focus) focusId.current = turn.id;
    else scrollId.current = user[0]?.id ?? turn.id;
    add(...user, turn);
    setBusy(true);
    setLive("Working on it.");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => undefined);
        commit(failTurn(turn, chatErrorMessage(res.status, body), canRetry(res.status)));
      } else {
        for await (const event of readEvents(res.body)) {
          commit(applyEvent(turn, event));
          if (event.type === "status") setLive(event.message);
        }
        commit(endTurn(turn));
      }
    } catch {
      commit(controller.signal.aborted ? stopTurn(turn) : failTurn(turn, CONNECTION_LOST_MESSAGE, true));
    } finally {
      if (abort.current === controller) {
        abort.current = null;
        setBusy(false);
      }
      setLive(finishedMessage(turn));
    }
  }

  /** Opens a journey's first question in the browser (no request yet). */
  function begin(start: Start, userText: string | null) {
    const user: Turn[] = userText ? [{ id: id(), role: "user", text: userText }] : [];
    const ask = id();
    focusId.current = ask;
    if (start === "fit") {
      setFit(startFit());
      setJobFor(null);
      add(...user, { id: ask, role: "ask", kind: "fit", step: 0 });
    } else {
      setFit(null);
      setJobFor(start);
      add(...user, { id: ask, role: "ask", kind: "job", start, question: JOB_QUESTIONS[start] });
      focusId.current = null;
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }

  function choose(o: Option) {
    if (o.start) begin(o.start, o.label);
    else if (o.request) {
      setFit(null);
      setJobFor(null);
      void send(o.request, o.label, true);
    }
  }

  function answer(values: string[]) {
    if (!fit) return;
    const q = FIT_QUESTIONS[fit.step];
    const result = answerFit(fit, values);
    const reply: Turn = { id: id(), role: "user", text: answerLabel(q, values) };
    if ("next" in result) {
      setFit(result.next);
      const ask = id();
      focusId.current = ask;
      add(reply, { id: ask, role: "ask", kind: "fit", step: result.next.step });
    } else {
      setFit(null);
      add(reply);
      void send(result.request, null, true);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setFit(null);
    if (jobFor === "explore") void send({ journey: "explore", job: text, question: null }, text, false);
    else if (jobFor === "experience") void send({ journey: "experience", job: text, similar: false, question: null }, text, false);
    else void send({ journey: "message", message: text }, text, false);
    setJobFor(null);
  }

  function startOver() {
    abort.current?.abort();
    const before = { turns, fit, jobFor };
    setTurns([]);
    setFit(null);
    setJobFor(null);
    setInput("");
    setToast({ message: "Chat cleared.", undo: before });
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  /** Closes the message; its buttons disappear, so focus goes back to the message box (WCAG 2.4.3). */
  function closeToast() {
    setToast(null);
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  /** "Build my plan" with the careers ticked on the cards (ADR-0016, ADR-0017). */
  function build(t: BotTurn, ticked: string[]) {
    if (!t.cards) return;
    setFit(null);
    setJobFor(null);
    void send(planRequest(t.cards, ticked), planLabel(t.cards, ticked), true);
  }

  async function copy(t: BotTurn) {
    // One source list: the app's, with links (the model's short list is dropped by tidyAnswer).
    const sources = t.sources.map((s) => `- ${s.publisher}: ${s.label}${s.note ? ` ${s.note}` : ""}${s.url ? ` ${s.url}` : ""}`);
    const answer = plainText(tidyAnswer(t.text, sources.length > 0));
    const text = sources.length ? [answer, "", "Sources:", ...sources].join("\n") : answer;
    try {
      await navigator.clipboard.writeText(text);
      setToast({ message: "Plan copied." });
    } catch {
      setToast({ message: "Couldn't copy. Select the plan text and copy it instead." });
    }
  }

  function print(t: BotTurn) {
    const article = document.getElementById(`turn-${t.id}`);
    article?.setAttribute("data-print", "true");
    document.body.classList.add("print-one");
    const done = () => {
      article?.removeAttribute("data-print");
      document.body.classList.remove("print-one");
      window.removeEventListener("afterprint", done);
    };
    window.addEventListener("afterprint", done);
    window.print();
  }

  const last = turns.at(-1);
  const opening = turns.length === 0;
  const max = jobFor ? JOB_MAX : MESSAGE_MAX;
  const inputLabel = jobFor ? "Job title" : "Ask about careers";

  return (
    <>
      {/* Not stretched to the window height: the message box follows the content straight away,
          with no empty band above it (Preeti's feedback on the live site, 2026-12-06). */}
      <Container component="main" maxWidth="md" sx={{ py: { xs: 3, sm: 4 } }}>
        {opening ? (
          <Box component="section" aria-labelledby="welcome">
            <Typography id="welcome" variant="h1" sx={{ mb: 1 }}>
              Find your next career
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ mb: 3, maxWidth: "60ch" }}>
              I answer only from U.S. Department of Labor career data, and show the source for every fact. Pick a way to
              start, or type a question below.
            </Typography>
            <Stack component="ul" spacing={1.5} sx={{ listStyle: "none", p: 0, m: 0 }}>
              {JOURNEYS.map((j, i) => (
                <li key={j.start}>
                  <Button
                    fullWidth
                    variant={i === 0 ? "contained" : "outlined"}
                    onClick={() => begin(j.start, j.label)}
                    sx={{ justifyContent: "flex-start", textAlign: "left", py: 1.5, flexDirection: "column", alignItems: "flex-start" }}
                  >
                    <span>{j.label}</span>
                    <Typography component="span" variant="body2" sx={{ opacity: 0.95, fontWeight: 400 }}>
                      {j.hint}
                    </Typography>
                  </Button>
                </li>
              ))}
            </Stack>
          </Box>
        ) : (
          <>
            <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 2 }} className="no-print">
              <Typography variant="h1" sx={{ fontSize: "1.25rem" }}>
                Your chat
              </Typography>
              <Button variant="text" onClick={startOver}>
                Start over
              </Button>
            </Stack>
            <Stack spacing={2}>
              {turns.map((t) => {
                const active = t === last;
                const who = t.role === "user" ? "You said" : "Career Coach said";
                return (
                  <Paper
                    key={t.id}
                    id={`turn-${t.id}`}
                    component="article"
                    tabIndex={-1}
                    aria-labelledby={`turn-${t.id}-h`}
                    variant="outlined"
                    sx={{
                      p: 2,
                      outline: "none",
                      "&:focus-visible": { outline: "3px solid", outlineColor: "primary.main", outlineOffset: 2 },
                      ...(t.role === "user"
                        ? { alignSelf: "flex-end", maxWidth: "85%", bgcolor: "#e8eef8", borderColor: "#c4d2ea" }
                        : {}),
                    }}
                  >
                    <h2 id={`turn-${t.id}-h`} className="visually-hidden">
                      {who}
                    </h2>
                    {t.role === "user" && <Typography sx={{ overflowWrap: "anywhere" }}>{t.text}</Typography>}
                    {t.role === "ask" && t.kind === "fit" && (
                      <FitQuestion key={t.id} step={t.step} active={active && fit?.step === t.step} onAnswer={answer} />
                    )}
                    {t.role === "ask" && t.kind === "job" && <Typography>{t.question}</Typography>}
                    {t.role === "bot" && (
                      <BotAnswer
                        turn={t}
                        active={active}
                        onOption={choose}
                        onRetry={() => void send(t.request, null, true)}
                        onCopy={() => void copy(t)}
                        onPrint={() => print(t)}
                        onBuild={(ticked) => build(t, ticked)}
                      />
                    )}
                  </Paper>
                );
              })}
            </Stack>
          </>
        )}
      </Container>

      {/* Screen readers hear progress and "answer ready" here, not every streamed line. */}
      <div role="status" aria-live="polite" className="visually-hidden">
        {live}
      </div>

      {/* Named, so screen readers list it as a landmark they can jump to (axe "region", F4). */}
      <Box
        component="form"
        aria-label="Send a message"
        onSubmit={submit}
        className="no-print"
        sx={{ position: "sticky", bottom: 0, zIndex: 1, bgcolor: "background.paper", borderTop: 1, borderColor: "divider" }}
      >
        <Container maxWidth="md" sx={{ py: 1.5 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start" }}>
            <TextField
              inputRef={inputRef}
              label={inputLabel}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              fullWidth
              size="small"
              autoComplete="off"
              helperText={input.length > max - 50 ? `${input.length} of ${max} characters` : " "}
              slotProps={{ htmlInput: { maxLength: max } }}
            />
            {busy ? (
              <Button variant="outlined" onClick={() => abort.current?.abort()} sx={{ flexShrink: 0 }}>
                Stop
              </Button>
            ) : (
              <Button type="submit" variant="contained" sx={{ flexShrink: 0 }}>
                Send
              </Button>
            )}
          </Stack>
        </Container>
      </Box>

      <Snackbar
        open={toast !== null}
        onClose={(_, reason) => reason !== "clickaway" && setToast(null)}
        // Undo has no time limit (WCAG 2.2.1): it stays until Undo, Dismiss, Escape or the next
        // message. Status-only messages ("Plan copied.") still close by themselves.
        autoHideDuration={toast?.undo ? null : 4000}
        // At the top, so it never covers the message box at the bottom.
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        message={toast?.message}
        action={
          toast?.undo ? (
            <>
              <Button
                color="inherit"
                onClick={() => {
                  if (toast.undo) {
                    setTurns(toast.undo.turns);
                    setFit(toast.undo.fit);
                    setJobFor(toast.undo.jobFor);
                  }
                  closeToast();
                }}
              >
                Undo
              </Button>
              <Button color="inherit" onClick={closeToast}>
                Dismiss
              </Button>
            </>
          ) : undefined
        }
      />
    </>
  );
}
