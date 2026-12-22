import { useEffect, useRef, useState } from "react";
import { ArrowRight, Box, Check, ChevronLeft, Gamepad2, Heart, LockKeyhole, Mail, ShieldCheck, ShoppingBag, Smartphone, Star, Store, Trophy } from "lucide-react";
import { achievementList } from "@/lib/achievements";
import { dateLabel, type MarketResult } from "@/lib/types";
import { ManagerLink } from "./contact";
import { useMarket } from "./market-context";

export { CreatorBadge } from "./creator-badge";

const symbols = { mail: Mail, box: Box, game: Gamepad2, heart: Heart, award: Trophy, bag: ShoppingBag, star: Star, store: Store };
export function Achievements() {
  const { data: { achievements }, show } = useMarket();
  const n = achievements.length;
  return <>
    <div className="achievement-lead"><Trophy size={38} /><div><h3>{n} из {achievementList.length} получено</h3><progress aria-label="Прогресс достижений" max={achievementList.length} value={n} /></div></div>
    <div className="award-list">{achievementList.map((entry) => {
      const unlocked = achievements.find((a) => a.id === entry.id);
      const Icon = symbols[entry.art];
      return <article key={entry.id} className={`award-item award-${entry.art} ${unlocked ? "unlocked" : ""}`}>
        <span className="award-icon"><Icon size={24} strokeWidth={2.3} /></span>
        <div><strong>{entry.name}</strong><p>{entry.description}</p>{unlocked && <small>Получено · {dateLabel(unlocked.createdAt)}</small>}</div>
        {unlocked ? <Check size={19} /> : <LockKeyhole size={16} />}
      </article>;
    })}</div>
    <button className="btn secondary full" onClick={() => show({ type: "profile" })}>Мой профиль</button>
  </>;
}

