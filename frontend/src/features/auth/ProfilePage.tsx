import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { PageHeader } from "../../components/layout/PageHeader";
import { changePassword, me, patchMe } from "../../services/authService";

export function ProfilePage() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["me"], queryFn: me });

  const [displayName, setDisplayName] = useState("");
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwdMsg, setPwdMsg] = useState<string | null>(null);

  useEffect(() => {
    if (data?.display_name != null) setDisplayName(data.display_name);
  }, [data]);

  const u = useMutation({
    mutationFn: () => patchMe({ display_name: displayName }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["me"] }),
  });

  const pw = useMutation({
    mutationFn: () => changePassword({ old_password: oldPassword, new_password: newPassword }),
    onSuccess: () => {
      setOldPassword("");
      setNewPassword("");
      setPwdMsg("Password updated.");
    },
    onError: () => setPwdMsg("Could not update password. Check your current password."),
  });

  return (
    <div className="mx-auto max-w-lg space-y-8">
      <PageHeader
        title="Profile & security"
        description="How you appear in the app and how you sign in. Your company website and AI coach live on the Dashboard."
      />

      <Card className="space-y-4 p-6">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Profile</h2>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Email
          </label>
          <Input value={data?.email ?? ""} readOnly className="bg-slate-50 dark:bg-slate-900/50" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Display name
          </label>
          <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
        </div>
        <Button type="button" disabled={u.isPending} onClick={() => u.mutate()}>
          {u.isPending ? "Saving…" : "Save profile"}
        </Button>
      </Card>

      <Card className="space-y-4 p-6">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Change password</h2>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Current password
          </label>
          <Input
            type="password"
            autoComplete="current-password"
            value={oldPassword}
            onChange={(e) => setOldPassword(e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            New password
          </label>
          <Input
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </div>
        {pwdMsg ? (
          <p
            className={
              pwdMsg.startsWith("Could")
                ? "text-sm text-red-600"
                : "text-sm text-emerald-600 dark:text-emerald-400"
            }
          >
            {pwdMsg}
          </p>
        ) : null}
        <Button
          type="button"
          variant="secondary"
          disabled={pw.isPending || oldPassword.length < 1 || newPassword.length < 8}
          onClick={() => {
            setPwdMsg(null);
            pw.mutate();
          }}
        >
          {pw.isPending ? "Updating…" : "Update password"}
        </Button>
      </Card>
    </div>
  );
}
