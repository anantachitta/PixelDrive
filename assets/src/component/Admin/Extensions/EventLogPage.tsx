import { DeleteSweepOutlined, RefreshOutlined } from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Chip,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useCallback, useEffect, useMemo, useState } from "react";
import SessionManager from "../../../session";

interface EventRecord {
  id: string;
  category: string;
  severity: "info" | "warn" | "error";
  actor: string;
  message: string;
  metadata?: string;
  created_at: string;
}

function getAuthHeaders(): HeadersInit {
  const token = SessionManager.currentLoginOrNull()?.token?.access_token;
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export default function EventLogPage() {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v4/admin/events?limit=200", { headers: getAuthHeaders() });
      const body = await res.json();
      if (!res.ok || body.code !== 0) throw new Error(body.msg || `HTTP ${res.status}`);
      setEvents(Array.isArray(body.data) ? body.data : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load events.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const clearAll = async () => {
    await fetch("/api/v4/admin/events", { method: "DELETE", headers: getAuthHeaders() });
    load();
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return events;
    return events.filter(
      (e) =>
        e.message.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.actor.toLowerCase().includes(q),
    );
  }, [events, query]);

  return (
    <Stack spacing={2}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
        <Box>
          <Typography variant="h6" fontWeight={600}>
            Audit & System Events
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Real-time ring buffer (last 500 events) persisted locally in data/events.json
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <TextField
            size="small"
            placeholder="Filter events..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button variant="outlined" startIcon={<RefreshOutlined />} onClick={load} disabled={loading}>
            Refresh
          </Button>
          <Button variant="outlined" color="warning" startIcon={<DeleteSweepOutlined />} onClick={clearAll}>
            Clear
          </Button>
        </Stack>
      </Stack>

      {error && <Alert severity="error">{error}</Alert>}

      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Time</TableCell>
              <TableCell>Severity</TableCell>
              <TableCell>Category</TableCell>
              <TableCell>Actor</TableCell>
              <TableCell>Message</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} align="center" sx={{ py: 4, color: "text.secondary" }}>
                  No events recorded.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((ev) => (
                <TableRow key={ev.id} hover>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>
                    {new Date(ev.created_at).toLocaleString()}
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={ev.severity}
                      color={ev.severity === "error" ? "error" : ev.severity === "warn" ? "warning" : "info"}
                    />
                  </TableCell>
                  <TableCell>{ev.category}</TableCell>
                  <TableCell>{ev.actor || "-"}</TableCell>
                  <TableCell>{ev.message}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Stack>
  );
}
