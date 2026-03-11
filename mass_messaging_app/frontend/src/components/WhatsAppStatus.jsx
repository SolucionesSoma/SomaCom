export default function WhatsAppStatus({ statusInfo, loading }) {
  return (
    <section className="mx-auto mt-6 max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-slate-500 dark:text-slate-400">
            Estado WhatsApp {loading ? "(actualizando...)" : ""}
          </span>
          {statusInfo ? (
            <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              Conectado: <strong>{String(statusInfo.is_connected)}</strong> | Logueado:{" "}
              <strong>{String(statusInfo.is_logged_in)}</strong>
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
