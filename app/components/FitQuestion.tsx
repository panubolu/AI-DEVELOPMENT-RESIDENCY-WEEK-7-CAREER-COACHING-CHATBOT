"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import FormGroup from "@mui/material/FormGroup";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { FIT_QUESTIONS } from "@/lib/client/fit-questions";

// One "Find careers that fit me" question as a chat turn (UC-1, ADR-0014). Single-answer
// questions are one tap; "pick any" questions are checkboxes in a fieldset with a "Next" button.
// Older questions stay in the chat as text only; just the current one has buttons.

export function FitQuestion({ step, active, onAnswer }: { step: number; active: boolean; onAnswer: (values: string[]) => void }) {
  const q = FIT_QUESTIONS[step];
  const [picked, setPicked] = useState<string[]>([]);
  const id = `fit-q-${step}`;
  const progress = `Question ${step + 1} of ${FIT_QUESTIONS.length}`;

  const toggle = (value: string) =>
    setPicked((now) => (now.includes(value) ? now.filter((v) => v !== value) : [...now, value]));

  if (!active) {
    return (
      <Typography variant="body1">
        <span className="visually-hidden">{progress}: </span>
        {q.question}
      </Typography>
    );
  }

  if (q.multiple) {
    return (
      <Box component="fieldset" sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}>
        {/* The legend must be the fieldset's first child; it names the whole group of checkboxes. */}
        <Box component="legend" sx={{ p: 0, mb: 1 }}>
          <Typography component="span" variant="body2" color="text.secondary" sx={{ display: "block", mb: 0.5 }}>
            {progress}
          </Typography>{" "}
          <Typography component="span" variant="body1" sx={{ display: "block", fontWeight: 600 }}>
            {q.question}
          </Typography>
        </Box>
        <FormGroup>
          {q.options.map((o) => (
            <FormControlLabel
              key={o.value}
              control={<Checkbox checked={picked.includes(o.value)} onChange={() => toggle(o.value)} />}
              label={o.label}
              sx={{ alignItems: "flex-start", py: 0.25, "& .MuiCheckbox-root": { pt: 0.75 }, "& .MuiFormControlLabel-label": { pt: 1 } }}
            />
          ))}
        </FormGroup>
        <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: "wrap", rowGap: 1 }}>
          <Button variant="contained" onClick={() => onAnswer(picked)}>
            Next
          </Button>
          <Button variant="text" onClick={() => onAnswer([])}>
            {q.skipLabel}
          </Button>
        </Stack>
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
        {progress}
      </Typography>
      <Typography id={id} variant="body1" sx={{ fontWeight: 600, mb: 1.5 }}>
        {q.question}
      </Typography>
      <Stack role="group" aria-labelledby={id} direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
        {q.options.map((o) => (
          <Button key={o.value} variant="outlined" onClick={() => onAnswer([o.value])}>
            {o.label}
          </Button>
        ))}
        <Button variant="text" onClick={() => onAnswer([])}>
          {q.skipLabel}
        </Button>
      </Stack>
    </Box>
  );
}
