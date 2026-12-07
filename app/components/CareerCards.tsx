"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import { useState, type FormEvent, type ReactNode } from "react";
import { pickProblem, type Cards } from "@/lib/client/chat-state";
import { onetUrl } from "@/lib/onet";
import type { CareerCard } from "@/lib/service/events";
import { PLAN_MAX_CAREERS } from "@/lib/service/events";

// The careers of a shortlist or a "related careers" answer as cards (D3, ADR-0017), each with
// its own "Add to my plan" tick box (ADR-0016) and "Tell me more" button (Preeti's choice).
// Every word on a card is written by code from the records, never by the model.
// Only the latest answer has controls; older answers show the cards alone.
// Boxes are never disabled (a disabled box can't be reached or explained): ticking too many
// or none shows a text error on "Build my plan", and the ticks are kept.

type Props = {
  id: number;
  cards: Cards;
  /** False for older answers: cards without tick boxes or buttons. */
  active: boolean;
  onBuild: (ticked: string[]) => void;
  onMore: (career: CareerCard) => void;
};

function Card({ career, children }: { career: CareerCard; children?: ReactNode }) {
  const url = onetUrl(career.code);
  return (
    <Box
      component="li"
      sx={{ border: 1, borderColor: "divider", borderRadius: 1, p: 1.5, listStyle: "none", bgcolor: "background.paper" }}
    >
      <Typography component="h4" variant="h3" sx={{ overflowWrap: "anywhere" }}>
        {career.title}
      </Typography>
      {career.summary && (
        <Typography variant="body2" sx={{ mt: 0.5 }}>
          {career.summary}
        </Typography>
      )}
      {career.details.length > 0 && (
        <Box component="dl" sx={{ m: 0, mt: 1, "& dt": { fontWeight: 600, typography: "body2" }, "& dd": { m: 0, mb: 0.75, typography: "body2", color: "text.secondary" } }}>
          {career.details.map((d) => (
            <Box key={d.label} sx={{ display: "contents" }}>
              <dt>{d.label}</dt>
              <dd>{d.text}</dd>
            </Box>
          ))}
        </Box>
      )}
      {url && (
        // C3 (Preeti's choice): the card's source sits with its facts, as well as in the list below.
        <Typography variant="body2" sx={{ mt: 0.5 }}>
          Source:{" "}
          <Link href={url} target="_blank" rel="noopener noreferrer">
            O*NET page<span className="visually-hidden"> for {career.title}</span> ({career.code})
            <span className="visually-hidden"> (opens in a new tab)</span>
          </Link>
        </Typography>
      )}
      {children}
    </Box>
  );
}

const LIST_SX = { display: "grid", gap: 1.5, p: 0, m: 0, gridTemplateColumns: { xs: "1fr", sm: "repeat(auto-fill, minmax(260px, 1fr))" } };

export function CareerCards({ id, cards, active, onBuild, onMore }: Props) {
  const [ticked, setTicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const headingId = `cards-${id}-h`;
  const errorId = `cards-${id}-error`;
  const countId = `cards-${id}-count`;

  if (!active) {
    return (
      <Box component="section" aria-labelledby={headingId}>
        <Typography id={headingId} component="h3" variant="h3" sx={{ mb: 1 }}>
          Careers
        </Typography>
        <Box component="ul" sx={LIST_SX}>
          {cards.careers.map((c) => (
            <Card key={c.code} career={c} />
          ))}
        </Box>
      </Box>
    );
  }

  const toggle = (code: string) => {
    setTicked((now) => (now.includes(code) ? now.filter((c) => c !== code) : [...now, code]));
    setError(null);
  };

  function submit(e: FormEvent) {
    e.preventDefault();
    const problem = pickProblem(ticked.length);
    if (problem) setError(problem);
    else onBuild(ticked);
  }

  const n = ticked.length;
  const build = n > 0 && n <= PLAN_MAX_CAREERS ? `Build my plan for ${n === 1 ? "1 career" : `${n} careers`}` : "Build my plan";

  return (
    <Box component="form" onSubmit={submit} noValidate className="no-print">
      <Box
        component="fieldset"
        aria-describedby={error ? `${countId} ${errorId}` : countId}
        sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}
      >
        {/* The legend must be the fieldset's first child; it names the whole group of tick boxes. */}
        <Box component="legend" sx={{ p: 0, mb: 1 }}>
          {/* A real h3 (allowed inside a legend), so the cards' h4 titles keep the heading order. */}
          <Typography id={headingId} component="h3" variant="h3" sx={{ m: 0 }}>
            Careers
          </Typography>{" "}
          {/* The space keeps the two parts apart when a screen reader reads the legend as one name. */}
          <Typography component="span" variant="body1" sx={{ display: "block", mt: 0.5 }}>
            Tick 1 to {PLAN_MAX_CAREERS} careers to build your plan.
          </Typography>
        </Box>
        <Box component="ul" sx={LIST_SX}>
          {cards.careers.map((c) => (
            <Card key={c.code} career={c}>
              <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, mt: 1 }}>
                <FormControlLabel
                  control={<Checkbox checked={ticked.includes(c.code)} onChange={() => toggle(c.code)} />}
                  label={
                    <>
                      Add to my plan<span className="visually-hidden">: {c.title}</span>
                    </>
                  }
                  sx={{ mr: 0 }}
                />
                <Button type="button" variant="outlined" size="small" onClick={() => onMore(c)}>
                  Tell me more<span className="visually-hidden"> about {c.title}</span>
                </Button>
              </Box>
            </Card>
          ))}
        </Box>
        <Typography id={countId} variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          {n <= PLAN_MAX_CAREERS ? `${n} of ${PLAN_MAX_CAREERS} chosen` : `${n} chosen, ${n - PLAN_MAX_CAREERS} more than a plan can cover`}
        </Typography>
      </Box>
      {error && (
        // role="alert": read out as soon as it appears. The "Error:" word means the message
        // never depends on the red colour alone.
        <Typography id={errorId} role="alert" variant="body2" color="error" sx={{ mt: 1, fontWeight: 600 }}>
          Error: {error}
        </Typography>
      )}
      <Button type="submit" variant="contained" sx={{ mt: 1.5 }}>
        {build}
      </Button>
    </Box>
  );
}
