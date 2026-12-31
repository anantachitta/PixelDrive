import { AddOutlined, DeleteOutline, RefreshOutlined } from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { useCallback, useEffect, useState } from "react";
import SessionManager from "../../../session";

interface OrderRecord {
  id: string;
  user_email: string;
  plan_name: string;
  quota_gb: number;
  amount_usd: number;
  currency: string;
  status: string;
  note?: string;
  created_at: string;
}

function getAuthHeaders(): HeadersInit {
  const token = SessionManager.currentLoginOrNull()?.token?.access_token;
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [userEmail, setUserEmail] = useState("");
  const [planName, setPlanName] = useState("Storage 1 TB");
  const [quotaGb, setQuotaGb] = useState("1024");
  const [amount, setAmount] = useState("0");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v4/admin/orders", { headers: getAuthHeaders() });
      const body = await res.json();
      if (!res.ok || body.code !== 0) throw new Error(body.msg || `HTTP ${res.status}`);
      setOrders(Array.isArray(body.data) ? body.data : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load orders.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const createOrder = async () => {
    if (!userEmail.trim() || !planName.trim()) return;
    await fetch("/api/v4/admin/orders", {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({
        user_email: userEmail.trim(),
        plan_name: planName.trim(),
        quota_gb: Number(quotaGb) || 0,
        amount_usd: Number(amount) || 0,
        currency: "USD",
        status: "active",
      }),
    });
    setDialogOpen(false);
    setUserEmail("");
    load();
  };

  const remove = async (id: string) => {
    await fetch(`/api/v4/admin/orders/${id}`, {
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
            Storage Plans & Orders
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Manage quota plan assignments and manual orders persisted in data/orders.json
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" startIcon={<RefreshOutlined />} onClick={load} disabled={loading}>
            Refresh
          </Button>
          <Button variant="contained" startIcon={<AddOutlined />} onClick={() => setDialogOpen(true)}>
            Add Plan Order
          </Button>
        </Stack>
      </Stack>

      {error && <Alert severity="error">{error}</Alert>}

      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Created</TableCell>
              <TableCell>User Email</TableCell>
              <TableCell>Plan</TableCell>
              <TableCell>Quota</TableCell>
              <TableCell>Amount</TableCell>
              <TableCell>Status</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {orders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} align="center" sx={{ py: 4, color: "text.secondary" }}>
                  No plan orders yet.
                </TableCell>
              </TableRow>
            ) : (
              orders.map((o) => (
                <TableRow key={o.id} hover>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{new Date(o.created_at).toLocaleString()}</TableCell>
                  <TableCell>{o.user_email}</TableCell>
                  <TableCell>{o.plan_name}</TableCell>
                  <TableCell>{o.quota_gb} GB</TableCell>
                  <TableCell>
                    {o.currency} {o.amount_usd.toFixed(2)}
                  </TableCell>
                  <TableCell>
                    <Chip size="small" label={o.status} color={o.status === "active" ? "success" : "default"} />
                  </TableCell>
                  <TableCell align="right">
                    <Tooltip title="Delete order">
                      <IconButton size="small" color="error" onClick={() => remove(o.id)}>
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

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Add Storage Plan Order</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              label="User Email"
              size="small"
              value={userEmail}
              onChange={(e) => setUserEmail(e.target.value)}
              fullWidth
            />
            <TextField
              label="Plan Name"
              size="small"
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              fullWidth
            />
            <TextField
              label="Quota (GB)"
              type="number"
              size="small"
              value={quotaGb}
              onChange={(e) => setQuotaGb(e.target.value)}
              fullWidth
            />
            <TextField
              label="Amount (USD)"
              type="number"
              size="small"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={createOrder}>
            Create
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
