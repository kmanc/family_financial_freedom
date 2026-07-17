import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { getSnapshot, importSnapshot } from "@/lib/finance.functions";
import { logout, changePassword as changePasswordFn } from "@/lib/auth.functions";
import { toast } from "sonner";
import { useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const NAV = [
  { to: "/overview", label: "Overview" },
  { to: "/assumptions", label: "Freedom" },
  { to: "/income", label: "Income" },
  { to: "/taxes", label: "Taxes" },
  { to: "/investments", label: "Investments" },
  { to: "/savings", label: "Savings" },
] as const;

const EXPENSES = [
  { to: "/expenses/discretionary", label: "Discretionary" },
  { to: "/expenses/fixed", label: "Fixed" },
  { to: "/expenses/joint", label: "Joint" },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const fetchSnap = useServerFn(getSnapshot);
  const importFn = useServerFn(importSnapshot);
  const logoutFn = useServerFn(logout);
  const changePasswordServerFn = useServerFn(changePasswordFn);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pwdOpen, setPwdOpen] = useState(false);
  const [pwd, setPwd] = useState("");
  const [pwd2, setPwd2] = useState("");
  const [pwdBusy, setPwdBusy] = useState(false);

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await logoutFn();
    navigate({ to: "/auth", replace: true });
  }

  async function exportData() {
    try {
      const snap = await fetchSnap();
      const payload = {
        exportedAt: new Date().toISOString(),
        ...snap,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `family-finance-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Data exported");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    }
  }

  async function handleImportFile(file: File) {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed.people) || !Array.isArray(parsed.lineItems)) {
        throw new Error("Invalid file: missing people or lineItems");
      }
      if (
        !confirm(
          "Import will replace ALL current data (people, line items, freedom target). Continue?",
        )
      )
        return;
      await importFn({
        data: {
          people: parsed.people,
          lineItems: parsed.lineItems,
          assumptions: parsed.assumptions ?? null,
        },
      });
      await qc.invalidateQueries({ queryKey: ["snapshot"] });
      toast.success("Data imported");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Import failed");
    }
  }

  async function changePassword() {
    if (pwd.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }
    if (pwd !== pwd2) {
      toast.error("Passwords do not match");
      return;
    }
    setPwdBusy(true);
    try {
      await changePasswordServerFn({ data: { password: pwd } });
      toast.success("Password updated");
      setPwd("");
      setPwd2("");
      setPwdOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setPwdBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto max-w-6xl px-4 py-3 flex items-center gap-4 flex-wrap">
          <Link to="/overview" className="font-semibold tracking-tight">
            Family Finance
          </Link>
          <nav className="flex gap-1 flex-wrap text-sm">
            {NAV.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                className={`px-3 py-1.5 rounded-md hover:bg-accent ${
                  pathname === n.to ? "bg-accent font-medium" : "text-muted-foreground"
                }`}
              >
                {n.label}
              </Link>
            ))}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  className={`px-3 py-1.5 rounded-md hover:bg-accent inline-flex items-center gap-1 ${
                    pathname.startsWith("/expenses")
                      ? "bg-accent font-medium"
                      : "text-muted-foreground"
                  }`}
                >
                  Expenses <ChevronDown className="w-3 h-3" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                {EXPENSES.map((e) => (
                  <DropdownMenuItem key={e.to} asChild>
                    <Link to={e.to}>{e.label}</Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </nav>
          <div className="ml-auto flex gap-1 items-center">
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImportFile(f);
                e.target.value = "";
              }}
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm">
                  Data <ChevronDown className="w-3 h-3 ml-1" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => fileRef.current?.click()}>
                  Import
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={exportData}>Export</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm">
                  Account <ChevronDown className="w-3 h-3 ml-1" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setPwdOpen(true)}>
                  Change password
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={signOut}>Sign out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      <Dialog open={pwdOpen} onOpenChange={setPwdOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change password</DialogTitle>
            <DialogDescription>
              Enter a new password (at least 8 characters).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="new-pwd">New password</Label>
              <Input
                id="new-pwd"
                type="password"
                value={pwd}
                onChange={(e) => setPwd(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="new-pwd2">Confirm password</Label>
              <Input
                id="new-pwd2"
                type="password"
                value={pwd2}
                onChange={(e) => setPwd2(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPwdOpen(false)} disabled={pwdBusy}>
              Cancel
            </Button>
            <Button onClick={changePassword} disabled={pwdBusy}>
              {pwdBusy ? "…" : "Update password"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}