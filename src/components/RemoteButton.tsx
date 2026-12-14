import { Smartphone, X } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import type { RemoteInfo } from "../lib/remote";

export function RemoteButton({ info }: { info: RemoteInfo | null }) {
  const [open, setOpen] = useState(false);
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    if (!info?.url) return setQr(null);
    void QRCode.toDataURL(info.url, {
      margin: 1,
      width: 360,
      color: { dark: "#000000", light: "#ffffff" },
    }).then(setQr);
  }, [info?.url]);

  if (!info) return null;

  return (
    <div className="remote">
      <button className="btn sm" onClick={() => setOpen((v) => !v)}>
        <Smartphone size={14} /> Controle pelo celular
      </button>
      {open && (
        <div className="remote-popover">
          <div className="panel-head">
            <span className="eyebrow">Controle pelo celular</span>
            <button
              className="icon-btn sm"
              title="Fechar"
              onClick={() => setOpen(false)}
            >
              <X size={14} />
            </button>
          </div>
          {info.url && qr ? (
            <div className="remote-body">
              <img className="remote-qr" src={qr} alt="QR code do controle" />
              <p className="remote-hint">
                Aponte a câmera do celular para o QR code. O celular precisa
                estar no mesmo Wi-Fi do computador; não precisa de internet.
              </p>
              <code className="remote-url">{info.url}</code>
            </div>
          ) : (
            <p className="empty">
              Sem rede local. Conecte o computador a um Wi-Fi (ou crie um ponto
              de acesso) para usar o celular.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
