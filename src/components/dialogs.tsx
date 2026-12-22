import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useMarket, type Modal } from "./market-context";
import { orderNumber } from "@/lib/types";
import { Achievements, AuthForm } from "./identity";
import { Help, Logout, ProfileForm, SellForm } from "./forms";
import { EscrowGuide } from "./escrow";
import { WalletForm } from "./wallet";
import { CheckoutForm, OrderDetails } from "./checkout";

const headings: Record<Modal["type"], string> = {
  escrow: "Как работает эскроу", wallet: "Кошелёк", checkout: "Оформление заказа", order: "Заказ",
  achievements: "Достижения", sell: "Создать объявление", profile: "Мой профиль", register: "Регистрация", login: "Вход в Lootix", logout: "Выйти из аккаунта?",
  help: "Как это работает", rules: "Правила площадки",
};
function Contents({ modal }: { modal: Modal }) {
  switch (modal.type) {
    case "escrow": return <EscrowGuide />;
    case "wallet": return <WalletForm back={modal.back} />;
    case "checkout": return <CheckoutForm order={modal} />;
    case "order": return <OrderDetails id={modal.orderId} success={modal.success} />;
    case "sell": return <SellForm initialCategory={modal.category} initialMode={modal.experience} initialQuote={modal.calculated} edit={modal.edit} />;
    case "achievements": return <Achievements />;
    case "profile": return <ProfileForm />;
    case "register": case "login": return <AuthForm register={modal.type === "register"} />;
    case "logout": return <Logout />;
    case "help": case "rules": return <Help rules={modal.type === "rules"} />;
  }
}

function Layer({ modal }: { modal: Modal }) {
  const { show, pending } = useMarket();
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const old = document.activeElement as HTMLElement | null;
    content.current?.focus({ preventScroll: true });
    return () => { old?.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) show(null);
      if (event.key === "Tab" && !content.current?.contains(document.activeElement)) content.current?.focus();
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [pending, show]);
  const title = modal.type === "sell" && modal.edit ? "Изменить объявление" : modal.type === "order" ? `Заказ ${orderNumber(modal.orderId)}` : headings[modal.type];
  return <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget && !pending) show(null); }}>
    <div className={`dialog-panel dialog-${modal.type}`} ref={content} role="dialog" aria-labelledby="modal-title" aria-modal={true} tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Tab") {
          const nodes = event.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input:not(:disabled), select, textarea, summary");
          const first = nodes[0]; const last = nodes[nodes.length - 1];
          if (event.shiftKey && (event.target === first || event.target === event.currentTarget)) { event.preventDefault(); last?.focus(); }
          else if (!event.shiftKey && event.target === last) { event.preventDefault(); first?.focus(); }
        }
      }}>
      <div className="dialog-heading"><h2 id="modal-title">{title}</h2><button type="button" disabled={pending} className="close-dialog" aria-label="Закрыть" onClick={() => show(null)}><X size={21} /></button></div>
      <div className="dialog-body"><Contents modal={modal} /></div>
    </div>
  </div>;
}
export function Dialogs() {
  const { modal } = useMarket();
  return modal ? <Layer key={modal.type} modal={modal} /> : null;
}
