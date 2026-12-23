import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Box,
  Button,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import OpenInFullRounded from "@mui/icons-material/OpenInFullRounded";
import CloseFullscreenRounded from "@mui/icons-material/CloseFullscreenRounded";
import {
  briefSources,
  choiceStatus,
  referenceId,
  statusColors,
  statusLabels,
  type Brief,
} from "../../domain/brief";

export function Citations({
  refs,
  onQuote,
  footnote = false,
}: {
  refs: string[];
  onQuote: (id: string) => void;
  footnote?: boolean;
}) {
  return (
    <Box component="span" sx={{ display: "inline", ml: 0.25 }}>
      {refs.map((ref) => {
        const id = ref.slice(1);
        return (
          <Button
            key={ref}
            size="small"
            aria-label={"核查引文 " + id}
            onClick={() => onQuote(id)}
            sx={
              footnote
                ? {
                    minWidth: 24,
                    minHeight: 24,
                    p: 0,
                    verticalAlign: "top",
                    alignItems: "flex-start",
                    pt: 0.25,
                    fontSize: "0.75rem",
                    lineHeight: 1.2,
                    fontVariantNumeric: "tabular-nums",
                    color: "primary.dark",
                    // Enlarge a single marker's hit area without stretching the line or overlapping its neighbours.
                    "&:only-child::after": {
                      content: '""',
                      position: "absolute",
                      width: 44,
                      height: 44,
                      top: "50%",
                      right: 0,
                      transform: "translateY(-50%)",
                    },
                  }
                : {
                    minWidth: { xs: 32, sm: 22 },
                    minHeight: { xs: 30, sm: 20 },
                    px: 0.5,
                    py: 0,
                    mx: 0.2,
                    lineHeight: 1.2,
                    color: "primary.dark",
                    bgcolor: "primary.light",
                    fontSize: "0.75rem",
                    borderRadius: "4px",
                    fontWeight: 500,
                    verticalAlign: "1px",
                    fontVariantNumeric: "tabular-nums",
                  }
            }
          >
            {id}
          </Button>
        );
      })}
    </Box>
  );
}

