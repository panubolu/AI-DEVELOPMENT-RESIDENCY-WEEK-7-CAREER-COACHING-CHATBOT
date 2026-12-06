import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import { Chat } from "./components/Chat";

// The one page of the app (F1-F3). The header and the attribution footer are rendered on the
// server as plain HTML; only the chat itself runs in the browser.

export default function Home() {
  return (
    <Box sx={{ minHeight: "100dvh", display: "flex", flexDirection: "column", bgcolor: "background.default" }}>
      <Box component="header" className="no-print" sx={{ bgcolor: "primary.main", color: "primary.contrastText" }}>
        <Container maxWidth="md" sx={{ py: 1.5 }}>
          <Typography component="p" sx={{ fontWeight: 700, fontSize: "1.125rem" }}>
            Career Coach
          </Typography>
        </Container>
      </Box>

      <Chat />

      {/* flex: 1: on a tall window the footer fills the space left at the bottom, instead of a gap above the message box. */}
      <Box component="footer" className="no-print" sx={{ flex: 1, borderTop: 1, borderColor: "divider", bgcolor: "background.paper" }}>
        <Container maxWidth="md" sx={{ py: 3 }}>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            This site includes information from the{" "}
            <Link href="https://www.onetcenter.org/database.html" target="_blank" rel="noopener noreferrer">
              O*NET 31.0 Database<span className="visually-hidden"> (opens in a new tab)</span>
            </Link>{" "}
            by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA). Used under the{" "}
            <Link href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">
              CC BY 4.0 license<span className="visually-hidden"> (opens in a new tab)</span>
            </Link>
            . O*NET® is a trademark of USDOL/ETA. Career Coach has modified some of this information; USDOL/ETA has not
            approved, endorsed or tested these modifications.
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            Pay figures: U.S. Bureau of Labor Statistics, Occupational Employment and Wage Statistics (May 2025). Job outlook:
            BLS Employment Projections (2025–35).
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Answers are written with AI from these records only, and checked against them. Your chat is not saved: it is
            gone when you close this tab.
          </Typography>
        </Container>
      </Box>
    </Box>
  );
}
