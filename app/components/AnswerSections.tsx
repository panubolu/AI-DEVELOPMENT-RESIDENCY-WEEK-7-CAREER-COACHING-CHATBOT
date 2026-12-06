"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import type { Section } from "@/lib/service/events";

// The overview's details as sections the user opens one at a time (C2, ADR-0017).
// Native <details>/<summary>: keyboard, screen reader and "expanded/collapsed" come with the
// browser, no script needed. Long lists show 5 items first, with a button for the rest.

const FIRST = 5;

function SectionItems({ id, section }: { id: string; section: Section }) {
  const [all, setAll] = useState(false);
  const long = section.items.length > FIRST;
  const shown = all || !long ? section.items : section.items.slice(0, FIRST);
  return (
    <>
      <Box component="ul" id={id} sx={{ m: 0, mt: 1, pl: 2.5, "& li": { typography: "body2", mt: 0.5 } }}>
        {shown.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </Box>
      {long && (
        <Button type="button" variant="text" size="small" aria-expanded={all} aria-controls={id} onClick={() => setAll(!all)} sx={{ mt: 0.5 }}>
          {all ? "Show fewer" : `Show all ${section.items.length}`}
          <span className="visually-hidden"> in {section.title}</span>
        </Button>
      )}
    </>
  );
}

export function AnswerSections({ id, sections }: { id: number; sections: Section[] }) {
  return (
    <Box component="section" aria-labelledby={`sections-${id}-h`}>
      <Typography id={`sections-${id}-h`} component="h3" variant="h3" sx={{ mb: 1 }}>
        Details from the records
      </Typography>
      <Box sx={{ display: "grid", gap: 1 }}>
        {sections.map((s, i) => (
          <Box
            key={s.title}
            component="details"
            sx={{
              border: 1,
              borderColor: "divider",
              borderRadius: 1,
              px: 1.5,
              py: 1,
              "& > summary": { cursor: "pointer", fontWeight: 600, minHeight: 32, display: "list-item" },
              "& > summary:focus-visible": { outline: "3px solid", outlineColor: "primary.main", outlineOffset: 2 },
            }}
          >
            <summary>{s.title}</summary>
            <SectionItems id={`sections-${id}-${i}`} section={s} />
          </Box>
        ))}
      </Box>
    </Box>
  );
}