export function AuthForm({ register }: { register: boolean }) {
  const { data: { auth, me }, notify, show, send, pending, navigate } = useMarket();
  const [channel, select] = useState<"email" | "phone">(auth.phone && !auth.email ? "phone" : "email");
  const [contacts, setContacts] = useState({ email: "", phone: "" });
  const [challenge, setChallenge] = useState<MarketResult["challenge"]>();
  const [code, setCode] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const phone = channel === "phone";
  const contact = contacts[channel];
  const available = auth[channel];
  const alternative = phone ? auth.email : auth.phone;
  const remaining = (until: number) => Math.max(0, Math.ceil((until - (challenge?.serverTime || 0) - elapsed) / 1000));
  const waiting = challenge ? remaining(challenge.resendAt) : 0;
  const seconds = challenge ? remaining(challenge.expiresAt) : 0;
  useEffect(() => {
    if (!challenge) return;
    input.current?.focus();
    const start = Date.now();
    const timer = setInterval(() => {
      const passed = Date.now() - start;
      setElapsed(passed);
      if (passed >= challenge.expiresAt - challenge.serverTime) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [challenge]);

  async function request() {
    if (pending || waiting || !available) return;
    const result = await send({ action: "requestCode", intent: register ? "register" : "login", channel, contact });
    if (result?.challenge) {
      setElapsed(0); setCode(""); setChallenge(result.challenge);
    }
  }
  async function confirmCode() {
    if (!challenge || !seconds || code.length !== 6 || pending) return;
    const result = await send({ action: "verifyCode", code, challenge: challenge.id });
    if (!result) { setCode(""); input.current?.focus(); return; }
    if (result.data.me.developer) {
      navigate("creator"); notify("Вы вошли как Создатель");
    } else if (result.created) {
      show({ type: "profile" }); notify("Профиль подтверждён · Достижение «На связи»");
    } else {
      navigate("home"); notify("Вы вошли в аккаунт");
    }
  }

  if (challenge) return <form className="dialog-form otp-form" onSubmit={(e) => { e.preventDefault(); void confirmCode(); }}>
    <div className="otp-heading"><span className="wallet-symbol"><ShieldCheck size={24} /></span><div><strong>{phone ? "Проверьте SMS" : "Проверьте почту"}</strong><small>{challenge.contact}</small></div></div>
    <p className="muted">Введите шестизначный код из {phone ? "SMS" : "письма"}. {!phone && "Если письма нет, проверьте папку «Спам»."}</p>
    <label>Код подтверждения<input ref={input} className="field otp-field" type="text" inputMode="numeric" autoComplete="one-time-code" required aria-label="Код подтверждения" placeholder="000000" pattern="[0-9]{6}" value={code} disabled={!seconds} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} /></label>
    <p className="code-expiration">{seconds ? `Код действует ещё ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "Код истёк. Запросите новый."}</p>
    <button className="btn primary lg full" disabled={pending || !seconds || code.length !== 6}>{pending ? "Пожалуйста, подождите…" : "Подтвердить код"}</button>
    <button type="button" className="text-action" disabled={pending || waiting > 0} onClick={request}>{waiting ? `Отправить повторно через ${waiting} с` : "Отправить новый код"}</button>
    <button type="button" className="text-action muted" disabled={pending} onClick={() => { setChallenge(undefined); setCode(""); }}><ChevronLeft size={15} />Изменить {phone ? "номер" : "почту"}</button>
    <p className="form-caption">Никому не передавайте код, даже сотрудникам Lootix.</p>
  </form>;

  return <>
    <div className="wallet-tabs auth-tabs" role="group" aria-label="Способ подтверждения">
      <button aria-pressed={!phone} disabled={pending} onClick={() => select("email")}><Mail size={18} />Почта</button>
      <button aria-pressed={phone} disabled={pending} onClick={() => select("phone")}><Smartphone size={18} />Телефон</button>
    </div>
    <p className="muted">{register ? "Подтвердите контакт, чтобы сохранить свой профиль, объявления и достижения." : "Введите почту или телефон. Если у вас ещё нет аккаунта, он появится после подтверждения кода."}</p>
    <form className="dialog-form auth-form" onSubmit={(e) => { e.preventDefault(); void request(); }}>
      <label>{phone ? "Номер телефона" : "Электронная почта"}<input key={channel} type={phone ? "tel" : "email"} name={channel} required maxLength={phone ? 25 : 254} value={contact} onChange={(e) => setContacts((prev) => ({ ...prev, [channel]: e.target.value }))} autoComplete={phone ? "tel" : "email"} className="field" placeholder={phone ? "+7 900 123-45-67" : "name@example.ru"} /></label>
      {available ? <p className="form-caption">Отправим одноразовый код {phone ? "по SMS" : "на эту почту"}. Срок действия — 5 минут.</p> : <div role="status" className="delivery-unavailable">
        <span>{phone ? "Отправка SMS" : "Отправка писем"} пока недоступна.</span>
        {alternative ? <button type="button" className="text-action" onClick={() => select(phone ? "email" : "phone")}>Войти по {phone ? "почте" : "SMS"}</button> : <small>Можете продолжить как гость или написать <ManagerLink />.</small>}
      </div>}
      {available && (me.balance > 0 || me.id && register) && <p className="form-caption">Если контакт уже зарегистрирован, вы войдёте в существующий аккаунт. Данные гостя в него не переносятся.</p>}
      <button type="submit" className="btn primary full lg" disabled={!available || pending || !contact.trim()}>{pending ? "Отправляем код…" : "Получить код"}<ArrowRight size={18} /></button>
    </form>
    <button className="text-action auth-toggle" disabled={pending} onClick={() => show({ type: register ? "login" : "register" })}>{register ? "Уже есть аккаунт? Войти" : "Регистрация"}</button>
    {!available && !alternative && <button type="button" className="guest-return" onClick={() => show(null)}>Продолжить как гость</button>}
  </>;
}
