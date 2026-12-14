import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router";
import { useAuth } from "../auth/AuthContext";
import { request } from "../api/client";
import { Button, Input, Modal, Spinner, useToast } from "../components/ui";

type Member = { id: string; email: string; full_name: string | null; is_admin: boolean; is_active: boolean; must_change_password: boolean };
type Credentials = { user: Member; temporary_password: string };

export function AdminPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [members, setMembers] = useState<Member[] | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const [action, setAction] = useState<{ member: Member; reset: boolean } | null>(null);
  const load = useCallback(async () => {
    try { setMembers(await request<Member[]>("/admin/users")); }
    catch (e) { toast((e as Error).message, "error"); }
  }, [toast]);
  useEffect(() => { if (user?.is_admin) load(); }, [user?.is_admin, load]);
  if (!user?.is_admin) return <Navigate to="/" replace />;

  return <div>
    <h1 className="text-xl font-bold">用户管理</h1>
    <p className="mb-5 text-sm text-muted">创建朋友账号，管理启用状态和临时密码。新账号首次登录需修改密码。</p>
    <form className="mb-6 flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4" onSubmit={async e => {
      e.preventDefault(); setBusy(true);
      try {
        setCredentials(await request<Credentials>("/admin/users", { method: "POST", json: { email, full_name: name || null } }));
        setEmail(""); setName(""); await load();
      } catch (err) { toast((err as Error).message, "error"); }
      finally { setBusy(false); }
    }}>
      <label className="text-sm">邮箱<Input type="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label className="text-sm">姓名<Input maxLength={100} value={name} onChange={e => setName(e.target.value)} /></label>
      <Button type="submit" disabled={busy}>创建账号</Button>
    </form>
    <Input aria-label="搜索用户" placeholder="搜索邮箱或姓名" value={query} onChange={e => setQuery(e.target.value)} className="mb-3" />
    {members === null ? <Spinner /> : <ul className="divide-y divide-border rounded-lg border border-border">
      {members.filter(m => `${m.email} ${m.full_name ?? ""}`.toLowerCase().includes(query.toLowerCase())).map(m => <li key={m.id} data-testid="user-row" className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div><p>{m.full_name || m.email}</p><p className="text-sm text-muted">{m.email} · {m.is_admin ? "管理员" : "成员"} · {m.is_active ? "已启用" : "已停用"}{m.must_change_password && " · 待修改密码"}</p></div>
        {!m.is_admin && <div className="flex gap-2"><Button disabled={busy} onClick={() => setAction({ member: m, reset: false })}>{m.is_active ? "停用" : "启用"}</Button><Button disabled={busy} onClick={() => setAction({ member: m, reset: true })}>重置密码</Button></div>}
      </li>)}
    </ul>}
    <Modal open={!!credentials} onClose={() => setCredentials(null)} title="临时密码" footer={<Button onClick={() => setCredentials(null)}>已保存，关闭</Button>}>
      <p>{credentials?.user.email}</p><p className="my-3 select-all rounded bg-surface-2 p-3 font-mono" data-testid="temporary-password">{credentials?.temporary_password}</p><p className="text-sm text-muted">请将密码交给这位朋友。关闭后不再显示，首次登录需修改密码。</p>
    </Modal>
    <Modal open={!!action} onClose={() => !busy && setAction(null)} title={action?.reset ? "重置密码" : "修改账号状态"} footer={<><Button disabled={busy} onClick={() => setAction(null)}>取消</Button><Button disabled={busy} onClick={async () => {
      if (!action) return; setBusy(true);
      try {
        if (action.reset) setCredentials(await request<Credentials>(`/admin/users/${action.member.id}/reset-password`, { method: "POST" }));
        else await request(`/admin/users/${action.member.id}`, { method: "PATCH", json: { is_active: !action.member.is_active } });
        setAction(null); await load();
      } catch (e) { toast((e as Error).message, "error"); }
      finally { setBusy(false); }
    }}>确认</Button></>}>
      <p>{action?.member.email}</p><p className="mt-2 text-sm">{action?.reset ? "旧密码及已有登录将失效，系统生成新的临时密码。" : action?.member.is_active ? "停用后，此账号将无法登录，已有登录立即失效。书籍和笔记会保留。" : "启用后，此账号可重新登录。"}</p>
    </Modal>
  </div>;
}
