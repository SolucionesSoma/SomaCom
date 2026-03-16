import { useEffect, useRef, useState } from "react";
import api from "../api";
import Modal from "../components/Modal";
import { Pencil, Trash2, Plus, Upload, RefreshCw, Search, Filter, ArrowUpDown } from "lucide-react";

const emptyForm = { id: null, name: "", phone: "", notes: "" };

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
    const timer = setTimeout(() => load(1), 300);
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
      setMessage(`Proceso completado: ${res.data.processed || res.data.created || 'OK'}`);
      await load(1);
    } catch {
      setError("No se pudo procesar el archivo.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <section className="divide-y divide-slate-200 dark:divide-slate-800">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Contactos</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{count} total</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => { setForm(emptyForm); setOpenModal(true); }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Nuevo
          </button>
          <button
            type="button"
            onClick={() => triggerUpload("upsert")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            <Upload className="h-4 w-4" />
            Importar
          </button>
          <button
            type="button"
            onClick={() => triggerUpload("replace")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-300 dark:hover:bg-rose-950/50"
          >
            <RefreshCw className="h-4 w-4" />
            Reemplazar
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => onUploadFile(e.target.files?.[0])}
          />
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 px-6 py-4 md:grid-cols-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            placeholder="Buscar por nombre o teléfono..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="relative">
          <Filter className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <select
            className="w-full appearance-none rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            value={hasNotes}
            onChange={(e) => setHasNotes(e.target.value)}
          >
            <option value="all">Todos los contactos</option>
            <option value="true">Con notas</option>
            <option value="false">Sin notas</option>
          </select>
        </div>
        <div className="relative">
          <ArrowUpDown className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <select
            className="w-full appearance-none rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            value={ordering}
            onChange={(e) => setOrdering(e.target.value)}
          >
            <option value="-created_at">Más recientes primero</option>
            <option value="created_at">Más antiguos primero</option>
            <option value="name">Nombre A-Z</option>
            <option value="-name">Nombre Z-A</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-800/50">
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Nombre</th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Teléfono</th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Notas</th>
              <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((c) => (
              <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                <td className="px-6 py-3 text-sm font-medium text-slate-900 dark:text-slate-100">{c.name}</td>
                <td className="px-6 py-3 text-sm text-slate-600 dark:text-slate-300">{c.phone}</td>
                <td className="px-6 py-3 text-sm text-slate-600 dark:text-slate-300">
                  {c.notes ? (
                    <span className="line-clamp-1 max-w-xs" title={c.notes}>{c.notes}</span>
                  ) : (
                    <span className="text-slate-400">-</span>
                  )}
                </td>
                <td className="px-6 py-3 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => { setForm({ id: c.id, name: c.name, phone: c.phone, notes: c.notes || "" }); setOpenModal(true); }}
                      className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(c.id)}
                      className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/30 dark:hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {items.length === 0 && !loading && (
              <tr>
                <td colSpan={4} className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  No hay contactos para mostrar
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between px-6 py-4">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Página {page} de {Math.ceil(count / 20) || 1}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!prev}
            onClick={() => load(page - 1)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Anterior
          </button>
          <button
            type="button"
            disabled={!next}
            onClick={() => load(page + 1)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Siguiente
          </button>
        </div>
      </div>

      {/* Messages */}
      {message && (
        <div className="px-6 pb-4">
          <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
            {message}
          </div>
        </div>
      )}
      {error && (
        <div className="px-6 pb-4">
          <div className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">
            {error}
          </div>
        </div>
      )}

      {/* Modal */}
      <Modal
        open={openModal}
        title={form.id ? "Editar contacto" : "Nuevo contacto"}
        onClose={() => setOpenModal(false)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setOpenModal(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving ? "Guardando..." : "Guardar contacto"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Nombre completo</label>
            <input
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              placeholder="Ej: Juan Pérez"
              value={form.name}
              onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Teléfono (WhatsApp)</label>
            <input
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              placeholder="Ej: 573001234567"
              value={form.phone}
              onChange={(e) => setForm((s) => ({ ...s, phone: e.target.value }))}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Notas (opcional)</label>
            <textarea
              rows={3}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              placeholder="Información adicional..."
              value={form.notes}
              onChange={(e) => setForm((s) => ({ ...s, notes: e.target.value }))}
            />
          </div>
        </div>
      </Modal>
    </section>
  );
}