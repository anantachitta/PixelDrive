import { CheckCircleOutline, DeleteOutline, RefreshOutlined } from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Chip,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@mui/material";
import { useCallback, useEffect, useState } from "react";
import SessionManager from "../../../session";

interface AbuseReport {
  id: string;
  target_uri: string;
  reporter: string;
  reason: string;
  details?: string;
  status: "open" | "reviewing" | "resolved" | "dismissed";
  resolution?: string;
  created_at: string;
}

function getAuthHeaders(): HeadersInit {
  const token = SessionManager.currentLoginOrNull()?.token?.access_token;
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export default function AbuseReportPage() {
  const [reports, setReports] = useState<AbuseReport[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v4/admin/abuse", { headers: getAuthHeaders() });
      const body = await res.json();
      if (!res.ok || body.code !== 0) throw new Error(body.msg || `HTTP ${res.status}`);
      setReports(Array.isArray(body.data) ? body.data : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load abuse reports.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const markResolved = async (id: string) => {
    await fetch(`/api/v4/admin/abuse/${id}`, {
      method: "PATCH",
      headers: getAuthHeaders(),
      body: JSON.stringify({ status: "resolved", resolution: "Reviewed by admin" }),
    });
    load();
  };

  const remove = async (id: string) => {
    await fetch(`/api/v4/admin/abuse/${id}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    });
    load();
  };

  return (
    <Stack spacing={2}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Box>
          <Typography variant="h6" fontWeight={600}>
            Abuse Reports
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Review reports submitted via POST /api/v4/site/abuse
          </Typography>
        </Box>
        <Button variant="outlined" startIcon={<RefreshOutlined />} onClick={load} disabled={loading}>
          Refresh
        </Button>
      </Stack>

      {error && <Alert severity="error">{error}</Alert>}

      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Submitted</TableCell>
              <TableCell>Target URI</TableCell>
              <TableCell>Reporter</TableCell>
              <TableCell>Reason</TableCell>
              <TableCell>Status</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {reports.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 4, color: "text.secondary" }}>
                  No abuse reports found.
                </TableCell>
              </TableRow>
            ) : (
              reports.map((r) => (
                <TableRow key={r.id} hover>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{new Date(r.created_at).toLocaleString()}</TableCell>
                  <TableCell>{r.target_uri}</TableCell>
                  <TableCell>{r.reporter || "anonymous"}</TableCell>
                  <TableCell>{r.reason}</TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={r.status}
                      color={r.status === "open" ? "warning" : r.status === "resolved" ? "success" : "default"}
                    />
                  </TableCell>
                  <TableCell align="right">
                    {r.status !== "resolved" && (
                      <Tooltip title="Mark resolved">
                        <IconButton size="small" color="success" onClick={() => markResolved(r.id)}>
                          <CheckCircleOutline fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                    <Tooltip title="Delete report">
                      <IconButton size="small" color="error" onClick={() => remove(r.id)}>
                        <DeleteOutline fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Stack>
  );
}
