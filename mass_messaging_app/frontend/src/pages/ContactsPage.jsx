import { useEffect, useRef, useState } from "react";
import api from "../api";
import Modal from "../components/Modal";

const emptyForm = { id: null, name: "", phone: "", notes: "" };

function IconButton({ label, onClick, children, variant = "default" }) {
  const classes =
    variant === "danger"
      ? "border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-700 dark:text-rose-300 dark:hover:bg-rose-950/30"
      : "border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800";

  return (
    <button type="button" onClick={onClick} className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm ${classes}`}>
      {children}
      <span>{label}</span>
    </button>
  );
}

export default function ContactsPage() {
  const [items, setItems] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [next, setNext] = useState(null);
  const [prev, setPrev] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [openModal, setOpenModal] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [hasNotes, setHasNotes] = useState("all");
  const [ordering, setOrdering] = useState("-created_at");

  const [uploadMode, setUploadMode] = useState("upsert");
  const uploadModeRef = useRef("upsert");
  const fileRef = useRef(null);

  const load = async (targetPage = 1) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      params.set("page", String(targetPage));
      if (search.trim()) params.set("search", search.trim());
      if (hasNotes !== "all") params.set("has_notes", hasNotes);
      params.set("ordering", ordering);
      const res = await api.get(`/contacts/?${params.toString()}`);
      setItems(res.data.results || []);
      setCount(res.data.count || 0);
      setNext(res.data.next);
      setPrev(res.data.previous);
      setPage(targetPage);
    } catch {
      setError("No se pudieron cargar los contactos.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(1);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      load(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, hasNotes, ordering]);

  const onSave = async () => {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      if (form.id) {
        await api.put(`/contacts/${form.id}/`, {
          name: form.name,
          phone: form.phone,
          notes: form.notes,
        });
        setMessage("Contacto actualizado.");
      } else {
        await api.post("/contacts/", {
          name: form.name,
          phone: form.phone,
          notes: form.notes,
        });
        setMessage("Contacto creado.");
      }
      setOpenModal(false);
      setForm(emptyForm);
      await load(page);
    } catch (err) {
      setError(err?.response?.data?.detail || "No se pudo guardar el contacto.");
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async (id) => {
    if (!window.confirm("¿Eliminar contacto?")) return;
    try {
      await api.delete(`/contacts/${id}/`);
      setMessage("Contacto eliminado.");
      await load(page);
    } catch {
      setError("No se pudo eliminar el contacto.");
    }
  };

  const triggerUpload = (mode) => {
    uploadModeRef.current = mode;
    setUploadMode(mode);
    fileRef.current?.click();
  };

  const onUploadFile = async (file) => {
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    const mode = uploadModeRef.current || uploadMode;
    const endpoint = mode === "replace" ? "/contacts/upload-replace/" : "/contacts/upload-upsert/";

    try {
      const res = await api.post(endpoint, formData, { headers: { "Content-Type": "multipart/form-data" } });
      setMessage(`Proceso completado: ${JSON.stringify(res.data)}`);
      await load(1);
    } catch {
      setError("No se pudo procesar el archivo.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <section className="mx-auto mt-6 max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Contactos</h2>
          <div className="flex flex-wrap gap-2">
            <IconButton label="Añadir" onClick={() => { setForm(emptyForm); setOpenModal(true); }}>
              <span>➕</span>
            </IconButton>
            <IconButton label="Carga masiva" onClick={() => triggerUpload("upsert")}>
              <span>📥</span>
            </IconButton>
            <IconButton label="Cambio total BD" onClick={() => triggerUpload("replace")} variant="danger">
              <span>🧨</span>
            </IconButton>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xlsm,.xltx,.xltm"
              className="hidden"
              onChange={(e) => onUploadFile(e.target.files?.[0])}
            />
          </div>
        </div>

        <div className="mb-4 grid grid-cols-1 gap-2 md:grid-cols-3">
          <input
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            placeholder="Buscar por nombre o teléfono"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            value={hasNotes}
            onChange={(e) => setHasNotes(e.target.value)}
          >
            <option value="all">Todas las notas</option>
            <option value="true">Con notas</option>
            <option value="false">Sin notas</option>
          </select>
          <select
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            value={ordering}
            onChange={(e) => setOrdering(e.target.value)}
          >
            <option value="-created_at">Más recientes</option>
            <option value="created_at">Más antiguos</option>
            <option value="name">Nombre A-Z</option>
            <option value="-name">Nombre Z-A</option>
          </select>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
            <thead className="bg-slate-50 dark:bg-slate-800/50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">Nombre</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">Teléfono</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">Notas</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-200">{c.name}</td>
                  <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-200">{c.phone}</td>
                  <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-200">{c.notes || "-"}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-2">
                      <button
                        type="button"
                        className="rounded-lg border border-slate-300 px-3 py-1 text-xs text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        onClick={() => {
                          setForm({ id: c.id, name: c.name, phone: c.phone, notes: c.notes || "" });
                          setOpenModal(true);
                        }}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="rounded-lg border border-rose-300 px-3 py-1 text-xs text-rose-700 hover:bg-rose-50 dark:border-rose-700 dark:text-rose-300 dark:hover:bg-rose-950/30"
                        onClick={() => onDelete(c.id)}
                      >
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {items.length === 0 && !loading ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    Sin contactos.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-500 dark:text-slate-400">Total: {count}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!prev}
              onClick={() => load(page - 1)}
              className="rounded-lg border border-slate-300 px-3 py-1 text-sm text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"
            >
              Anterior
            </button>
            <span className="text-sm text-slate-600 dark:text-slate-300">Página {page}</span>
            <button
              type="button"
              disabled={!next}
              onClick={() => load(page + 1)}
              className="rounded-lg border border-slate-300 px-3 py-1 text-sm text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"
            >
              Siguiente
            </button>
          </div>
        </div>

        {message ? <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">{message}</p> : null}
        {error ? <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{error}</p> : null}
      </div>

      <Modal
        open={openModal}
        title={form.id ? "Editar contacto" : "Nuevo contacto"}
        onClose={() => setOpenModal(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setOpenModal(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {saving ? "Guardando..." : "Guardar"}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3">
          <input
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            placeholder="Nombre"
            value={form.name}
            onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
          />
          <input
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            placeholder="Teléfono"
            value={form.phone}
            onChange={(e) => setForm((s) => ({ ...s, phone: e.target.value }))}
          />
          <textarea
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            placeholder="Notas"
            value={form.notes}
            onChange={(e) => setForm((s) => ({ ...s, notes: e.target.value }))}
          />
        </div>
      </Modal>
    </section>
  );
}
