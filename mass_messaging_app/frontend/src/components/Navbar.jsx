export default function Navbar({ active, onChange, onToggleTheme, dark, onLogout }) {
  const navItems = [
    { key: "contacts", label: "Contactos" },
    { key: "campaigns", label: "Campañas" },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Mensajería Masiva</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">Django + React + gowa</p>
        </div>
        <nav className="flex items-center gap-2">
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => onChange(item.key)}
              className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                active === item.key
                  ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onToggleTheme}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {dark ? "Claro" : "Oscuro"}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="rounded-xl border border-rose-300 px-3 py-2 text-sm text-rose-700 hover:bg-rose-50 dark:border-rose-700 dark:text-rose-300 dark:hover:bg-rose-950/30"
          >
            Salir
          </button>
        </nav>
      </div>
    </header>
  );
}
