import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const KEY = "texflow-install-dismissed";

export function InstallPrompt() {
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [show, setShow] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone;
    if (standalone || window.self !== window.top || localStorage.getItem(KEY)) return;
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isIos) { setIos(true); setShow(true); }
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as BIPEvent); setShow(true); };
    const onInstalled = () => setShow(false);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  if (!show) return null;
  const dismiss = () => { localStorage.setItem(KEY, "1"); setShow(false); };
  const install = async () => { if (!evt) return; await evt.prompt(); await evt.userChoice; setEvt(null); setShow(false); };

  return (
    <div role="dialog" aria-label="Instalar aplicativo" className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md rounded-xl border bg-card p-4 text-card-foreground shadow-lg sm:bottom-5">
      <button onClick={dismiss} aria-label="Fechar" className="absolute right-2 top-2 rounded p-1 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
      <div className="flex items-center gap-3 pr-6">
        <img src="/icon-192.png" alt="" className="h-12 w-12 shrink-0 rounded-lg" />
        <div className="min-w-0">
          <p className="font-bold">Instale o TexFlow Admin</p>
          {ios ? (
            <p className="text-sm text-muted-foreground">Toque em <Share className="inline h-4 w-4 align-text-bottom" /> Compartilhar e depois em <b>"Adicionar à Tela de Início"</b>.</p>
          ) : (
            <p className="text-sm text-muted-foreground">Abra direto da tela inicial, em tela cheia.</p>
          )}
        </div>
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={dismiss}>Agora não</Button>
        {!ios && <Button size="sm" onClick={install}><Download className="mr-1 h-4 w-4" />Instalar agora</Button>}
      </div>
    </div>
  );
}
