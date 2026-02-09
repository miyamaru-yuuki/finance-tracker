"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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
} from "../expenses/ui-kit";
import { ExpenseCategory, ValidationError } from "../../lib/api-types";
import {
  createExpenseCategory,
  createFixedExpenseCategory,
  deleteExpenseCategory,
  fetchMe,
  listExpenseCategories,
  updateExpenseCategory,
} from "../../lib/api";

type Errors = ValidationError["errors"] | undefined;

const slugRegex = /^[a-z0-9_]+$/;

export default function CategoriesPage() {
  const router = useRouter();
  const { addToast } = useToast();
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
  const [authChecked, setAuthChecked] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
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
      if (error) throw new Error(error.message ?? "カテゴリの取得に失敗しました");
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
    (async () => {
      const { data, error } = await fetchMe();
      if (error?.status === 401) {
        router.replace("/login");
        return;
      }
      setIsAdmin(Boolean(data?.is_admin));
      setAuthChecked(true);
    })();
  }, [router]);

  useEffect(() => {
    if (!authChecked) return;
    fetchCategories();
  }, [authChecked, fetchCategories]);

  const resetCreateForm = () => {
    setCreateForm({ name: "", slug: "", sort_order: String(categories.length + 1) });
    setCreateErrors({});
  };

  const resetFixedForm = () => {
    setFixedForm({ name: "", slug: "", sort_order: String(categories.length + 1) });
    setFixedErrors({});
  };

  useEffect(() => {
    if (!loading) {
      resetCreateForm();
      resetFixedForm();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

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
      const { data, error } = await createExpenseCategory(payload);
      if (error) {
        if (error.status === 422 && "errors" in error) {
          setCreateErrors(error.errors);
          throw new Error("バリデーションエラー");
        }
        throw new Error(error.message ?? "作成に失敗しました");
      }
      if (data) {
        setCategories((prev) =>
          [...prev, data].sort((a, b) => {
            if (a.sort_order === b.sort_order) return a.name.localeCompare(b.name, "ja");
            return a.sort_order - b.sort_order;
          }),
        );
      }
      resetCreateForm();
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
      const { data, error } = await createFixedExpenseCategory(payload);
      if (error) {
        if (error.status === 422 && "errors" in error) {
          setFixedErrors(error.errors);
          throw new Error("バリデーションエラー");
        }
        throw new Error(error.message ?? "作成に失敗しました");
      }
      if (data) {
        setCategories((prev) =>
          [...prev, data].sort((a, b) => {
            if (a.sort_order === b.sort_order) return a.name.localeCompare(b.name, "ja");
            return a.sort_order - b.sort_order;
          }),
        );
      }
      resetFixedForm();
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
      const { data, error } = await updateExpenseCategory(editing.id, payload);
      if (error) {
        if (error.status === 422 && "errors" in error) {
          setEditErrors(error.errors);
          throw new Error("バリデーションエラー");
        }
        throw new Error(error.message ?? "更新に失敗しました");
      }
      if (data) {
        setCategories((prev) =>
          prev
            .map((c) => (c.id === data.id ? data : c))
            .sort((a, b) => {
              if (a.sort_order === b.sort_order) return a.name.localeCompare(b.name, "ja");
              return a.sort_order - b.sort_order;
            }),
        );
      }
      addToast({ variant: "success", title: "カテゴリを更新しました" });
      setEditOpen(false);
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "更新に失敗しました";
      addToast({ variant: "destructive", title: "エラー", description: message });
    } finally {
      setUpdating(false);
    }
  };

  const handleDelete = async (category: ExpenseCategory) => {
    if (!confirm(`「${category.name}」を削除しますか？\n関連する支出がある場合は削除できません。`)) return;
    try {
      const { error } = await deleteExpenseCategory(category.id);
      if (error) {
        throw new Error(error.message ?? "削除に失敗しました");
      }
      setCategories((prev) => prev.filter((c) => c.id !== category.id));
      addToast({ variant: "success", title: "カテゴリを削除しました" });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : "削除に失敗しました";
      addToast({ variant: "destructive", title: "エラー", description: message });
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">カテゴリ</h1>
        <p className="mt-1 text-sm text-slate-600">支出カテゴリを作成・編集できます。</p>
      </div>

      <form
        onSubmit={handleCreateSubmit}
        className="grid gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm md:grid-cols-2"
      >
        <div className="space-y-2">
          <Label htmlFor="name">名前</Label>
          <Input
            id="name"
            value={createForm.name}
            onChange={(e) => setCreateForm((prev) => ({ ...prev, name: e.target.value }))}
            placeholder="食費"
          />
          {createErrors?.name && <p className="text-sm text-red-600">{createErrors.name[0]}</p>}
        </div>

        <div className="space-y-2">
          <Label htmlFor="slug">スラッグ</Label>
          <Input
            id="slug"
            value={createForm.slug}
            onChange={(e) => setCreateForm((prev) => ({ ...prev, slug: e.target.value }))}
            placeholder="food"
          />
          {createErrors?.slug && <p className="text-sm text-red-600">{createErrors.slug[0]}</p>}
        </div>

        <div className="space-y-2">
          <Label htmlFor="sort_order">並び順 (数字が小さいほど上)</Label>
          <Input
            id="sort_order"
            type="number"
            value={createForm.sort_order}
            onChange={(e) => setCreateForm((prev) => ({ ...prev, sort_order: e.target.value }))}
          />
          {createErrors?.sort_order && <p className="text-sm text-red-600">{createErrors.sort_order[0]}</p>}
        </div>

        <div className="md:col-span-2 flex justify-end">
          <Button type="submit" disabled={saving}>
            {saving ? "保存中..." : "カテゴリを追加"}
          </Button>
        </div>
      </form>

      {isAdmin && (
        <form
          onSubmit={handleFixedCreateSubmit}
          className="grid gap-4 rounded-xl border border-amber-200 bg-amber-50/60 p-6 shadow-sm md:grid-cols-2"
        >
          <div className="md:col-span-2">
            <h2 className="text-lg font-semibold text-slate-900">固定カテゴリを追加</h2>
            <p className="mt-1 text-sm text-slate-600">全ユーザー共通のカテゴリです。</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="fixed-name">名前</Label>
            <Input
              id="fixed-name"
              value={fixedForm.name}
              onChange={(e) => setFixedForm((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="家賃"
            />
            {fixedErrors?.name && <p className="text-sm text-red-600">{fixedErrors.name[0]}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="fixed-slug">スラッグ</Label>
            <Input
              id="fixed-slug"
              value={fixedForm.slug}
              onChange={(e) => setFixedForm((prev) => ({ ...prev, slug: e.target.value }))}
              placeholder="rent"
            />
            {fixedErrors?.slug && <p className="text-sm text-red-600">{fixedErrors.slug[0]}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="fixed-sort-order">並び順 (数字が小さいほど上)</Label>
            <Input
              id="fixed-sort-order"
              type="number"
              value={fixedForm.sort_order}
              onChange={(e) => setFixedForm((prev) => ({ ...prev, sort_order: e.target.value }))}
            />
            {fixedErrors?.sort_order && <p className="text-sm text-red-600">{fixedErrors.sort_order[0]}</p>}
          </div>

          <div className="md:col-span-2 flex justify-end">
            <Button type="submit" disabled={fixedSaving}>
              {fixedSaving ? "保存中..." : "固定カテゴリを追加"}
            </Button>
          </div>
        </form>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">カテゴリ一覧</h2>
          <span className="text-sm text-slate-500">{categories.length} 件</span>
        </div>

        {loading ? (
          <div className="mt-4 space-y-2">
            {[...Array(4)].map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : categories.length === 0 ? (
          <p className="mt-4 text-sm text-slate-600">まだカテゴリがありません。フォームから追加してください。</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-slate-500">名前</TableHead>
                  <TableHead className="text-slate-500">スラッグ</TableHead>
                  <TableHead className="text-slate-500">並び順</TableHead>
                  <TableHead className="text-slate-500">状態</TableHead>
                  <TableHead className="text-slate-500">種別</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {categories.map((category) => (
                  <TableRow key={category.id}>
                    <TableCell className="font-medium">{category.name}</TableCell>
                    <TableCell className="text-slate-600">{category.slug}</TableCell>
                    <TableCell className="text-slate-600">{category.sort_order}</TableCell>
                    <TableCell>
                      {category.is_active ? (
                        <Badge className="bg-emerald-100 text-emerald-800">アクティブ</Badge>
                      ) : (
                        <Badge className="bg-slate-200 text-slate-700">停止中</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {category.is_fixed ? (
                        <Badge className="bg-amber-100 text-amber-800">固定</Badge>
                      ) : (
                        <Badge className="bg-slate-100 text-slate-700">個人</Badge>
                      )}
                    </TableCell>
                    <TableCell className="flex justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEdit(category)}
                        disabled={!category.can_update}
                      >
                        編集
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-red-600"
                        onClick={() => handleDelete(category)}
                        disabled={!category.can_delete}
                      >
                        削除
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogHeader>
          <DialogTitle>カテゴリを編集</DialogTitle>
          <DialogDescription>名前・スラッグ・並び順を変更できます。</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleUpdate} className="mt-4 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-name">名前</Label>
            <Input
              id="edit-name"
              value={editForm.name}
              onChange={(e) => setEditForm((prev) => ({ ...prev, name: e.target.value }))}
            />
            {editErrors?.name && <p className="text-sm text-red-600">{editErrors.name[0]}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-slug">スラッグ</Label>
            <Input
              id="edit-slug"
              value={editForm.slug}
              onChange={(e) => setEditForm((prev) => ({ ...prev, slug: e.target.value }))}
            />
            {editErrors?.slug && <p className="text-sm text-red-600">{editErrors.slug[0]}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-sort">並び順</Label>
            <Input
              id="edit-sort"
              type="number"
              value={editForm.sort_order}
              onChange={(e) => setEditForm((prev) => ({ ...prev, sort_order: e.target.value }))}
            />
            {editErrors?.sort_order && <p className="text-sm text-red-600">{editErrors.sort_order[0]}</p>}
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              id="edit-active"
              type="checkbox"
              checked={editForm.is_active}
              onChange={(e) => setEditForm((prev) => ({ ...prev, is_active: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600"
            />
            <Label htmlFor="edit-active" className="cursor-pointer">
              アクティブにする
            </Label>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
              キャンセル
            </Button>
            <Button type="submit" disabled={updating}>
              {updating ? "更新中..." : "保存"}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>
    </div>
  );
}
