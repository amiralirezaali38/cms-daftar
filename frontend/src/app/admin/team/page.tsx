"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil, Plus, Save, Trash2, Users, X } from "lucide-react";
import { api, type UserProfile } from "@/lib/api";

const ROLE_LABELS: Record<UserProfile["role"], string> = {
  OWNER: "مدیر اصلی (OWNER)",
  TECH_PARTNER: "شریک فنی",
  SECRETARY: "منشی",
  INTERN: "کارآموز",
};

export default function TeamPage() {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create form
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [licenseNo, setLicenseNo] = useState("");
  const [role, setRole] = useState<"TECH_PARTNER" | "SECRETARY" | "INTERN">("SECRETARY");

  // View / Edit modal
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editLicense, setEditLicense] = useState("");
  const [editRole, setEditRole] = useState<"TECH_PARTNER" | "SECRETARY" | "INTERN">("SECRETARY");
  const [editPassword, setEditPassword] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getTeamUsers();
      setUsers(res.users || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در دریافت کاربران تیم");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await api.createTeamUser({ name, username, phone, password, role, license_no: licenseNo });
      setName("");
      setUsername("");
      setPhone("");
      setPassword("");
      setLicenseNo("");
      setNotice("کاربر جدید با موفقیت ایجاد شد.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در ساخت کاربر");
    }
  };

  const openEdit = (u: UserProfile) => {
    setEditingUser(u);
    setEditName(u.name || "");
    setEditPhone(u.phone || "");
    setEditLicense(u.license_no || "");
    setEditRole(u.role === "OWNER" ? "TECH_PARTNER" : u.role);
    setEditPassword("");
    setError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSavingEdit(true);
    setError(null);
    setNotice(null);
    try {
      await api.updateTeamUser(editingUser.id, {
        name: editName.trim(),
        phone: editPhone.trim(),
        license_no: editLicense.trim(),
        ...(editingUser.role !== "OWNER" ? { role: editRole } : {}),
        ...(editPassword.trim() ? { password: editPassword } : {}),
      });
      setEditingUser(null);
      setNotice("مشخصات کاربر با موفقیت ویرایش شد.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ویرایش کاربر");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("آیا از حذف این کاربر مطمئن هستید؟")) return;
    await api.deleteTeamUser(id);
    await load();
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-7 gap-3 items-end"
      >
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-700">نام و نام خانوادگی</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-700">نام کاربری</label>
          <input required dir="ltr" value={username} onChange={(e) => setUsername(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left" />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-700">موبایل</label>
          <input dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left" />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-700">شماره پروانه</label>
          <input value={licenseNo} onChange={(e) => setLicenseNo(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-700">رمز عبور</label>
          <input required minLength={6} type="password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left" />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-slate-700">نقش کاربری</label>
          <select value={role} onChange={(e) => setRole(e.target.value as typeof role)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="TECH_PARTNER">شریک فنی</option>
            <option value="SECRETARY">منشی</option>
            <option value="INTERN">کارآموز</option>
          </select>
        </div>
        <button type="submit" className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 cursor-pointer">
          <Plus className="w-4 h-4" />
          <span>افزودن</span>
        </button>
      </form>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center gap-2 font-bold text-slate-900">
          <Users className="w-5 h-5 text-emerald-600" />
          <h2>اعضای تیم دفتر فنی</h2>
        </div>
        {loading ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {users.map((u) => (
              <div key={u.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-slate-900">{u.name}</span>
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                      {ROLE_LABELS[u.role] || u.role}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 flex flex-wrap gap-3">
                    <span className="font-mono">@{u.username}</span>
                    {u.phone && <span dir="ltr">{u.phone}</span>}
                    {u.license_no && <span>پروانه: {u.license_no}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(u)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 text-emerald-600" />
                    <span>مشاهده / ویرایش</span>
                  </button>
                  {u.role !== "OWNER" && (
                    <button
                      type="button"
                      onClick={() => handleDelete(u.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      aria-label="حذف کاربر"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* View / Edit User Modal */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                مشخصات و ویرایش کاربر
              </h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="بستن"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3 flex justify-between">
              <span>نام کاربری: <strong className="font-mono text-slate-800">{editingUser.username}</strong></span>
              <span>
                عضویت:{" "}
                {editingUser.created_at
                  ? new Date(editingUser.created_at).toLocaleDateString("fa-IR")
                  : "—"}
              </span>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">نام و نام خانوادگی</label>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">شماره موبایل</label>
                  <input
                    dir="ltr"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">شماره پروانه</label>
                  <input
                    value={editLicense}
                    onChange={(e) => setEditLicense(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {editingUser.role !== "OWNER" && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-700">نقش کاربری</label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as typeof editRole)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="TECH_PARTNER">شریک فنی</option>
                    <option value="SECRETARY">منشی</option>
                    <option value="INTERN">کارآموز</option>
                  </select>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700">
                  رمز عبور جدید (اختیاری — برای تغییر ندادن خالی بگذارید)
                </label>
                <input
                  type="password"
                  dir="ltr"
                  minLength={6}
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-left"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-medium text-slate-700 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                {savingEdit ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>ذخیره تغییرات</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
