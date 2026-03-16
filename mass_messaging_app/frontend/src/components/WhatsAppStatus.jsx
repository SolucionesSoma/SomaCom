import { Smartphone, CheckCircle2, XCircle, Loader2 } from "lucide-react";

export default function WhatsAppStatus({ statusInfo, loading }) {
  const isReady = statusInfo?.is_connected && statusInfo?.is_logged_in;
  const isDisconnected = statusInfo && !statusInfo.is_connected;

  return (
    <div className="mb-6 rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${
            isReady 
              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
              : isDisconnected
                ? "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400"
                : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
          }`}>
            {loading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : isReady ? (
              <CheckCircle2 className="h-5 w-5" />
            ) : (
              <XCircle className="h-5 w-5" />
            )}
          </div>
          
          <div>
            <h3 className="text-sm font-medium text-slate-900 dark:text-slate-100">
              WhatsApp Business
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {loading ? "Verificando conexión..." : isReady ? "Conectado y listo" : "Desconectado"}
            </p>
          </div>
        </div>

        {statusInfo && !loading && (
          <div className="flex items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${statusInfo.is_connected ? "bg-emerald-500" : "bg-rose-500"}`} />
              <span className="text-slate-600 dark:text-slate-400">
                {statusInfo.is_connected ? "Conectado" : "Desconectado"}
              </span>
            </div>
            <div className="h-3 w-px bg-slate-200 dark:bg-slate-700" />
            <div className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${statusInfo.is_logged_in ? "bg-emerald-500" : "bg-amber-500"}`} />
              <span className="text-slate-600 dark:text-slate-400">
                {statusInfo.is_logged_in ? "Autenticado" : "No autenticado"}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}