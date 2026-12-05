import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { Fragment } from "react";
import { toBlocks, type Inline } from "@/lib/client/answer-text";

// Renders answer text as paragraphs and lists. Plain React elements only, so nothing in the
// text can become HTML (see lib/client/answer-text.ts).

function Line({ parts }: { parts: Inline[] }) {
  return (
    <>
      {parts.map((p, i) => (p.bold ? <strong key={i}>{p.text}</strong> : <Fragment key={i}>{p.text}</Fragment>))}
    </>
  );
}

function Lines({ lines }: { lines: Inline[][] }) {
  return (
    <>
      {lines.map((l, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          <Line parts={l} />
        </Fragment>
      ))}
    </>
  );
}

export function AnswerText({ text }: { text: string }) {
  const blocks = toBlocks(text);
  return (
    <Box sx={{ "& > * + *": { mt: 1.5 }, "& li + li": { mt: 1 }, "& ul, & ol": { pl: 3, m: 0 }, overflowWrap: "anywhere" }}>
      {blocks.map((b, i) => {
        if (b.kind === "p") {
          return (
            <Typography key={i} variant="body1">
              <Lines lines={b.lines} />
            </Typography>
          );
        }
        const items = b.items.map((item, j) => (
          <Typography key={j} component="li" variant="body1">
            <Lines lines={item} />
          </Typography>
        ));
        return b.kind === "ul" ? <ul key={i}>{items}</ul> : <ol key={i} start={b.start}>{items}</ol>;
      })}
    </Box>
  );
}
