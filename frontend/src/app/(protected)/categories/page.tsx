"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Badge,
  Button,
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  useToast,
} from "@/components/ui-kit";
import { ExpenseCategory, ValidationError } from "../../../lib/api-types";
import {
  createExpenseCategory,
  createFixedExpenseCategory,
  deleteExpenseCategory,
  listExpenseCategories,
  updateExpenseCategory,
} from "../../../lib/api";
import { useAuth } from "../../../components/auth/AuthProvider";

type Errors = ValidationError["errors"] | undefined;

const slugRegex = /^[a-z0-9_]+$/;
const getApiErrorMessage = (error: unknown, fallback: string) =>
  error && typeof error === "object" && "message" in error && typeof error.message === "string"
    ? error.message
    : fallback;

export default function CategoriesPage() {
  const { addToast } = useToast();
  const { is_admin } = useAuth();
  const isAdmin = Boolean(is_admin);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [createErrors, setCreateErrors] = useState<Errors>({});
  const [editErrors, setEditErrors] = useState<Errors>({});
  const [editing, setEditing] = useState<ExpenseCategory | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: "",
    slug: "",
    sort_order: "",
  });
  const [editForm, setEditForm] = useState({
    name: "",
    slug: "",
    sort_order: "",
    is_active: true,
  });
  const [fixedSaving, setFixedSaving] = useState(false);
  const [fixedErrors, setFixedErrors] = useState<Errors>({});
  const [fixedForm, setFixedForm] = useState({
    name: "",
    slug: "",
    sort_order: "",
  });

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await listExpenseCategories();
      if (error) throw new Error(getApiErrorMessage(error, "カテゴリの取得に失敗しました"));
      const sorted = (data ?? []).slice().sort((a, b) => {
        if (a.sort_order === b.sort_order) return a.name.localeCompare(b.name, "ja");
        return a.sort_order - b.sort_order;
      });
      setCategories(sorted);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "カテゴリの取得に失敗しました";
      addToast({ variant: "destructive", title: "取得エラー", description: message });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    void fetchCategories();
  }, [fetchCategories]);

  useEffect(() => {
    if (loading) return;

    const nextSortOrder = String(categories.length + 1);

    setCreateForm((prev) => (prev.sort_order ? prev : { ...prev, sort_order: nextSortOrder }));
    setFixedForm((prev) => (prev.sort_order ? prev : { ...prev, sort_order: nextSortOrder }));
  }, [loading, categories.length]);

  const validateCategory = (form: typeof createForm) => {
    const errors: Record<string, string[]> = {};
    if (!form.name) errors.name = ["必須項目です"];
    if (form.name && form.name.length > 50) errors.name = ["50文字以内で入力してください"];
    if (!form.slug) errors.slug = ["必須項目です"];
    if (form.slug && !slugRegex.test(form.slug)) errors.slug = ["英数字と_のみ利用できます"];
    if (form.slug && form.slug.length > 50) errors.slug = ["50文字以内で入力してください"];
    if (form.sort_order === "") errors.sort_order = ["必須項目です"];
    const sortNum = Number(form.sort_order);
    if (form.sort_order !== "" && (Number.isNaN(sortNum) || !Number.isInteger(sortNum))) {
      errors.sort_order = ["整数で入力してください"];
    }
    return errors;
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateCategory(createForm);
    setCreateErrors(errors);
    if (Object.keys(errors).length > 0) {
      addToast({ variant: "destructive", title: "入力エラー", description: "必須項目を確認してください" });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: createForm.name,
        slug: createForm.slug,
        sort_order: Number(createForm.sort_order),
        is_active: true,
      };
      const { data, error, sessionExpired } = await createExpenseCategory(payload);
      if (sessionExpired) return;
      if (error) {
        if (error.status === 422 && "errors" in error) {
          setCreateErrors(error.errors);
          throw new Error("バリデーションエラー");
        }
        throw new Error(getApiErrorMessage(error, "作成に失敗しました"));
      }
      if (data) {
        setCategories((prev) => {
          const nextCategories = [...prev, data].sort((a, b) => {
            if (a.sort_order === b.sort_order) return a.name.localeCompare(b.name, "ja");
            return a.sort_order - b.sort_order;
          });
          setCreateForm({ name: "", slug: "", sort_order: String(nextCategories.length + 1) });
          setCreateErrors({});
          return nextCategories;
        });
      }
      addToast({ variant: "success", title: "カテゴリを作成しました" });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "作成に失敗しました";
      addToast({ variant: "destructive", title: "エラー", description: message });
    } finally {
      setSaving(false);
    }
  };

  const handleFixedCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateCategory(fixedForm);
    setFixedErrors(errors);
    if (Object.keys(errors).length > 0) {
      addToast({ variant: "destructive", title: "入力エラー", description: "必須項目を確認してください" });
      return;
    }
    setFixedSaving(true);
    try {
      const payload = {
        name: fixedForm.name,
        slug: fixedForm.slug,
        sort_order: Number(fixedForm.sort_order),
        is_active: true,
      };
      const { data, error, sessionExpired } = await createFixedExpenseCategory(payload);
      if (sessionExpired) return;
      if (error) {
        if (error.status === 422 && "errors" in error) {
          setFixedErrors(error.errors);
          throw new Error("バリデーションエラー");
        }
        throw new Error(getApiErrorMessage(error, "作成に失敗しました"));
      }
      if (data) {
        setCategories((prev) => {
          const nextCategories = [...prev, data].sort((a, b) => {
            if (a.sort_order === b.sort_order) return a.name.localeCompare(b.name, "ja");
            return a.sort_order - b.sort_order;
          });
          setFixedForm({ name: "", slug: "", sort_order: String(nextCategories.length + 1) });
          setFixedErrors({});
          return nextCategories;
        });
      }
      addToast({ variant: "success", title: "固定カテゴリを作成しました" });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "作成に失敗しました";
      addToast({ variant: "destructive", title: "エラー", description: message });
    } finally {
      setFixedSaving(false);
    }
  };

  const openEdit = (category: ExpenseCategory) => {
    setEditing(category);
    setEditForm({
      name: category.name ?? "",
      slug: category.slug ?? "",
      sort_order: String(category.sort_order ?? ""),
      is_active: category.is_active ?? true,
    });
    setEditErrors({});
    setEditOpen(true);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const errors = validateCategory(editForm);
    setEditErrors(errors);
    if (Object.keys(errors).length > 0) {
      addToast({ variant: "destructive", title: "入力エラー", description: "必須項目を確認してください" });
      return;
    }
    setUpdating(true);
    try {
      const payload = {
        name: editForm.name,
        slug: editForm.slug,
        sort_order: Number(editForm.sort_order),
        is_active: editForm.is_active,
      };
      const { data, error, sessionExpired } = await updateExpenseCategory(editing.id, payload);
      if (sessionExpired) return;
      if (error) {
        if (error.status === 422 && "errors" in error) {
          setEditErrors(error.errors);
          throw new Error("バリデーションエラー");
        }
        throw new Error(getApiErrorMessage(error, "更新に失敗しました"));
      }
      if (data) {
        setCategories((prev) =>
          prev
            .map((category) => (category.id === data.id ? data : category))
            .sort((a, b) => {
              if (a.sort_order === b.sort_order) return a.name.localeCompare(b.name, "ja");
              return a.sort_order - b.sort_order;
            }),
        );
      }
      setEditOpen(false);
      setEditing(null);
      addToast({ variant: "success", title: "カテゴリを更新しました" });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "更新に失敗しました";
      addToast({ variant: "destructive", title: "エラー", description: message });
    } finally {
      setUpdating(false);
    }
  };

  const handleDelete = async (category: ExpenseCategory) => {
    if (!window.confirm(`「${category.name}」を削除しますか？`)) return;
    const { error, sessionExpired } = await deleteExpenseCategory(category.id);
    if (sessionExpired) return;
    if (error) {
      addToast({ variant: "destructive", title: "削除エラー", description: getApiErrorMessage(error, "削除に失敗しました") });
      return;
    }
    setCategories((prev) => prev.filter((item) => item.id !== category.id));
    addToast({ variant: "success", title: "カテゴリを削除しました" });
  };

  const errorMessage = (errors: Errors, key: string) => errors?.[key]?.[0];

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Categories</p>
        <h1 className="text-3xl font-semibold text-slate-900">カテゴリ管理</h1>
        <p className="text-sm text-slate-600">支出カテゴリの追加、編集、無効化を行えます。</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[0.9fr,1.1fr]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="space-y-1 border-b border-slate-100 pb-4">
              <h2 className="text-xl font-semibold text-slate-900">個人カテゴリを追加</h2>
              <p className="text-sm text-slate-500">自分用のカテゴリを作成します。</p>
            </div>
            <form className="mt-5 space-y-4" onSubmit={handleCreateSubmit}>
              <Label className="space-y-2">
                <span className="text-sm font-medium text-slate-800">名前</span>
                <Input value={createForm.name} onChange={(e) => setCreateForm((prev) => ({ ...prev, name: e.target.value }))} />
                {errorMessage(createErrors, "name") && <p className="text-sm text-rose-600">{errorMessage(createErrors, "name")}</p>}
              </Label>
              <Label className="space-y-2">
                <span className="text-sm font-medium text-slate-800">Slug</span>
                <Input value={createForm.slug} onChange={(e) => setCreateForm((prev) => ({ ...prev, slug: e.target.value }))} />
                {errorMessage(createErrors, "slug") && <p className="text-sm text-rose-600">{errorMessage(createErrors, "slug")}</p>}
              </Label>
              <Label className="space-y-2">
                <span className="text-sm font-medium text-slate-800">表示順</span>
                <Input value={createForm.sort_order} onChange={(e) => setCreateForm((prev) => ({ ...prev, sort_order: e.target.value }))} />
                {errorMessage(createErrors, "sort_order") && <p className="text-sm text-rose-600">{errorMessage(createErrors, "sort_order")}</p>}
              </Label>
              <Button type="submit" disabled={saving}>{saving ? "保存中..." : "追加する"}</Button>
            </form>
          </section>

          {isAdmin && (
            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 shadow-sm">
              <div className="space-y-1 border-b border-amber-100 pb-4">
                <h2 className="text-xl font-semibold text-amber-900">固定カテゴリを追加</h2>
                <p className="text-sm text-amber-700">全ユーザー向けのカテゴリを管理者として追加します。</p>
              </div>
              <form className="mt-5 space-y-4" onSubmit={handleFixedCreateSubmit}>
                <Label className="space-y-2">
                  <span className="text-sm font-medium text-slate-800">名前</span>
                  <Input value={fixedForm.name} onChange={(e) => setFixedForm((prev) => ({ ...prev, name: e.target.value }))} />
                  {errorMessage(fixedErrors, "name") && <p className="text-sm text-rose-600">{errorMessage(fixedErrors, "name")}</p>}
                </Label>
                <Label className="space-y-2">
                  <span className="text-sm font-medium text-slate-800">Slug</span>
                  <Input value={fixedForm.slug} onChange={(e) => setFixedForm((prev) => ({ ...prev, slug: e.target.value }))} />
                  {errorMessage(fixedErrors, "slug") && <p className="text-sm text-rose-600">{errorMessage(fixedErrors, "slug")}</p>}
                </Label>
                <Label className="space-y-2">
                  <span className="text-sm font-medium text-slate-800">表示順</span>
                  <Input value={fixedForm.sort_order} onChange={(e) => setFixedForm((prev) => ({ ...prev, sort_order: e.target.value }))} />
                  {errorMessage(fixedErrors, "sort_order") && <p className="text-sm text-rose-600">{errorMessage(fixedErrors, "sort_order")}</p>}
                </Label>
                <Button type="submit" disabled={fixedSaving}>{fixedSaving ? "保存中..." : "固定カテゴリを追加"}</Button>
              </form>
            </section>
          )}
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="space-y-1">
              <h2 className="text-xl font-semibold text-slate-900">カテゴリ一覧</h2>
              <p className="text-sm text-slate-500">登録済みカテゴリを編集・削除できます。</p>
            </div>
            <Badge className="bg-slate-100 text-slate-700">{categories.length} 件</Badge>
          </div>

          <div className="mt-4 rounded-xl border border-slate-200">
            <div className="overflow-x-auto overflow-y-visible">
              <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>名前</TableHead>
                  <TableHead>Slug</TableHead>
                  <TableHead className="text-right">順序</TableHead>
                  <TableHead>状態</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  Array.from({ length: 4 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={5}>
                        <Skeleton className="h-10 w-full" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : categories.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-10 text-center text-sm text-slate-500">
                      カテゴリがありません
                    </TableCell>
                  </TableRow>
                ) : (
                  categories.map((category) => (
                    <TableRow key={category.id}>
                      <TableCell className="font-medium text-slate-800">{category.name}</TableCell>
                      <TableCell className="text-slate-600">{category.slug}</TableCell>
                      <TableCell className="text-right">{category.sort_order}</TableCell>
                      <TableCell>
                        <Badge className={category.is_active ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-700"}>
                          {category.is_active ? "有効" : "無効"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button variant="outline" onClick={() => openEdit(category)}>編集</Button>
                          <Button variant="outline" onClick={() => handleDelete(category)}>削除</Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
              </Table>
            </div>
          </div>
        </section>
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogHeader>
          <DialogTitle>カテゴリを編集</DialogTitle>
          <DialogDescription>カテゴリ情報を更新します。</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={handleUpdate}>
          <Label className="space-y-2">
            <span className="text-sm font-medium text-slate-800">名前</span>
            <Input value={editForm.name} onChange={(e) => setEditForm((prev) => ({ ...prev, name: e.target.value }))} />
            {errorMessage(editErrors, "name") && <p className="text-sm text-rose-600">{errorMessage(editErrors, "name")}</p>}
          </Label>
          <Label className="space-y-2">
            <span className="text-sm font-medium text-slate-800">Slug</span>
            <Input value={editForm.slug} onChange={(e) => setEditForm((prev) => ({ ...prev, slug: e.target.value }))} />
            {errorMessage(editErrors, "slug") && <p className="text-sm text-rose-600">{errorMessage(editErrors, "slug")}</p>}
          </Label>
          <Label className="space-y-2">
            <span className="text-sm font-medium text-slate-800">表示順</span>
            <Input value={editForm.sort_order} onChange={(e) => setEditForm((prev) => ({ ...prev, sort_order: e.target.value }))} />
            {errorMessage(editErrors, "sort_order") && <p className="text-sm text-rose-600">{errorMessage(editErrors, "sort_order")}</p>}
          </Label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={editForm.is_active}
              onChange={(e) => setEditForm((prev) => ({ ...prev, is_active: e.target.checked }))}
            />
            有効にする
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>キャンセル</Button>
            <Button type="submit" disabled={updating}>{updating ? "更新中..." : "更新する"}</Button>
          </DialogFooter>
        </form>
      </Dialog>
    </div>
  );
}
