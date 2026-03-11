import { useEffect, useMemo, useState } from "react";
import api from "../api";
import Modal from "../components/Modal";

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
    <section className="mx-auto mt-6 max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Campañas</h2>
          <button type="button" onClick={openCreate} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500">
            Añadir campaña
          </button>
        </div>

        <div className="mb-4 grid grid-cols-1 gap-2 md:grid-cols-3">
          <input
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            placeholder="Buscar por título o texto"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">Todos los estados</option>
            <option value="scheduled">scheduled</option>
            <option value="completed">completed</option>
            <option value="failed">failed</option>
            <option value="draft">draft</option>
          </select>
          <select
            className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value)}
          >
            <option value="all">Activas e inactivas</option>
            <option value="true">Solo activas</option>
            <option value="false">Solo inactivas</option>
          </select>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
            <thead className="bg-slate-50 dark:bg-slate-800/50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">Título</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">Estado</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">Activa</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">Rango</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-200">{item.title}</td>
                  <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-200">{item.status}</td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => onToggleActive(item)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${item.is_active ? "bg-emerald-500" : "bg-slate-400"}`}
                    >
                      <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${item.is_active ? "translate-x-5" : "translate-x-1"}`} />
                    </button>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-200">
                    {new Date(item.start_at).toLocaleString()} - {new Date(item.end_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-2">
                      <button
                        type="button"
                        className="rounded-lg border border-slate-300 px-3 py-1 text-xs text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        onClick={() => openEdit(item)}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="rounded-lg border border-rose-300 px-3 py-1 text-xs text-rose-700 hover:bg-rose-50 dark:border-rose-700 dark:text-rose-300 dark:hover:bg-rose-950/30"
                        onClick={() => onDelete(item.id)}
                      >
                        Eliminar
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">Sin campañas.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-500 dark:text-slate-400">Total: {count}</p>
          <div className="flex items-center gap-2">
            <button type="button" disabled={!prev} onClick={() => load(page - 1)} className="rounded-lg border border-slate-300 px-3 py-1 text-sm text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200">Anterior</button>
            <span className="text-sm text-slate-600 dark:text-slate-300">Página {page}</span>
            <button type="button" disabled={!next} onClick={() => load(page + 1)} className="rounded-lg border border-slate-300 px-3 py-1 text-sm text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200">Siguiente</button>
          </div>
        </div>

        {message ? <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">{message}</p> : null}
        {error ? <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{error}</p> : null}
      </div>

      <Modal
        open={openModal}
        title={form.id ? "Editar campaña" : "Nueva campaña"}
        onClose={() => setOpenModal(false)}
        footer={
          <>
            <button type="button" onClick={() => setOpenModal(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm text-slate-700 dark:border-slate-700 dark:text-slate-200">Cancelar</button>
            <button type="button" onClick={onSave} disabled={saving} className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60">{saving ? "Guardando..." : "Guardar"}</button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input className="sm:col-span-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" placeholder="Título" value={form.title} onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))} />
          <textarea className="sm:col-span-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" placeholder="Texto" value={form.text} onChange={(e) => setForm((s) => ({ ...s, text: e.target.value }))} />
          <input className="sm:col-span-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" placeholder="Link" value={form.link} onChange={(e) => setForm((s) => ({ ...s, link: e.target.value }))} />
          <input type="datetime-local" className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" value={form.start_at} onChange={(e) => setForm((s) => ({ ...s, start_at: e.target.value }))} />
          <input type="datetime-local" className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" value={form.end_at} onChange={(e) => setForm((s) => ({ ...s, end_at: e.target.value }))} />
          <input type="file" accept="image/*" className="sm:col-span-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" onChange={(e) => onImageChange(e.target.files?.[0] || null)} />

          {previewUrl ? (
            <div className="sm:col-span-2">
              <p className="mb-2 text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">Preview imagen</p>
              <img src={previewUrl} alt="preview" className="max-h-52 rounded-xl border border-slate-200 object-contain dark:border-slate-700" />
            </div>
          ) : null}

          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200"><input type="checkbox" checked={form.send_to_all} onChange={(e) => setForm((s) => ({ ...s, send_to_all: e.target.checked }))} />Enviar a todos</label>
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm((s) => ({ ...s, is_active: e.target.checked }))} />Campaña activa</label>

          {!form.send_to_all ? (
            <div className="sm:col-span-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <input
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none ring-indigo-500 focus:ring-2 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  placeholder="Buscar clientes"
                  value={contactsSearch}
                  onChange={(e) => setContactsSearch(e.target.value)}
                />
                <button type="button" onClick={selectAllContacts} className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:text-slate-200">Seleccionar todo</button>
                <button type="button" onClick={deselectAllContacts} className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:text-slate-200">Deseleccionar todo</button>
              </div>
              <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">Seleccionados: {selectedCount}</p>
              <div className="max-h-56 space-y-1 overflow-auto rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                {contacts.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-800">
                    <input
                      type="checkbox"
                      checked={form.selected_contact_ids.includes(c.id)}
                      onChange={(e) => toggleContact(c.id, e.target.checked)}
                    />
                    <span className="text-sm text-slate-700 dark:text-slate-200">{c.name} ({c.phone})</span>
                  </label>
                ))}
                {contacts.length === 0 ? <p className="text-sm text-slate-500 dark:text-slate-400">Sin resultados.</p> : null}
              </div>
            </div>
          ) : null}
        </div>
      </Modal>
    </section>
  );
}
