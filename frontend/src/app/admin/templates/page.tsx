"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import {
  api,
  type OwnerRole,
  type WorkflowTemplate,
  type WorkflowTemplateStep,
} from "@/lib/api";

export default function TemplatesPage() {
  const [templates, setTemplates] = useState<WorkflowTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<WorkflowTemplate | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [steps, setSteps] = useState<WorkflowTemplateStep[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getTemplates();
      setTemplates(res.templates || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت قالب‌ها");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  const startNew = () => {
    setEditing(null);
    setName("");
    setDescription("");
    setSteps([
      {
        title: "مرحله اول",
        order_index: 1,
        weight_percent: 100,
        estimated_days: 5,
        is_parallel: false,
        default_owner_role: "OFFICE",
        requires_client_approval: false,
        requires_file: false,
      },
    ]);
    setNotice(null);
    setError(null);
  };

  const startEdit = (tpl: WorkflowTemplate) => {
    setEditing(tpl);
    setName(tpl.name);
    setDescription(tpl.description || "");
    setSteps(tpl.steps.map((s) => ({ ...s })));
    setNotice(null);
    setError(null);
  };

  const addStep = () => {
    setSteps((prev) => [
      ...prev,
      {
        title: "",
        order_index: prev.length + 1,
        weight_percent: 0,
        estimated_days: 3,
        is_parallel: false,
        default_owner_role: "OFFICE",
        requires_client_approval: false,
        requires_file: false,
      },
    ]);
  };

  const updateStep = (idx: number, patch: Partial<WorkflowTemplateStep>) => {
    setSteps((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const removeStep = (idx: number) => {
    setSteps((prev) => prev.filter((_, i) => i !== idx));
  };

  const totalWeight = steps.reduce((acc, s) => acc + (Number(s.weight_percent) || 0), 0);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("نام قالب الزامی است.");
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        is_active: true,
        steps: steps.map((s, idx) => ({ ...s, order_index: idx + 1 })),
      };
      if (editing) {
        await api.updateTemplate(editing.id, payload);
        setNotice("قالب بروزرسانی شد.");
      } else {
        await api.createTemplate(payload);
        setNotice("قالب جدید ساخته شد.");
      }
      await loadTemplates();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ذخیره قالب");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (tpl: WorkflowTemplate) => {
    if (!window.confirm(`آیا از حذف قالب «${tpl.name}» مطمئن هستید؟`)) return;
    try {
      await api.deleteTemplate(tpl.id);
      if (editing?.id === tpl.id) startNew();
      await loadTemplates();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در حذف قالب");
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Templates List */}
      <aside className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4 h-fit">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">قالب‌های موجود</h2>
          <button
            type="button"
            onClick={startNew}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>قالب جدید</span>
          </button>
        </div>

        {loading ? (
          <div className="py-8 flex justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
          </div>
        ) : (
          <div className="space-y-2">
            {templates.map((tpl) => {
              const selected = editing?.id === tpl.id;
              return (
                <div
                  key={tpl.id}
                  onClick={() => startEdit(tpl)}
                  className={`p-3.5 rounded-xl border cursor-pointer transition space-y-1 ${
                    selected
                      ? "border-emerald-500 bg-emerald-50/50"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-bold text-slate-900">{tpl.name}</div>
                    {!tpl.is_system && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(tpl);
                        }}
                        className="text-slate-400 hover:text-red-600"
                        aria-label="حذف قالب"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500">
                    <span>{tpl.steps?.length || 0} مرحله</span>
                    {tpl.is_system && (
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        سیستمی
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </aside>

      {/* Editor */}
      <form
        onSubmit={handleSave}
        className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-lg font-bold text-slate-900">
            {editing ? `ویرایش: ${editing.name}` : "ساخت قالب جدید"}
          </h3>
          <div
            className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full border ${
              totalWeight === 100
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-amber-50 text-amber-800 border-amber-300"
            }`}
          >
            {totalWeight === 100 ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5" />
            )}
            <span>جمع وزن مراحل: {totalWeight}%</span>
          </div>
        </div>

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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">نام قالب</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: طراحی تجاری ۳ طبقه"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">توضیحات</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-800">مراحل قالب</h4>
            <button
              type="button"
              onClick={addStep}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-emerald-300 text-emerald-700 text-xs font-semibold hover:bg-emerald-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>افزودن مرحله</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {steps.map((s, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
              >
                <div className="sm:col-span-5">
                  <input
                    required
                    value={s.title}
                    onChange={(e) => updateStep(idx, { title: e.target.value })}
                    placeholder={`عنوان مرحله ${idx + 1}`}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={s.weight_percent}
                    onChange={(e) => updateStep(idx, { weight_percent: Number(e.target.value) || 0 })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    title="وزن درصدی"
                  />
                </div>
                <div className="sm:col-span-2">
                  <input
                    type="number"
                    min={1}
                    value={s.estimated_days}
                    onChange={(e) => updateStep(idx, { estimated_days: Number(e.target.value) || 1 })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    title="مدت تخمینی (روز)"
                  />
                </div>
                <div className="sm:col-span-2">
                  <select
                    value={s.default_owner_role}
                    onChange={(e) =>
                      updateStep(idx, { default_owner_role: e.target.value as OwnerRole })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  >
                    <option value="OFFICE">دفتر فنی</option>
                    <option value="CLIENT">کارفرما</option>
                    <option value="ORG">سازمان</option>
                    <option value="PARTNER">همکار</option>
                  </select>
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => removeStep(idx)}
                    className="text-slate-400 hover:text-red-600 cursor-pointer"
                    aria-label="حذف مرحله"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{saving ? "در حال ذخیره..." : "ذخیره قالب"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