export function DecisionTable({
  brief,
  wide,
  toggle,
  onQuote,
}: {
  brief: Brief;
  wide: boolean;
  toggle?: () => void;
  onQuote: (id: string) => void;
}) {
  const wrapper = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = wrapper.current!;
    const measure = () => {
      if (el.clientWidth) setWidth(el.clientWidth);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!wide) return;
    table.current?.focus({ preventScroll: true });
    wrapper.current?.scrollIntoView({ block: "start" });
  }, [wide]);
  const sources = briefSources(brief);
  const columns = brief.reading?.comparison?.columns ?? brief.choices;
  const rows =
    (brief.reading?.comparison ?? brief.synthesis)?.table.map((row) => ({
      label: row.label,
      cells: row.cells.map((cell) =>
        cell ? { ...cell, color: undefined as string | undefined } : null,
      ),
    })) ??
    brief.requirements.map((r, i) => ({
      label: r.description,
      cells: brief.choices.map((c) => {
        const st = choiceStatus(c, i);
        return {
          text: statusLabels[st],
          color: statusColors[st],
          refs: c.members.flatMap((m) => {
            const s = sources.find((x) => x.member === m)!;
            return (m.findings[i]?.evidence ?? []).map((e) => "E" + referenceId(s, e));
          }),
        };
      }),
    }));
  // Expanded briefs and the side-by-side workspace can share a viewport
  // while having very different amounts of room for the actual comparison.
  const dimensionWidth = 136;
  const matrix = width >= dimensionWidth + columns.length * 152 + 2; // include the outer rule on each side
  const paired = !matrix && columns.length === 2 && width >= 288;
  function value(cell: (typeof rows)[number]["cells"][number]) {
    if (!cell)
      return (
        <Box component="span" color="text.secondary">
          待核验
        </Box>
      );
    return (
      <>
        <Box component="span" sx={cell.color ? { color: cell.color, fontWeight: 600 } : undefined}>
          {cell.text}
        </Box>
        {matrix ? " " : ""}
        <Citations footnote={!matrix} refs={cell.refs} onQuote={onQuote} />
      </>
    );
  }
  return (
    <Box ref={wrapper} sx={{ minWidth: 0 }}>
      <Box sx={paired ? { maxWidth: "87.5vw", mx: "auto" } : {}}>
        <Stack
          direction="row"
          sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, mb: 1 }}
        >
          <Typography component="h2" variant="h4">
            横向比较
          </Typography>
          {toggle && (
            <Button
              size="small"
              startIcon={wide ? <CloseFullscreenRounded /> : <OpenInFullRounded />}
              onClick={toggle}
              aria-pressed={wide}
            >
              {wide ? "收起表格" : "展开表格"}
            </Button>
          )}
        </Stack>
        <TableContainer
          ref={table}
          tabIndex={matrix ? 0 : -1}
          role="region"
          aria-label="横向比较内容"
          sx={
            matrix
              ? {
                  maxHeight: wide ? "calc(100dvh - 180px)" : 520,
                  border: 1,
                  borderColor: "divider",
                  borderRadius: 0.75,
                  overscrollBehavior: "contain",
                  scrollPaddingBlockStart: 48,
                }
              : {
                  overflow: "visible",
                  overflowWrap: "anywhere",
                  "& button": { scrollMarginBlockStart: 80 },
                }
          }
        >
          {matrix ? (
            <Table
              stickyHeader
              aria-label="候选横向比较"
              sx={{
                tableLayout: "fixed",
                "& .MuiTableCell-root": {
                  p: wide ? 2 : 1.5,
                  verticalAlign: "top",
                  overflowWrap: "anywhere",
                  borderBottomColor: "divider",
                },
                "& .MuiTableCell-root:not(:last-child)": {
                  borderRight: 1,
                  borderRightColor: "divider",
                },
                "& tbody tr:last-child > .MuiTableCell-root": { borderBottomColor: "transparent" },
                "& .dimension": { width: dimensionWidth, fontWeight: 600 },
                "& .MuiTableCell-head": { bgcolor: "background.default", fontWeight: 600 },
              }}
            >
              <TableHead>
                <TableRow>
                  <TableCell className="dimension" scope="col">
                    比较维度
                  </TableCell>
                  {columns.map((c, i) => (
                    <TableCell key={i} scope="col">
                      {c.name}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row, i) => (
                  <TableRow key={i}>
                    <TableCell className="dimension" component="th" scope="row">
                      {row.label}
                    </TableCell>
                    {row.cells.map((cell, j) => (
                      <TableCell key={j}>{value(cell)}</TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : paired ? (
            <Table
              stickyHeader
              aria-label="候选横向比较"
              sx={{
                tableLayout: "fixed",
                "& .MuiTableCell-root": {
                  verticalAlign: "top",
                  textAlign: "left",
                  border: 0,
                  p: 0,
                  fontSize: "1.0625rem",
                  lineHeight: 25 / 17,
                  overflowWrap: "anywhere",
                },
                "& tr > :first-child:not([colspan])": { pr: "3.25%" },
                "& tr > :last-child:not([colspan])": { pl: "3.25%" },
                "& .MuiTableCell-head": {
                  fontWeight: 600,
                  bgcolor: "background.paper",
                  py: 1.5,
                  top: 0,
                },
                "& tbody th.MuiTableCell-root": {
                  pt: 5,
                  pb: 2,
                  fontSize: "1.375rem",
                  lineHeight: 1.35,
                  fontWeight: 600,
                  borderBottom: 1,
                  borderColor: "divider",
                },
                "& tbody:first-of-type th.MuiTableCell-root": { pt: 3 },
                "& tbody td.MuiTableCell-root": { pt: 2.5, textWrap: "pretty" },
              }}
            >
              <TableHead>
                <TableRow>
                  {columns.map((c, i) => (
                    <TableCell key={i} scope="col">
                      {c.name}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              {rows.map((row, i) => (
                <TableBody key={i}>
                  <TableRow>
                    <TableCell component="th" scope="rowgroup" colSpan={2}>
                      {row.label}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    {row.cells.map((cell, j) => (
                      <TableCell key={j}>{value(cell)}</TableCell>
                    ))}
                  </TableRow>
                </TableBody>
              ))}
            </Table>
          ) : (
            rows.map((row, i) => (
              <Box component="section" key={i} sx={{ py: 2 }}>
                <Typography
                  component="h3"
                  variant="h4"
                  sx={{ pb: 1.5, borderBottom: 1, borderColor: "divider" }}
                >
                  {row.label}
                </Typography>
                <Box component="dl" sx={{ m: 0 }}>
                  {row.cells.map((cell, j) => (
                    <Box key={j} sx={{ mt: 1.5 }}>
                      <Typography component="dt" variant="subtitle2" color="text.secondary">
                        {columns[j]!.name}
                      </Typography>
                      <Typography component="dd" variant="body2" sx={{ m: 0, mt: 0.25 }}>
                        {value(cell)}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </Box>
            ))
          )}
        </TableContainer>
      </Box>
    </Box>
  );
}
