import { useEffect, useMemo, useState } from "react";
import api from "../api";
import Modal from "../components/Modal";
import { Pencil, Trash2, Plus, Search, Filter, Calendar, Image as ImageIcon, Users, Check } from "lucide-react";

const emptyCampaign = {
  id: null,
  title: "",
  text: "",
  link: "",
  start_at: "",
  end_at: "",
  send_to_all: true,
  is_active: true,
  image: null,
  image_url: "",
  selected_contact_ids: [],
};

function toLocalDateTime(value) {
  if (!value) return "";
  const d = new Date(value);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function StatusBadge({ status }) {
  const styles = {
    scheduled: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
    completed: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
    failed: "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300",
    draft: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[status] || styles.draft}`}>
      {status}
    </span>
  );
}

export default function CampaignsPage() {
  const [items, setItems] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [next, setNext] = useState(null);
  const [prev, setPrev] = useState(null);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [activeFilter, setActiveFilter] = useState("all");

  const [openModal, setOpenModal] = useState(false);
  const [form, setForm] = useState(emptyCampaign);
  const [saving, setSaving] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");

  const [contacts, setContacts] = useState([]);
  const [contactsSearch, setContactsSearch] = useState("");

  const load = async (targetPage = 1) => {
    setError("");
    try {
      const params = new URLSearchParams();
      params.set("page", String(targetPage));
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (activeFilter !== "all") params.set("is_active", activeFilter);
      const res = await api.get(`/campaigns/?${params.toString()}`);
      setItems(res.data.results || []);
      setCount(res.data.count || 0);
      setNext(res.data.next);
      setPrev(res.data.previous);
      setPage(targetPage);
    } catch {
      setError("No se pudieron cargar campañas.");
    }
  };

  const loadContacts = async (query = "") => {
    try {
      const params = new URLSearchParams();
      params.set("page_size", "200");
      if (query.trim()) params.set("search", query.trim());
      const res = await api.get(`/contacts/?${params.toString()}`);
      setContacts(res.data.results || []);
    } catch {
      setContacts([]);
    }
  };

  useEffect(() => {
    load(1);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => load(1), 300);
    return () => clearTimeout(timer);
  }, [search, statusFilter, activeFilter]);

  useEffect(() => {
    if (!openModal || form.send_to_all) return;
    const timer = setTimeout(() => loadContacts(contactsSearch), 250);
    return () => clearTimeout(timer);
  }, [openModal, form.send_to_all, contactsSearch]);

  const selectedCount = useMemo(() => form.selected_contact_ids.length, [form.selected_contact_ids]);

  const buildFormData = () => {
    const fd = new FormData();
    fd.append("title", form.title);
    fd.append("text", form.text || "");
    fd.append("link", form.link || "");
    fd.append("start_at", new Date(form.start_at).toISOString());
    fd.append("end_at", new Date(form.end_at).toISOString());
    fd.append("send_to_all", form.send_to_all ? "true" : "false");
    fd.append("is_active", form.is_active ? "true" : "false");

    if (!form.send_to_all) {
      form.selected_contact_ids.forEach((id) => fd.append("contact_ids", String(id)));
    }

    if (form.image) fd.append("image", form.image);
    return fd;
  };

  const onSave = async () => {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const payload = buildFormData();
      if (form.id) {
        await api.patch(`/campaigns/${form.id}/`, payload, { headers: { "Content-Type": "multipart/form-data" } });
        setMessage("Campaña actualizada.");
      } else {
        await api.post("/campaigns/", payload, { headers: { "Content-Type": "multipart/form-data" } });
        setMessage("Campaña creada.");
      }
      setOpenModal(false);
      setForm(emptyCampaign);
      setPreviewUrl("");
      await load(page);
    } catch (err) {
      setError(err?.response?.data?.detail || "No se pudo guardar la campaña.");
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async (id) => {
    if (!window.confirm("¿Eliminar campaña?")) return;
    try {
      await api.delete(`/campaigns/${id}/`);
      setMessage("Campaña eliminada.");
      await load(page);
    } catch {
      setError("No se pudo eliminar la campaña.");
    }
  };

  const onToggleActive = async (item) => {
    try {
      await api.post(`/campaigns/${item.id}/set-active/`, { is_active: !item.is_active });
      await load(page);
    } catch {
      setError("No se pudo cambiar el estado de la campaña.");
    }
  };

  const openCreate = () => {
    setForm(emptyCampaign);
    setPreviewUrl("");
    setContactsSearch("");
    setOpenModal(true);
  };

  const openEdit = (item) => {
    const ids = Array.from(new Set((item.dispatches || []).map((d) => d.contact).filter(Boolean)));
    setForm({
      id: item.id,
      title: item.title,
      text: item.text || "",
      link: item.link || "",
      start_at: toLocalDateTime(item.start_at),
      end_at: toLocalDateTime(item.end_at),
      send_to_all: item.send_to_all,
      is_active: item.is_active,
      image: null,
      image_url: item.image || "",
      selected_contact_ids: ids,
    });
    setPreviewUrl(item.image || "");
    setContactsSearch("");
    setOpenModal(true);
    if (!item.send_to_all) {
      loadContacts("");
    }
  };

  const onImageChange = (file) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setForm((s) => ({ ...s, image: file }));
  };

  const selectAllContacts = () => {
    setForm((s) => ({ ...s, selected_contact_ids: contacts.map((c) => c.id) }));
  };

  const deselectAllContacts = () => {
    setForm((s) => ({ ...s, selected_contact_ids: [] }));
  };

  const toggleContact = (id, checked) => {
    setForm((s) => {
      const set = new Set(s.selected_contact_ids);
      if (checked) set.add(id);
      else set.delete(id);
      return { ...s, selected_contact_ids: Array.from(set) };
    });
  };

  return (
    <section className="divide-y divide-slate-200 dark:divide-slate-800">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Campañas</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{count} total</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Nueva campaña
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 px-6 py-4 md:grid-cols-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            placeholder="Buscar por título o texto..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="relative">
          <Filter className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <select
            className="w-full appearance-none rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">Todos los estados</option>
            <option value="scheduled">Programadas</option>
            <option value="completed">Completadas</option>
            <option value="failed">Fallidas</option>
            <option value="draft">Borradores</option>
          </select>
        </div>
        <div className="relative">
          <Check className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <select
            className="w-full appearance-none rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value)}
          >
            <option value="all">Activas e inactivas</option>
            <option value="true">Solo activas</option>
            <option value="false">Solo inactivas</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-800/50">
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Título</th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Estado</th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Activa</th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Período</th>
              <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((item) => (
              <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                <td className="px-6 py-4">
                  <div className="font-medium text-slate-900 dark:text-slate-100">{item.title}</div>
                  {item.text && (
                    <div className="mt-1 line-clamp-1 text-sm text-slate-500 dark:text-slate-400">{item.text}</div>
                  )}
                </td>
                <td className="px-6 py-4">
                  <StatusBadge status={item.status} />
                </td>
                <td className="px-6 py-4">
                  <button
                    type="button"
                    onClick={() => onToggleActive(item)}
                    className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                      item.is_active ? "bg-indigo-600" : "bg-slate-300 dark:bg-slate-600"
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                        item.is_active ? "translate-x-4.5" : "translate-x-1"
                      }`}
                    />
                  </button>
                </td>
                <td className="px-6 py-4 text-sm text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    <span>
                      {new Date(item.start_at).toLocaleDateString()} - {new Date(item.end_at).toLocaleDateString()}
                    </span>
                  </div>
                </td>
                <td className="px-6 py-4 text-right">
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-slate-400 dark:hover:bg-rose-950/30 dark:hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  No hay campañas para mostrar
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
        title={form.id ? "Editar campaña" : "Nueva campaña"}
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
              {saving ? "Guardando..." : "Guardar campaña"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Título</label>
              <input
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                placeholder="Nombre de la campaña"
                value={form.title}
                onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))}
              />
            </div>
            
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Mensaje</label>
              <textarea
                rows={3}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                placeholder="Texto del mensaje..."
                value={form.text}
                onChange={(e) => setForm((s) => ({ ...s, text: e.target.value }))}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Link (opcional)</label>
              <input
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                placeholder="https://ejemplo.com"
                value={form.link}
                onChange={(e) => setForm((s) => ({ ...s, link: e.target.value }))}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Inicio</label>
              <input
                type="datetime-local"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                value={form.start_at}
                onChange={(e) => setForm((s) => ({ ...s, start_at: e.target.value }))}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Fin</label>
              <input
                type="datetime-local"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                value={form.end_at}
                onChange={(e) => setForm((s) => ({ ...s, end_at: e.target.value }))}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">Imagen</label>
              <div className="flex items-center gap-3">
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                  <ImageIcon className="h-4 w-4" />
                  <span>Seleccionar archivo</span>
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => onImageChange(e.target.files?.[0])} />
                </label>
                {previewUrl && <span className="text-sm text-slate-500">Imagen seleccionada</span>}
              </div>
              {previewUrl && (
                <img src={previewUrl} alt="Preview" className="mt-3 max-h-40 rounded-lg border border-slate-200 object-cover dark:border-slate-700" />
              )}
            </div>

            <div className="flex items-center gap-6 sm:col-span-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.send_to_all}
                  onChange={(e) => setForm((s) => ({ ...s, send_to_all: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-700"
                />
                <span className="text-sm text-slate-700 dark:text-slate-300">Enviar a todos los contactos</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm((s) => ({ ...s, is_active: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-700"
                />
                <span className="text-sm text-slate-700 dark:text-slate-300">Campaña activa</span>
              </label>
            </div>

            {!form.send_to_all && (
              <div className="sm:col-span-2 rounded-lg border border-slate-200 p-4 dark:border-slate-700">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-slate-400" />
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Seleccionar contactos</span>
                    <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300">
                      {selectedCount}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={selectAllContacts} className="text-xs font-medium text-indigo-600 hover:text-indigo-500">Todos</button>
                    <span className="text-slate-300">|</span>
                    <button type="button" onClick={deselectAllContacts} className="text-xs font-medium text-slate-500 hover:text-slate-400">Ninguno</button>
                  </div>
                </div>
                <input
                  className="mb-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  placeholder="Buscar contactos..."
                  value={contactsSearch}
                  onChange={(e) => setContactsSearch(e.target.value)}
                />
                <div className="max-h-48 space-y-1 overflow-auto rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                  {contacts.map((c) => (
                    <label key={c.id} className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800">
                      <input
                        type="checkbox"
                        checked={form.selected_contact_ids.includes(c.id)}
                        onChange={(e) => toggleContact(c.id, e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-700"
                      />
                      <div>
                        <div className="text-sm font-medium text-slate-700 dark:text-slate-200">{c.name}</div>
                        <div className="text-xs text-slate-500">{c.phone}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </Modal>
    </section>
  );
}