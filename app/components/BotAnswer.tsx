"use client";

import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { BotTurn } from "@/lib/client/chat-state";
import type { Option } from "@/lib/service/events";
import { tidyAnswer } from "@/lib/client/answer-text";
import { AnswerText } from "./AnswerText";
import { AnswerSections } from "./AnswerSections";
import { CareerCards } from "./CareerCards";

// One answer from the app: progress, the checked text, the overview's sections or the career
// cards (ADR-0017), data notices, sources (UC-7), and the next steps or choices (E1).
// Only the latest answer has buttons.

type Props = {
  turn: BotTurn;
  active: boolean;
  onOption: (o: Option) => void;
  onRetry: () => void;
  onCopy: () => void;
  onPrint: () => void;
  onBuild: (ticked: string[]) => void;
};

function Options({ label, options, onOption }: { label: string; options: Option[]; onOption: (o: Option) => void }) {
  return (
    <Stack role="group" aria-label={label} direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
      {options.map((o, i) => (
        <Button key={`${i}-${o.label}`} variant={o.label === "Try again" ? "contained" : "outlined"} onClick={() => onOption(o)}>
          {o.label}
        </Button>
      ))}
    </Stack>
  );
}

export function BotAnswer({ turn, active, onOption, onRetry, onCopy, onPrint, onBuild }: Props) {
  const working = turn.phase === "working";
  const isPlan = turn.request.journey === "plan" && turn.phase === "done" && turn.text.length > 0;

  return (
    <Stack spacing={2} aria-busy={working}>
      {working && (
        <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", color: "text.secondary" }} className="no-print">
          <CircularProgress size={20} aria-hidden="true" />
          {/* Shown right away, before the server's first status (NFR-F1: progress within 1 second). */}
          <Typography variant="body2">{turn.status ?? "Working on it…"}</Typography>
        </Stack>
      )}

      {turn.text && <AnswerText text={tidyAnswer(turn.text, turn.sources.length > 0)} />}

      {turn.sections.length > 0 && <AnswerSections id={turn.id} sections={turn.sections} />}

      {turn.cards && (
        <CareerCards
          // A new key when the controls appear, so the tick boxes start empty.
          key={active && turn.phase === "done" ? "active" : "static"}
          id={turn.id}
          cards={turn.cards}
          active={active && turn.phase === "done"}
          onBuild={onBuild}
          onMore={(c) => onOption({ label: `Tell me more: ${c.title}`, request: { journey: "explore", code: c.code, question: null } })}
        />
      )}

      {turn.notices.map((n, i) => (
        <Alert key={i} severity="info" variant="outlined">
          {n}
        </Alert>
      ))}

      {turn.sources.length > 0 && (
        <Box component="section" aria-labelledby={`sources-${turn.id}`}>
          <Typography id={`sources-${turn.id}`} component="h3" variant="h3" sx={{ mb: 0.5 }}>
            Source links
          </Typography>
          <Box component="ul" sx={{ m: 0, pl: 2.5, "& li": { typography: "body2", color: "text.secondary", mt: 0.5 } }}>
            {turn.sources.map((s, i) => (
              <li key={i}>
                {s.publisher}:{" "}
                {s.url ? (
                  <Link href={s.url} target="_blank" rel="noopener noreferrer">
                    {s.label}
                    <span className="visually-hidden"> (opens in a new tab)</span>
                  </Link>
                ) : (
                  s.label
                )}
                {s.note ? ` ${s.note}` : ""}
              </li>
            ))}
          </Box>
        </Box>
      )}

      {turn.error && (
        <Alert
          severity="error"
          variant="outlined"
          action={
            active && turn.error.retry ? (
              <Button color="inherit" variant="outlined" onClick={onRetry} sx={{ alignSelf: "center" }}>
                Try again
              </Button>
            ) : undefined
          }
          sx={{ alignItems: "center", flexWrap: "wrap" }}
        >
          {turn.error.message}
        </Alert>
      )}

      {isPlan && (
        <Stack direction="row" spacing={1} className="no-print">
          <Button variant="outlined" onClick={onCopy}>
            Copy plan
          </Button>
          <Button variant="outlined" onClick={onPrint}>
            Print plan
          </Button>
        </Stack>
      )}

      {active && turn.choices && (
        <Box className="no-print">
          <Typography variant="body1" sx={{ fontWeight: 600, mb: 1 }}>
            {turn.choices.question}
          </Typography>
          <Options label={turn.choices.question} options={turn.choices.options} onOption={onOption} />
        </Box>
      )}
      {!active && turn.choices && <Typography variant="body1">{turn.choices.question}</Typography>}

      {active && turn.nextSteps.length > 0 && (
        <Box className="no-print">
          <Typography component="h3" variant="h3" sx={{ mb: 1 }}>
            What next?
          </Typography>
          <Options label="What next?" options={turn.nextSteps} onOption={onOption} />
        </Box>
      )}
    </Stack>
  );
}
