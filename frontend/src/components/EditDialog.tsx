import { useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import type { Book } from "../api/types";
import { BookCover } from "./BookCover";
import { Button, Input, Modal, useToast } from "./ui";

export function EditDialog({ book, onClose, onSaved }: { book: Book; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author ?? "");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [reset, setReset] = useState(false);
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <Modal
      open
      onClose={() => !busy && onClose()}
      title="编辑书籍信息"
      footer={
        <>
          <Button disabled={busy} onClick={onClose}>取消</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!title.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                const data = new FormData();
                data.set("title", title.trim());
                data.set("author", author.trim());
                if (file) data.set("cover", file);
                if (reset) data.set("reset_cover", "true");
                await api.editDetails(book.id, data);
                toast("已保存");
                onSaved();
                onClose();
              } catch (e) {
                toast((e as Error).message, "error");
              } finally {
                setBusy(false);
              }
            }}
          >
            保存
          </Button>
        </>
      }
    >
      <fieldset disabled={busy} className="max-h-[60dvh] min-w-0 overflow-y-auto">
        <div className="mb-4 flex items-center gap-4 rounded-lg bg-surface-2 p-3">
          {file && preview ? (
            <img className="aspect-[3/4] w-24 shrink-0 rounded-md object-contain" alt="新封面预览"
              src={preview} onError={() => { setFile(null); toast("无法读取图片，请重新选择", "error"); }} />
          ) : (
            <BookCover book={book} className="w-24 shrink-0" />
          )}
          <div className="min-w-0">
            <input hidden type="file" ref={input} aria-label="上传封面" accept="image/jpeg,image/png,image/webp"
              onChange={(event) => {
                const next = event.target.files?.[0];
                event.target.value = "";
                if (!next) return;
                if (!["image/jpeg", "image/png", "image/webp"].includes(next.type) || next.size > 5 * 1024 * 1024) {
                  toast("请选择不超过 5 MB 的 JPG、PNG 或 WebP 图片", "error");
                  return;
                }
                setPreview("");
                setFile(next);
                setReset(false);
              }} />
            <Button size="sm" onClick={() => input.current?.click()}>更换封面</Button>
            <p className="mt-2 text-xs text-muted">JPG、PNG 或 WebP，最大 5 MB</p>
            {reset && <p className="mt-2 text-xs text-accent">保存后恢复原封面，无原图时显示书名。</p>}
            {(file || reset || book.cover_version) && (
              <button className="mt-2 text-sm text-accent hover:underline" onClick={() => {
                setReset(!file && !reset);
                setFile(null);
              }}>{file || reset ? "撤销更改" : "恢复原封面"}</button>
            )}
          </div>
        </div>
      <label className="mb-1 block text-sm" htmlFor="t">书名</label>
      <Input maxLength={500} id="t" value={title} onChange={(e) => setTitle(e.target.value)} />
      <label className="mt-3 mb-1 block text-sm" htmlFor="a">作者</label>
      <Input maxLength={500} id="a" value={author} onChange={(e) => setAuthor(e.target.value)} />
      </fieldset>
    </Modal>
  );
}
