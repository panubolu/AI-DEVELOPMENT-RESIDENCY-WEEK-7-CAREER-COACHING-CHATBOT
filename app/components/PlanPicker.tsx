"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormGroup from "@mui/material/FormGroup";
import Typography from "@mui/material/Typography";
import { useState, type FormEvent } from "react";
import { pickProblem, type Pick } from "@/lib/client/chat-state";
import { PLAN_MAX_CAREERS } from "@/lib/service/events";

// "Build my plan" with the careers the user ticks (UC-4, ADR-0016, Preeti's choice).
// A fieldset of native checkboxes, like the fit questions. Nothing is ticked at first, because
// choosing is the point. Boxes are never disabled (a disabled box can't be reached or explained):
// ticking too many or none shows a text error on "Build my plan", and the ticks are kept.

export function PlanPicker({ id, pick, onBuild }: { id: number; pick: Pick; onBuild: (ticked: string[]) => void }) {
  const [ticked, setTicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const errorId = `pick-${id}-error`;
  const countId = `pick-${id}-count`;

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
    <Box component="form" onSubmit={submit} noValidate>
      <Box
        component="fieldset"
        aria-describedby={error ? `${countId} ${errorId}` : countId}
        sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}
      >
        {/* The legend must be the fieldset's first child; it names the whole group of checkboxes. */}
        <Box component="legend" sx={{ p: 0, mb: 1 }}>
          <Typography component="span" variant="h3" sx={{ display: "block" }}>
            Build my plan
          </Typography>{" "}
          {/* The space keeps the two parts apart when a screen reader reads the legend as one name. */}
          <Typography component="span" variant="body1" sx={{ display: "block", mt: 0.5 }}>
            Tick 1 to {PLAN_MAX_CAREERS} careers for your plan.
          </Typography>
        </Box>
        <FormGroup>
          {pick.careers.map((c) => (
            <FormControlLabel
              key={c.code}
              control={<Checkbox checked={ticked.includes(c.code)} onChange={() => toggle(c.code)} />}
              label={c.title}
              sx={{ alignItems: "flex-start", py: 0.25, "& .MuiCheckbox-root": { pt: 0.75 }, "& .MuiFormControlLabel-label": { pt: 1, overflowWrap: "anywhere" } }}
            />
          ))}
        </FormGroup>
        <Typography id={countId} variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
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
